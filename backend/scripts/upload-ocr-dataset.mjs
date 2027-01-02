/** Resume-safe upload of local OCR images, labels, and optional source archives. */
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { CloudinaryStorageService } from '../dist/storage/cloudinary-storage.service.js';

const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(backendRoot, '..');
const datasetRoot = resolve(repoRoot, 'ocr-service/data');
const manifestPath = join(datasetRoot, 'cloudinary_manifest.ndjson');
const MAX_RAW_BYTES = 10 * 1024 * 1024;
const ARCHIVE_PART_BYTES = 8 * 1024 * 1024;
loadDotenv({ path: join(repoRoot, '.env'), quiet: true });
loadDotenv({ path: join(backendRoot, '.env'), quiet: true });

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const archivePaths = [];
for (let index = 0; index < args.length; index++) {
  if (args[index] === '--archive') {
    if (!args[index + 1]) throw new Error('--archive requires a ZIP file path.');
    archivePaths.push(resolve(args[++index]));
  } else if (args[index] !== '--dry-run') {
    throw new Error(`Unknown argument: ${args[index]}`);
  }
}

async function walk(folder) {
  const paths = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) paths.push(...await walk(path));
    else if (entry.isFile() && path.toLowerCase().endsWith('.png')) paths.push(path);
  }
  return paths;
}

const files = (await walk(join(datasetRoot, 'images')))
  .sort()
  .map(path => ({ path, key: `images/${relative(join(datasetRoot, 'images'), path).replaceAll('\\', '/')}`, mimeType: 'image/png', resourceType: 'image', category: 'images', extension: '' }));
for (const name of ['train_labels.txt', 'val_labels.txt']) {
  const path = join(datasetRoot, name);
  if (existsSync(path)) files.push({ path, key: name, mimeType: 'text/plain', resourceType: 'raw', category: 'labels', extension: '.txt' });
}
for (const path of archivePaths) {
  if (!path.toLowerCase().endsWith('.zip')) throw new Error(`Expected ZIP archive: ${path}`);
  const bytes = await readFile(path);
  if (bytes.length <= MAX_RAW_BYTES) {
    files.push({ path, bytes, key: `archives/${basename(path)}`, mimeType: 'application/zip', resourceType: 'raw', category: 'archives', extension: '.zip' });
    continue;
  }

  // The Starter add-on rejects individual raw assets over 10 MiB. Store large
  // archives as ordered, authenticated parts plus an integrity index.
  const parts = [];
  for (let offset = 0, number = 1; offset < bytes.length; offset += ARCHIVE_PART_BYTES, number++) {
    const part = bytes.subarray(offset, offset + ARCHIVE_PART_BYTES);
    const extension = `.part${String(number).padStart(3, '0')}`;
    const sha256 = createHash('sha256').update(part).digest('hex');
    const publicId = `khmer-name-matching/ocr-dataset/archives/${sha256.slice(0, 32)}${extension}`;
    parts.push({ key: `archives/${basename(path)}${extension}`, sha256, size: part.length, publicId });
    files.push({ path, bytes: part, key: parts.at(-1).key, mimeType: 'application/octet-stream', resourceType: 'raw', category: 'archives', extension });
  }
  const index = Buffer.from(JSON.stringify({
    name: basename(path),
    sha256: createHash('sha256').update(bytes).digest('hex'),
    size: bytes.length,
    parts,
  }, null, 2));
  files.push({ path, bytes: index, key: `archives/${basename(path)}.parts.json`, mimeType: 'application/json', resourceType: 'raw', category: 'archives', extension: '.json' });
}

const byKey = new Map();
const byContent = new Map();
if (existsSync(manifestPath)) {
  for (const line of readFileSync(manifestPath, 'utf8').split('\n')) {
    if (!line) continue;
    const entry = JSON.parse(line);
    byKey.set(entry.key, entry);
    byContent.set(`${entry.resourceType}:${entry.sha256}:${entry.extension}`, entry);
  }
}

const storage = new CloudinaryStorageService();
if (!dryRun && !(
  process.env.CLOUDINARY_URL?.trim() ||
  (process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
    process.env.CLOUDINARY_API_KEY?.trim() &&
    process.env.CLOUDINARY_API_SECRET?.trim())
)) {
  throw new Error('Set CLOUDINARY_URL or all three CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET variables before uploading.');
}
let uploaded = 0;
let reused = 0;
let planned = 0;
const pendingByContent = new Map();
for (const file of files) {
  const bytes = file.bytes ?? await readFile(file.path);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const existing = byKey.get(file.key);
  if (existing?.sha256 === sha256 && existing.resourceType === file.resourceType && existing.extension === file.extension) {
    reused++;
    continue;
  }
  const contentKey = `${file.resourceType}:${sha256}:${file.extension}`;
  const matchingAsset = byContent.get(contentKey);
  if (dryRun) {
    planned++;
    continue;
  }
  if (matchingAsset) {
    const entry = { key: file.key, sha256, extension: file.extension, ...matchingAsset };
    appendFileSync(manifestPath, `${JSON.stringify(entry)}\n`, 'utf8');
    byKey.set(file.key, entry);
    reused++;
    continue;
  }
  const pending = pendingByContent.get(contentKey) ?? [];
  pending.push({ file, bytes, sha256 });
  pendingByContent.set(contentKey, pending);
}

if (!dryRun) {
  const groups = [...pendingByContent.values()];
  let nextGroup = 0;
  async function uploadWorker() {
    while (nextGroup < groups.length) {
      const group = groups[nextGroup++];
      const { file, bytes, sha256 } = group[0];
      const asset = await storage.upload(bytes, {
        resourceType: file.resourceType,
        mimeType: file.mimeType,
        folder: 'ocr-dataset',
        fileName: basename(file.key),
        publicId: `khmer-name-matching/ocr-dataset/${file.category}/${sha256.slice(0, 32)}${file.extension}`,
      });
      for (const item of group) {
        const entry = { key: item.file.key, sha256, extension: item.file.extension, ...asset };
        appendFileSync(manifestPath, `${JSON.stringify(entry)}\n`, 'utf8');
        byKey.set(item.file.key, entry);
      }
      byContent.set(`${file.resourceType}:${sha256}:${file.extension}`, asset);
      uploaded++;
      reused += group.length - 1;
    }
  }
  const outcomes = await Promise.allSettled(Array.from({ length: Math.min(6, groups.length) }, uploadWorker));
  const failure = outcomes.find(outcome => outcome.status === 'rejected');
  if (failure) throw failure.reason;
}
console.log(dryRun
  ? `Planned ${planned} uploads; ${reused} already recorded in ${manifestPath}.`
  : `Uploaded ${uploaded} assets; reused ${reused}. Manifest: ${manifestPath}`);
