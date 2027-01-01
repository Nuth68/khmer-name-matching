"""PyTorch CTCLoss training loop with Validation CER checkpointing."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import torch
import torch.nn as nn
from torch.utils.data import DataLoader

from app.model import BLANK_IDX, CRNNResNet18, LabelConverter
from app.preprocess import TARGET_HEIGHT
from training.dataset import OCRDataset, ocr_collate_fn

SERVICE_ROOT = Path(__file__).resolve().parent.parent
IMAGES_DIR = SERVICE_ROOT / "data" / "images"
TRAIN_LABELS = SERVICE_ROOT / "data" / "train_labels.txt"
VAL_LABELS = SERVICE_ROOT / "data" / "val_labels.txt"
WEIGHTS_PATH = SERVICE_ROOT / "weights" / "best_crnn_resnet18.pth"
HISTORY_PATH = SERVICE_ROOT / "weights" / "training_history.json"


def levenshtein(a: str, b: str) -> int:
    if len(a) < len(b):
        a, b = b, a
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, start=1):
        curr = [i]
        for j, cb in enumerate(b, start=1):
            curr.append(min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + (ca != cb)))
        prev = curr
    return prev[-1]


def compute_cer(preds: list[str], refs: list[str]) -> float:
    total_edits = 0
    total_chars = 0
    for p, r in zip(preds, refs):
        total_edits += levenshtein(p, r)
        total_chars += max(1, len(r))
    return total_edits / max(1, total_chars)


def build_alphabet(*label_files: Path) -> str:
    chars: set[str] = set()
    for lf in label_files:
        if not lf.exists():
            continue
        for line in lf.read_text(encoding="utf-8").splitlines():
            if "\t" in line:
                _, label = line.split("\t", 1)
                chars.update(label)
    return "".join(sorted(chars))


def main() -> None:
    parser = argparse.ArgumentParser(description="Train CRNNResNet18 OCR model.")
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--img-h", type=int, default=TARGET_HEIGHT)
    args = parser.parse_args()

    alphabet = build_alphabet(TRAIN_LABELS, VAL_LABELS)
    if not alphabet:
        raise RuntimeError("No labels found. Run training/generate_synthetic.py first.")

    converter = LabelConverter(alphabet)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    train_ds = OCRDataset(TRAIN_LABELS, IMAGES_DIR, converter, img_h=args.img_h, augment=True)
    val_ds = OCRDataset(VAL_LABELS, IMAGES_DIR, converter, img_h=args.img_h, augment=False)
    train_loader = DataLoader(train_ds, batch_size=args.batch_size, shuffle=True, collate_fn=ocr_collate_fn)
    val_loader = DataLoader(val_ds, batch_size=args.batch_size, shuffle=False, collate_fn=ocr_collate_fn)

    model = CRNNResNet18(num_classes=converter.num_classes).to(device)
    criterion = nn.CTCLoss(blank=BLANK_IDX, zero_infinity=True)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr)

    best_cer = float("inf")
    history: list[dict[str, float | int]] = []
    WEIGHTS_PATH.parent.mkdir(parents=True, exist_ok=True)

    for epoch in range(1, args.epochs + 1):
        model.train()
        total_loss = 0.0
        for imgs, targets, target_lens, _ in train_loader:
            imgs = imgs.to(device)
            targets = targets.to(device)
            log_probs = model(imgs)
            input_lens = torch.full((imgs.size(0),), log_probs.size(0), dtype=torch.long)
            loss = criterion(log_probs, targets, input_lens, target_lens)
            optimizer.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0)
            optimizer.step()
            total_loss += float(loss.item())

        model.eval()
        all_preds: list[str] = []
        all_refs: list[str] = []
        with torch.no_grad():
            for imgs, _, _, raw_labels in val_loader:
                log_probs = model(imgs.to(device))
                decoded = converter.decode_with_confidence(log_probs)
                all_preds.extend(text for text, _ in decoded)
                all_refs.extend(raw_labels)

        val_cer = compute_cer(all_preds, all_refs)
        avg_loss = total_loss / max(1, len(train_loader))
        history.append({"epoch": epoch, "loss": round(avg_loss, 6), "val_cer": round(val_cer, 6)})
        HISTORY_PATH.write_text(json.dumps(history, indent=2), encoding="utf-8")
        print(f"Epoch {epoch:02d}/{args.epochs} | loss={avg_loss:.4f} | val_cer={val_cer:.4f}", flush=True)

        if epoch == 1 or epoch % 5 == 0 or val_cer < best_cer:
            for sample_pred, sample_ref in list(zip(all_preds, all_refs))[:2]:
                print(f"    ref={sample_ref} | pred={sample_pred}", flush=True)

        if val_cer < best_cer:
            best_cer = val_cer
            torch.save(
                {
                    "model_state": model.state_dict(),
                    "alphabet": converter.alphabet,
                    "img_h": args.img_h,
                    "val_cer": best_cer,
                },
                WEIGHTS_PATH,
            )
            print(f"  -> Saved best checkpoint ({WEIGHTS_PATH.name}, val_cer={best_cer:.4f})", flush=True)


if __name__ == "__main__":
    main()
