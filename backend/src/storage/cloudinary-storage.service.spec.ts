import { ServiceUnavailableException } from '@nestjs/common';
import { CloudinaryStorageService } from './cloudinary-storage.service.js';

describe('CloudinaryStorageService', () => {
  const service = new CloudinaryStorageService();
  const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const options = {
    resourceType: 'image' as const,
    mimeType: 'image/png',
    folder: 'live-scans' as const,
    publicId: 'khmer-name-matching/live-scans/org-1/scan-1',
  };

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('uploads with authenticated delivery and keeps credentials on the server', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo-cloud');
    vi.stubEnv('CLOUDINARY_API_KEY', 'key');
    vi.stubEnv('CLOUDINARY_API_SECRET', 'secret');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      asset_id: 'asset-1', public_id: options.publicId, resource_type: 'image', type: 'authenticated',
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.upload(bytes, options)).resolves.toEqual({
      assetId: 'asset-1', publicId: options.publicId, resourceType: 'image',
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    expect(init.headers).toEqual({ Authorization: `Basic ${Buffer.from('key:secret').toString('base64')}` });
    const form = init.body as FormData;
    expect(form.get('type')).toBe('authenticated');
    expect(form.get('overwrite')).toBe('false');
    expect(form.get('public_id')).toBe(options.publicId);
  });

  it('fails closed when credentials are absent or the response is not private', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', '');
    await expect(service.upload(bytes, options)).rejects.toBeInstanceOf(ServiceUnavailableException);
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', 'demo-cloud');
    vi.stubEnv('CLOUDINARY_API_KEY', 'key');
    vi.stubEnv('CLOUDINARY_API_SECRET', 'secret');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      asset_id: 'asset-1', public_id: options.publicId, resource_type: 'image', type: 'upload',
    }), { status: 200 })));
    await expect(service.upload(bytes, options)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('accepts the CLOUDINARY_URL supplied by the Heroku add-on', async () => {
    vi.stubEnv('CLOUDINARY_CLOUD_NAME', '');
    vi.stubEnv('CLOUDINARY_API_KEY', '');
    vi.stubEnv('CLOUDINARY_API_SECRET', '');
    vi.stubEnv('CLOUDINARY_URL', 'cloudinary://addon-key:addon-secret@demo-cloud');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      asset_id: 'asset-2', public_id: options.publicId, resource_type: 'image', type: 'authenticated',
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await service.upload(bytes, options);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    expect(init.headers).toEqual({ Authorization: `Basic ${Buffer.from('addon-key:addon-secret').toString('base64')}` });
  });
});
