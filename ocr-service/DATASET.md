# Local OCR dataset

The OCR training loader reads `data/train_labels.txt` and `data/val_labels.txt`.
Each line is an image path relative to `data/images/`, a tab, and its ground-truth transcription.

The local import from `khmer_name_matching_splits.zip` adds 180 labeled images from 30 Khmer–Latin name pairs. The clean, 48 px, and raw versions of each pair stay in the same split: 144 training images and 36 validation images. Every fifth source row is assigned to validation. The archive's dates of birth, gender, and receipt numbers are not copied into the OCR labels.

`datasets.zip` adds 1,200 images under `data/images/printed_62k/` and `data/images/synthetic_1m/`. It contains no transcription labels or embedded PNG text metadata, so these images are excluded from supervised training and validation. Filename fragments such as `train` and `val` are not transcriptions.

To repeat the local import:

```bash
python -m training.import_local_archives \
  --name-splits /path/to/khmer_name_matching_splits.zip \
  --image-only /path/to/datasets.zip
```

Run the command from `ocr-service/` with Pillow installed. The importer validates image paths and PNGs, checks existing images and labels for conflicts, and can be rerun without duplicating label entries. Images and label files are git-ignored because they may contain personal data.
