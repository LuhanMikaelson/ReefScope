import logging
import os
import sys

import torch
import torch.nn.functional as F
import wandb
from tqdm.auto import tqdm

from .eval import Evaluator, evaluate
from .utils import save_checkpoint

_logger = logging.getLogger("coral.train")


def _safe_io(fn, *args, **kwargs):
    """Call fn, silently swallowing BrokenPipeError / OSError from SSH drops."""
    try:
        return fn(*args, **kwargs)
    except (BrokenPipeError, IOError, OSError):
        pass


def _setup_logging(log_path="train.log"):
    if _logger.handlers:
        return  # already configured
    fmt = logging.Formatter("%(asctime)s | %(message)s", datefmt="%H:%M:%S")
    fh = logging.FileHandler(log_path, mode="a", encoding="utf-8")
    fh.setFormatter(fmt)
    sh = logging.StreamHandler(sys.stderr)
    sh.setFormatter(fmt)
    _logger.setLevel(logging.INFO)
    _logger.addHandler(fh)
    _logger.addHandler(sh)
    _logger.propagate = False


def _save_resumable_checkpoint(model, optimizer, scheduler, scaler, epoch,
                               best_val_miou, checkpoint_dir, global_step=0,
                               epochs_without_improvement=0):
    """Save a checkpoint that includes everything needed to resume,
    including the W&B run ID so the same run continues on resume."""
    state = {
        "epoch": epoch,
        "global_step": global_step,
        "model_state_dict": model.state_dict(),
        "optimizer_state_dict": optimizer.state_dict(),
        "scheduler_state_dict": scheduler.state_dict(),
        "scaler_state_dict": scaler.state_dict(),
        "best_val_miou": best_val_miou,
        "epochs_without_improvement": epochs_without_improvement,
        "wandb_run_id": wandb.run.id if wandb.run else None,
    }
    # Always overwrite latest.pt for easy resume
    save_checkpoint(state, os.path.join(checkpoint_dir, "latest.pt"))
    return state


def train_one_epoch(model, dataloader, criterion, optimizer, scaler, device, use_amp, global_step=0):
    """Run one training epoch. Returns (average loss, global_step)."""
    model.train()
    total_loss = 0.0
    n = len(dataloader)

    _safe_io(_logger.info, f"train: {n} batches")
    for i, batch in enumerate(dataloader):
        pixel_values = batch["pixel_values"].to(device)
        labels = batch["labels"].to(device)

        optimizer.zero_grad()

        with torch.amp.autocast("cuda", enabled=use_amp):
            outputs = model(pixel_values=pixel_values)
            logits = outputs.logits

            # Upsample logits to label resolution (SegFormer outputs at 1/4 res)
            if logits.shape[-2:] != labels.shape[-2:]:
                logits = F.interpolate(
                    logits,
                    size=labels.shape[-2:],
                    mode="bilinear",
                    align_corners=False,
                )

            loss = criterion(logits, labels)

        scaler.scale(loss).backward()
        scaler.step(optimizer)
        scaler.update()

        total_loss += loss.item()
        global_step += 1
        _safe_io(wandb.log, {"train/step_loss": loss.item(), "step": global_step})
        _safe_io(_logger.info, f"train {i+1}/{n} | loss: {total_loss / (i+1):.4f}")

    return total_loss / max(n, 1), global_step


@torch.no_grad()
def validate_one_epoch(model, dataloader, criterion, device, use_amp):
    """Run one validation epoch for loss only (no metrics). Returns average loss."""
    model.eval()
    total_loss = 0.0
    n = len(dataloader)

    _safe_io(_logger.info, f"val: {n} batches")
    for i, batch in enumerate(dataloader):
        pixel_values = batch["pixel_values"].to(device)
        labels = batch["labels"].to(device)

        with torch.amp.autocast("cuda", enabled=use_amp):
            outputs = model(pixel_values=pixel_values)
            logits = outputs.logits

            if logits.shape[-2:] != labels.shape[-2:]:
                logits = F.interpolate(
                    logits,
                    size=labels.shape[-2:],
                    mode="bilinear",
                    align_corners=False,
                )

            loss = criterion(logits, labels)

        total_loss += loss.item()
        _safe_io(_logger.info, f"val   {i+1}/{n} | loss: {total_loss / (i+1):.4f}")

    return total_loss / max(n, 1)


