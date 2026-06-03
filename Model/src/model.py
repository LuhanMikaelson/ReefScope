from peft import LoraConfig, get_peft_model
from transformers import SegformerForSemanticSegmentation


def build_model(cfg):
    """Build SegFormer with LoRA adapters via PEFT.

    Loads pretrained MiT-B2 backbone, adjusts the decode head for
    num_classes, then wraps with LoRA on query/value attention projections.
    The decode_head is fully trainable (modules_to_save).
    """
    model = SegformerForSemanticSegmentation.from_pretrained(
        cfg.model.name,
        num_labels=cfg.model.num_classes,
        id2label={i: str(i) for i in range(cfg.model.num_classes)},
        label2id={str(i): i for i in range(cfg.model.num_classes)},
        ignore_mismatched_sizes=True,
        semantic_loss_ignore_index=cfg.model.ignore_index,
    )

    # Apply LoRA
    lora_config = LoraConfig(
        r=cfg.lora.r,
        lora_alpha=cfg.lora.lora_alpha,
        target_modules=list(cfg.lora.target_modules),
        lora_dropout=cfg.lora.lora_dropout,
        bias=cfg.lora.bias,
        modules_to_save=list(cfg.lora.modules_to_save),
    )
    model = get_peft_model(model, lora_config)
    model.print_trainable_parameters()

    return model
