import torch.nn as nn


def build_loss(cfg):
    """Build cross-entropy loss for semantic segmentation.

    The paper uses standard CrossEntropyLoss for SegFormer.
    ignore_index=0 excludes the unlabeled class from gradient computation.
    """
    return nn.CrossEntropyLoss(ignore_index=cfg.model.ignore_index)
