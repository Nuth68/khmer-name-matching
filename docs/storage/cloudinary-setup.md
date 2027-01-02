# Cloudinary setup

The Cloudinary integration stores Live Scan photos and OCR dataset files as `authenticated` assets. [Cloudinary's authenticated delivery type](https://cloudinary.com/documentation/upload_parameters#authenticated_assets) restricts both original assets and derived images; ordinary unsigned URLs cannot read them.

## Heroku API app

The deployed API app is `name-khmer-matching-api`. The web and NLP apps do not need Cloudinary credentials. The backend accepts either the three separate variables below or the `CLOUDINARY_URL` supplied by the [Cloudinary Heroku add-on](https://devcenter.heroku.com/articles/cloudinary). The add-on must be attached to the API app. Its Starter plan is listed as free in [Heroku Elements](https://elements.heroku.com/addons/cloudinary); check the displayed plan before confirming installation.

After the add-on is provisioned, verify that `CLOUDINARY_URL` is present in the API app's config vars. Keep its value secret. The app's current backend image must be rebuilt and released before Live Scan can use it. Changing Heroku config vars by itself does not deploy these source changes.

To sync the local OCR dataset to the add-on account without printing the URL, run from `backend/` after building:

```bash
CLOUDINARY_URL="$(heroku config:get CLOUDINARY_URL --app name-khmer-matching-api)" \
  node scripts/upload-ocr-dataset.mjs --dry-run \
    --archive /Users/mac/Downloads/khmer_name_matching_splits.zip \
    --archive /Users/mac/Downloads/datasets.zip
CLOUDINARY_URL="$(heroku config:get CLOUDINARY_URL --app name-khmer-matching-api)" \
  node scripts/upload-ocr-dataset.mjs \
    --archive /Users/mac/Downloads/khmer_name_matching_splits.zip \
    --archive /Users/mac/Downloads/datasets.zip
```

These archive paths refer to the local copies used to build the OCR dataset. The script uploads the images, labels, and archives directly from the local machine; they are not part of the Heroku backend image.

The Starter add-on limits each raw file to 10 MiB. The uploader splits larger ZIP archives into authenticated 8 MiB parts and uploads a `.parts.json` index containing the original SHA-256 and ordered part hashes. To restore an archive, download its parts in index order, concatenate their bytes, and verify the resulting SHA-256 against the index.

## Local development

1. In the [Cloudinary API Keys page](https://console.cloudinary.com/settings/api-keys), get the cloud name, API key, and API secret.
2. Put these values in the repository root `.env` for Docker Compose, or in `backend/.env` when running NestJS locally:

   ```dotenv
   CLOUDINARY_CLOUD_NAME=your-cloud-name
   CLOUDINARY_API_KEY=your-api-key
   CLOUDINARY_API_SECRET=your-api-secret
   ```

3. Restart or redeploy the backend with those variables. For Docker Compose, rebuild the backend image if the code changed, then run `docker compose up -d backend`. Keep the API secret out of web environment variables and Git.
4. For the OCR dataset, run the commands in [ocr-service/DATASET.md](../../ocr-service/DATASET.md#private-cloudinary-backup). The sync can resume after interruption using its local manifest.

Live Scan uploads a validated PNG or JPEG to Cloudinary before calling the OCR service. The API returns a Cloudinary asset ID with the OCR result. The original image is not made public. A failed Cloudinary upload returns an error instead of claiming that the scan was saved.

Cloudinary credentials are deliberately absent from the example configuration. Until real credentials are added, the new Live Scan upload route returns `Cloudinary storage is not configured.` Do not deploy that route as a replacement for an in-use scanner until credentials are set.
