"""OCRDataset, light augmentations, and dynamic-width CTC collate_fn."""

from __future__ import annotations

import random
from pathlib import Path

import cv2
import numpy as np
import torch
from torch.utils.data import Dataset

from app.model import LabelConverter
from app.preprocess import TARGET_HEIGHT, preprocess_image


def augment_image(gray: np.ndarray, rng: random.Random) -> np.ndarray:
    """Apply light realistic scan/camera augmentations."""
    out = gray.copy()
    if rng.random() < 0.4:
        alpha = rng.uniform(0.75, 1.25)
        beta = rng.uniform(-25, 25)
        out = np.clip(out.astype(np.float32) * alpha + beta, 0, 255).astype(np.uint8)
    if rng.random() < 0.3:
        k = rng.choice((3, 5))
        out = cv2.GaussianBlur(out, (k, k), 0)
    if rng.random() < 0.3:
        noise = np.random.normal(0, rng.uniform(3, 10), out.shape)
        out = np.clip(out.astype(np.float32) + noise, 0, 255).astype(np.uint8)
    return out


class OCRDataset(Dataset):
    """Loads (filename\\tlabel) pairs from data/train_labels.txt or val_labels.txt."""

    def __init__(
        self,
        labels_file: Path,
        images_dir: Path,
        converter: LabelConverter,
        *,
        img_h: int = TARGET_HEIGHT,
        augment: bool = False,
        use_he: bool = True,
        use_dft: bool = True,
        use_morph: bool = True,
    ) -> None:
        self.images_dir = images_dir
        self.converter = converter
        self.img_h = img_h
        self.augment = augment
        self.use_he = use_he
        self.use_dft = use_dft
        self.use_morph = use_morph
        self.rng = random.Random(42)
        self.samples: list[tuple[str, str]] = []

        if labels_file.exists():
            for line in labels_file.read_text(encoding="utf-8").splitlines():
                if not line.strip() or "\t" not in line:
                    continue
                filename, label = line.split("\t", 1)
                self.samples.append((filename.strip(), label.strip()))

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, idx: int) -> tuple[torch.Tensor, list[int], str]:
        filename, label = self.samples[idx]
        path = self.images_dir / filename
        img = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
        if img is None:
            raise FileNotFoundError(f"Missing OCR image: {path}")

        if self.augment:
            img = augment_image(img, self.rng)

        processed = preprocess_image(
            img,
            use_he=self.use_he,
            use_dft=self.use_dft,
            use_morph=self.use_morph,
            target_h=self.img_h,
        )
        tensor = torch.from_numpy((processed.astype(np.float32) / 255.0 - 0.5) / 0.5).unsqueeze(0)
        encoded = self.converter.encode(label)
        return tensor, encoded, label


def ocr_collate_fn(
    batch: list[tuple[torch.Tensor, list[int], str]],
) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor, list[str]]:
    """Pad variable-width images to max width in batch for CTCLoss."""
    tensors, targets, raw_labels = zip(*batch)
    max_w = max(t.shape[2] for t in tensors)
    img_h = tensors[0].shape[1]

    padded = torch.ones((len(tensors), 1, img_h, max_w), dtype=torch.float32)
    for i, t in enumerate(tensors):
        padded[i, :, :, : t.shape[2]] = t

    flat_targets = torch.tensor([c for seq in targets for c in seq], dtype=torch.long)
    target_lengths = torch.tensor([len(seq) for seq in targets], dtype=torch.long)
    return padded, flat_targets, target_lengths, list(raw_labels)
