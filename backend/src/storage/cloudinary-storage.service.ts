import { randomUUID } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';

export type CloudinaryResourceType = 'image' | 'raw';

export interface StoredCloudinaryAsset {
  assetId: string;
  publicId: string;
  resourceType: CloudinaryResourceType;
}

interface UploadOptions {
  resourceType: CloudinaryResourceType;
  mimeType: string;
  folder: 'live-scans' | 'ocr-dataset';
  fileName?: string;
  publicId?: string;
}

function configuration(): { cloudName: string; apiKey: string; apiSecret: string } {
  let cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? '';
  let apiKey = process.env.CLOUDINARY_API_KEY?.trim() ?? '';
  let apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() ?? '';
  if ((!cloudName || !apiKey || !apiSecret) && process.env.CLOUDINARY_URL?.trim()) {
    try {
      const url = new URL(process.env.CLOUDINARY_URL.trim());
      if (url.protocol === 'cloudinary:' && !url.pathname.replaceAll('/', '') && !url.search && !url.hash) {
        cloudName = decodeURIComponent(url.hostname);
        apiKey = decodeURIComponent(url.username);
        apiSecret = decodeURIComponent(url.password);
      }
    } catch {
      // Report the same configuration error without exposing credential text.
    }
  }
  if (!/^[A-Za-z0-9_-]+$/.test(cloudName) || !apiKey || !apiSecret) {
    throw new ServiceUnavailableException('Cloudinary storage is not configured.');
  }
  return { cloudName, apiKey, apiSecret };
}

@Injectable()
export class CloudinaryStorageService {
  async upload(buffer: Buffer, options: UploadOptions): Promise<StoredCloudinaryAsset> {
    const { cloudName, apiKey, apiSecret } = configuration();
    const publicId = options.publicId ?? `khmer-name-matching/${options.folder}/${randomUUID()}`;
    if (!/^khmer-name-matching\/(live-scans|ocr-dataset)\/[A-Za-z0-9_./-]+$/.test(publicId) || publicId.includes('..')) {
      throw new ServiceUnavailableException('Invalid Cloudinary asset path.');
    }

    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(buffer)], { type: options.mimeType }), options.fileName ?? 'upload');
    form.append('public_id', publicId);
    form.append('type', 'authenticated');
    form.append('overwrite', 'false');

    let response: Response;
    try {
      response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/${options.resourceType}/upload`,
        {
          method: 'POST',
          headers: { Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString('base64')}` },
          body: form,
          signal: AbortSignal.timeout(120_000),
        },
      );
    } catch {
      throw new ServiceUnavailableException('Cloudinary storage is unavailable.');
    }
    if (!response.ok) throw new ServiceUnavailableException('Cloudinary storage rejected the upload.');

    const result: unknown = await response.json().catch(() => null);
    if (
      !result || typeof result !== 'object' ||
      !('asset_id' in result) || typeof result.asset_id !== 'string' ||
      !('public_id' in result) || result.public_id !== publicId ||
      !('resource_type' in result) || result.resource_type !== options.resourceType ||
      !('type' in result) || result.type !== 'authenticated'
    ) {
      throw new ServiceUnavailableException('Cloudinary storage returned an invalid response.');
    }
    return { assetId: result.asset_id, publicId, resourceType: options.resourceType };
  }
}
