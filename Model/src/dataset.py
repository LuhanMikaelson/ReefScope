import albumentations as A
import numpy as np
import torch
import os
from datasets import load_from_disk
from torch.utils.data import Dataset


class Coralscapes(Dataset):
    """Coralscapes dataset loaded from HuggingFace datasets saved-to-disk format.

    Expected structure:
        root/
        ├── train/            # Arrow/Parquet files
        ├── validation/       # Arrow/Parquet files
        ├── test/             # Arrow/Parquet files
        └── dataset_dict.json

    Each row has 'image' (PIL RGB) and 'label' (PIL mask) columns.
    """

    def __init__(self, root, split="train", transform=None):
        self.transform = transform
        self.split = split
        data_path = self._resolve_data_path(root)
        dataset_dict = load_from_disk(data_path)
        self.dataset = dataset_dict[split]
        self.num_classes = 40  # 39 benthic classes + 1 unlabeled (id=0)

    @staticmethod
    def _is_hf_dataset_dir(path):
        return os.path.isfile(os.path.join(path, "dataset_dict.json"))

    @classmethod
    def _resolve_data_path(cls, root):
        """Resolve HF dataset-dict location from common root conventions.

        Supported root values:
        - repo root where data is in {root}/data
        - dataset directory itself (contains dataset_dict.json)
        - relative paths from current working directory
        """
        root = os.path.expanduser(str(root))

        candidates = [
            os.path.normpath(root),
            os.path.normpath(os.path.join(root, "data")),
            os.path.normpath(os.path.join(os.getcwd(), root)),
            os.path.normpath(os.path.join(os.getcwd(), root, "data")),
            os.path.normpath(os.path.join(os.getcwd(), "data")),
        ]

        seen = set()
        for candidate in candidates:
            if candidate in seen:
                continue
            seen.add(candidate)
            if cls._is_hf_dataset_dir(candidate):
                return candidate

        raise FileNotFoundError(
            "Could not locate Coralscapes dataset. Checked: "
            + ", ".join(candidates)
            + ". Expected a directory containing dataset_dict.json."
        )

    def __len__(self):
        return len(self.dataset)

    def __getitem__(self, idx):
        sample = self.dataset[idx]

        # Convert PIL images to numpy arrays
        image = np.array(sample["image"].convert("RGB"))
        mask = np.array(sample["label"])

        # Apply augmentations (albumentations operates on HWC numpy arrays)
        if self.transform:
            augmented = self.transform(image=image, mask=mask)
            image = augmented["image"]
            mask = augmented["mask"]

        # Convert to tensors: image (C,H,W) float, mask (H,W) long
        image = torch.from_numpy(image.transpose(2, 0, 1)).float()
        mask = torch.from_numpy(mask).long()

        return {"pixel_values": image, "labels": mask}


def build_transforms(cfg_aug):
    """Build albumentations transforms from config dict.

    Config format:
        train:
          RandomScale: {scale_limit: [0, 1]}
          RandomCrop: {height: 1024, width: 1024}
          HorizontalFlip: {p: 0.5}
          Normalize: {mean: [...], std: [...]}
    """
    transforms = {}
    for split, split_aug in cfg_aug.items():
        transform_list = []
        for name, params in split_aug.items():
            params = dict(params) if params else {}
            transform_cls = getattr(A, name)
            transform_list.append(transform_cls(**params))
        transforms[split] = A.Compose(transform_list)
    return transforms
