"""4-stage preprocessing ablation script (Raw vs. HE vs. HE+DFT vs. HE+DFT+Morph)."""

from __future__ import annotations

from pathlib import Path

import torch
from torch.utils.data import DataLoader

from app.model import CRNNResNet18, LabelConverter
from app.preprocess import TARGET_HEIGHT
from training.dataset import OCRDataset, ocr_collate_fn
from training.train import compute_cer

SERVICE_ROOT = Path(__file__).resolve().parent.parent
IMAGES_DIR = SERVICE_ROOT / "data" / "images"
VAL_LABELS = SERVICE_ROOT / "data" / "val_labels.txt"
WEIGHTS_PATH = SERVICE_ROOT / "weights" / "best_crnn_resnet18.pth"

STAGES = (
    ("1_raw", False, False, False),
    ("2_he_only", True, False, False),
    ("3_he_dft", True, True, False),
    ("4_he_dft_morph", True, True, True),
)


def main() -> None:
    if not WEIGHTS_PATH.exists():
        raise FileNotFoundError(
            f"Missing checkpoint {WEIGHTS_PATH}. Run training/train.py first."
        )

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    ckpt = torch.load(WEIGHTS_PATH, map_location=device)
    converter = LabelConverter(str(ckpt["alphabet"]))
    img_h = int(ckpt.get("img_h", TARGET_HEIGHT))

    model = CRNNResNet18(num_classes=converter.num_classes).to(device)
    model.load_state_dict(ckpt["model_state"])
    model.eval()

    print("=== 4-Stage OCR Preprocessing Ablation ===")
    for name, use_he, use_dft, use_morph in STAGES:
        ds = OCRDataset(
            VAL_LABELS,
            IMAGES_DIR,
            converter,
            img_h=img_h,
            augment=False,
            use_he=use_he,
            use_dft=use_dft,
            use_morph=use_morph,
        )
        loader = DataLoader(ds, batch_size=16, shuffle=False, collate_fn=ocr_collate_fn)
        preds: list[str] = []
        refs: list[str] = []
        with torch.no_grad():
            for imgs, _, _, raw_labels in loader:
                log_probs = model(imgs.to(device))
                decoded = converter.decode_with_confidence(log_probs)
                preds.extend(text for text, _ in decoded)
                refs.extend(raw_labels)
        cer = compute_cer(preds, refs)
        print(f"  {name:16s} | n={len(refs):4d} | CER={cer:.4f}")


if __name__ == "__main__":
    main()
