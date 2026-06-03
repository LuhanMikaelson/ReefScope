import torch
import torch.nn.functional as F
from torchmetrics.classification import MulticlassAccuracy, MulticlassJaccardIndex


class Evaluator:
    """Evaluation with mIoU and accuracy metrics, supporting sliding window inference."""

    def __init__(self, num_classes, ignore_index, device):
        self.num_classes = num_classes
        self.ignore_index = ignore_index
        self.device = device

        self.miou = MulticlassJaccardIndex(
            num_classes=num_classes,
            ignore_index=ignore_index,
            average="macro",
        ).to(device)

        self.accuracy = MulticlassAccuracy(
            num_classes=num_classes,
            ignore_index=ignore_index,
            average="micro",
        ).to(device)

    def reset(self):
        self.miou.reset()
        self.accuracy.reset()

    def update(self, preds, targets):
        """Update metrics with predictions and targets.

        Args:
            preds: (N, H, W) long tensor of predicted class indices.
            targets: (N, H, W) long tensor of ground truth labels.
        """
        self.miou.update(preds, targets)
        self.accuracy.update(preds, targets)

    def compute(self):
        """Compute and return metrics as a dict."""
        return {
            "mean_iou": self.miou.compute().item(),
            "accuracy": self.accuracy.compute().item(),
        }


def sliding_window_inference(model, pixel_values, window_size, stride, num_classes):
    """Run non-overlapping sliding window inference on a single image.

    Args:
        model: The segmentation model.
        pixel_values: (1, C, H, W) input tensor.
        window_size: Window size (square).
        stride: Stride between windows.
        num_classes: Number of output classes.

    Returns:
        (1, H, W) tensor of predicted class indices.
    """
    _, C, H, W = pixel_values.shape
    device = pixel_values.device

    # Accumulate logits and count overlaps
    logits_sum = torch.zeros(1, num_classes, H, W, device=device)
    count = torch.zeros(1, 1, H, W, device=device)

    for y in range(0, H, stride):
        for x in range(0, W, stride):
            y_end = min(y + window_size, H)
            x_end = min(x + window_size, W)
            y_start = max(0, y_end - window_size)
            x_start = max(0, x_end - window_size)

            window = pixel_values[:, :, y_start:y_end, x_start:x_end]

            with torch.no_grad():
                outputs = model(pixel_values=window)
                window_logits = outputs.logits  # (1, num_classes, h, w)

            # Upsample to window size if needed (SegFormer outputs at 1/4 res)
            if window_logits.shape[-2:] != (window_size, window_size):
                window_logits = F.interpolate(
                    window_logits,
                    size=(window_size, window_size),
                    mode="bilinear",
                    align_corners=False,
                )

            logits_sum[:, :, y_start:y_end, x_start:x_end] += window_logits
            count[:, :, y_start:y_end, x_start:x_end] += 1

    # Average overlapping regions and take argmax
    avg_logits = logits_sum / count.clamp(min=1)
    preds = avg_logits.argmax(dim=1)  # (1, H, W)
    return preds


@torch.no_grad()
def evaluate(model, dataloader, evaluator, cfg, device):
    """Run evaluation on a dataloader.

    Uses sliding window inference if enabled in config.
    Returns metrics dict with mean_iou and accuracy.
    """
    model.eval()
    evaluator.reset()

    use_sliding = cfg.eval.sliding_window
    window_size = cfg.eval.window_size
    stride = cfg.eval.stride
    num_classes = cfg.model.num_classes

    for batch in dataloader:
        pixel_values = batch["pixel_values"].to(device)
        labels = batch["labels"].to(device)

        if use_sliding:
            # Process each image individually for sliding window
            batch_preds = []
            for i in range(pixel_values.shape[0]):
                single = pixel_values[i:i+1]
                pred = sliding_window_inference(
                    model, single, window_size, stride, num_classes
                )
                batch_preds.append(pred)
            preds = torch.cat(batch_preds, dim=0)
        else:
            outputs = model(pixel_values=pixel_values)
            logits = outputs.logits
            # Upsample to label resolution
            if logits.shape[-2:] != labels.shape[-2:]:
                logits = F.interpolate(
                    logits,
                    size=labels.shape[-2:],
                    mode="bilinear",
                    align_corners=False,
                )
            preds = logits.argmax(dim=1)

        evaluator.update(preds, labels)

    metrics = evaluator.compute()
    model.train()
    return metrics
