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

## Private Cloudinary backup

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the repository root `.env` (or `backend/.env`). Then run:

```bash
cd backend
npm run build
node scripts/upload-ocr-dataset.mjs --dry-run \
  --archive /path/to/khmer_name_matching_splits.zip \
  --archive /path/to/datasets.zip
node scripts/upload-ocr-dataset.mjs \
  --archive /path/to/khmer_name_matching_splits.zip \
  --archive /path/to/datasets.zip
```

The command uploads all local OCR images, the two label files, and the two optional source archives as **authenticated** Cloudinary assets. Archives over 10 MiB are stored as ordered 8 MiB parts with a `.parts.json` integrity index. A local, git-ignored `data/cloudinary_manifest.ndjson` records asset IDs and hashes so reruns skip already uploaded content. Keep this manifest with your dataset backups. The script never sends the API secret to the browser. It does not train the OCR model or mark unlabeled images as supervised examples.