def train(model, train_loader, val_loader, criterion, optimizer, scheduler,
          cfg, device):
    """Full training loop with AMP, checkpointing, W&B logging, and periodic eval.

    Supports graceful interruption (Ctrl+C / SIGTERM) — saves a checkpoint
    at the end of the current epoch so training can be resumed later.
    The W&B run ID is persisted in checkpoints so `wandb.init(resume="allow")`
    continues the same run on restart.
    """
    _setup_logging(os.path.join(cfg.checkpoint.dir, "train.log"))
    use_amp = cfg.training.amp
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)

    evaluator = Evaluator(
        num_classes=cfg.model.num_classes,
        ignore_index=cfg.model.ignore_index,
        device=device,
    )

    checkpoint_dir = cfg.checkpoint.dir
    os.makedirs(checkpoint_dir, exist_ok=True)

    best_val_miou = 0.0
    start_epoch = 0
    global_step = 0
    patience = cfg.eval.get("early_stopping_patience", 100)  # eval cycles with no mIoU improvement
    epochs_without_improvement = 0

    # Resume from checkpoint if specified
    if cfg.checkpoint.resume and os.path.isfile(cfg.checkpoint.resume):
        ckpt = torch.load(cfg.checkpoint.resume, map_location="cpu", weights_only=False)
        if "model_state_dict" in ckpt:
            model.load_state_dict(ckpt["model_state_dict"])
        if "optimizer_state_dict" in ckpt:
            optimizer.load_state_dict(ckpt["optimizer_state_dict"])
        if "scheduler_state_dict" in ckpt:
            scheduler.load_state_dict(ckpt["scheduler_state_dict"])
        if "scaler_state_dict" in ckpt:
            scaler.load_state_dict(ckpt["scaler_state_dict"])
        start_epoch = ckpt.get("epoch", 0) + 1
        best_val_miou = ckpt.get("best_val_miou", 0.0)
        global_step = ckpt.get("global_step", 0)
        epochs_without_improvement = ckpt.get("epochs_without_improvement", 0)
        _safe_io(print, f"Resumed from epoch {start_epoch}, best mIoU: {best_val_miou:.4f}")
    elif cfg.checkpoint.resume:
        _safe_io(print, f"Checkpoint not found at {cfg.checkpoint.resume}, starting fresh.")

    total_epochs = cfg.training.epochs
    log_every = cfg.eval.log_every

    epoch_pbar = tqdm(range(start_epoch, total_epochs), desc="Epochs", dynamic_ncols=False)
    interrupted = False
    try:
        for epoch in epoch_pbar:
            # Train
            train_loss, global_step = train_one_epoch(
                model, train_loader, criterion, optimizer, scaler, device, use_amp, global_step
            )

            # Validate (loss only)
            val_loss = validate_one_epoch(
                model, val_loader, criterion, device, use_amp
            )

            # Step LR scheduler
            scheduler.step()

            current_lr = optimizer.param_groups[0]["lr"]

            # Log basic metrics every epoch
            log_dict = {
                "epoch": epoch,
                "train/loss": train_loss,
                "val/loss": val_loss,
                "train/lr": current_lr,
            }

            # Full evaluation (mIoU, accuracy) every log_every epochs or at the end
            if epoch % log_every == 0 or epoch == total_epochs - 1:
                metrics = evaluate(model, val_loader, evaluator, cfg, device)
                log_dict["val/mean_iou"] = metrics["mean_iou"]
                log_dict["val/accuracy"] = metrics["accuracy"]

                _safe_io(epoch_pbar.set_postfix,
                    tl=f"{train_loss:.4f}", vl=f"{val_loss:.4f}",
                    mIoU=f"{metrics['mean_iou']:.4f}", acc=f"{metrics['accuracy']:.4f}",
                    lr=f"{current_lr:.2e}",
                )
                _safe_io(tqdm.write,
                    f"Epoch {epoch}/{total_epochs} | "
                    f"train_loss: {train_loss:.4f} | "
                    f"val_loss: {val_loss:.4f} | "
                    f"mIoU: {metrics['mean_iou']:.4f} | "
                    f"acc: {metrics['accuracy']:.4f} | "
                    f"lr: {current_lr:.6f}"
                )

                # Save best model + early stopping tracking
                if cfg.eval.save_best and metrics["mean_iou"] > best_val_miou:
                    best_val_miou = metrics["mean_iou"]
                    epochs_without_improvement = 0
                    save_checkpoint(
                        {
                            "epoch": epoch,
                            "model_state_dict": model.state_dict(),
                            "optimizer_state_dict": optimizer.state_dict(),
                            "scheduler_state_dict": scheduler.state_dict(),
                            "scaler_state_dict": scaler.state_dict(),
                            "best_val_miou": best_val_miou,
                            "epochs_without_improvement": epochs_without_improvement,
                            "wandb_run_id": wandb.run.id if wandb.run else None,
                        },
                        os.path.join(checkpoint_dir, "best_model.pt"),
                    )
                    _safe_io(tqdm.write, f"  -> New best mIoU: {best_val_miou:.4f}, checkpoint saved.")
                else:
                    epochs_without_improvement += 1

                # Early stopping check
                if epochs_without_improvement >= patience:
                    _safe_io(tqdm.write,
                        f"Early stopping: no mIoU improvement for {patience} eval cycles "
                        f"({patience * log_every} epochs). Best mIoU: {best_val_miou:.4f}")
                    break
            else:
                _safe_io(epoch_pbar.set_postfix,
                    tl=f"{train_loss:.4f}", vl=f"{val_loss:.4f}", lr=f"{current_lr:.2e}",
                )
                _safe_io(tqdm.write,
                    f"Epoch {epoch}/{total_epochs} | "
                    f"train_loss: {train_loss:.4f} | "
                    f"val_loss: {val_loss:.4f} | "
                    f"lr: {current_lr:.6f}"
                )

            _safe_io(wandb.log, log_dict)

            # Always save latest.pt (overwritten each epoch for easy resume)
            _save_resumable_checkpoint(
                model, optimizer, scheduler, scaler, epoch,
                best_val_miou, checkpoint_dir, global_step,
                epochs_without_improvement
            )

            # Periodic named checkpoint
            if epoch % log_every == 0:
                save_checkpoint(
                    {
                        "epoch": epoch,
                        "global_step": global_step,
                        "model_state_dict": model.state_dict(),
                        "optimizer_state_dict": optimizer.state_dict(),
                        "scheduler_state_dict": scheduler.state_dict(),
                        "scaler_state_dict": scaler.state_dict(),
                        "best_val_miou": best_val_miou,
                        "epochs_without_improvement": epochs_without_improvement,
                        "wandb_run_id": wandb.run.id if wandb.run else None,
                    },
                    os.path.join(checkpoint_dir, f"checkpoint_epoch_{epoch}.pt"),
                )

    except KeyboardInterrupt:
        # Jupyter stop button / Ctrl+C raises KeyboardInterrupt — save and exit gracefully
        interrupted = True
        _safe_io(tqdm.write, f"\nInterrupted at epoch {epoch}. Saving checkpoint...")
        _save_resumable_checkpoint(
            model, optimizer, scheduler, scaler, epoch,
            best_val_miou, checkpoint_dir, global_step,
            epochs_without_improvement
        )
        _safe_io(tqdm.write, "Checkpoint saved to latest.pt")
        _safe_io(tqdm.write, "Resume with: checkpoint.resume=checkpoints/latest.pt")
    except Exception as e:
        # Catch crashes (e.g. SSH disconnect) — save checkpoint before re-raising
        interrupted = True
        _safe_io(_logger.error, f"Training crashed: {e}. Saving emergency checkpoint...")
        try:
            _save_resumable_checkpoint(
                model, optimizer, scheduler, scaler, epoch,
                best_val_miou, checkpoint_dir, global_step,
                epochs_without_improvement
            )
            _safe_io(_logger.info, "Emergency checkpoint saved to latest.pt")
        except Exception:
            _safe_io(_logger.error, "Failed to save emergency checkpoint.")
        raise

    if not interrupted:
        # Save final model only if training completed naturally
        save_checkpoint(
            {
                "epoch": total_epochs - 1,
                "model_state_dict": model.state_dict(),
                "optimizer_state_dict": optimizer.state_dict(),
                "scheduler_state_dict": scheduler.state_dict(),
                "scaler_state_dict": scaler.state_dict(),
                "best_val_miou": best_val_miou,
                "epochs_without_improvement": epochs_without_improvement,
                "wandb_run_id": wandb.run.id if wandb.run else None,
            },
            os.path.join(checkpoint_dir, "final_model.pt"),
        )
        _safe_io(print, f"\nTraining complete. Best val mIoU: {best_val_miou:.4f}")

    return best_val_miou
