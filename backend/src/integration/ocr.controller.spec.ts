import { BadRequestException } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard.js';
import type { CloudinaryStorageService } from '../storage/cloudinary-storage.service.js';
import { OcrController } from './ocr.controller.js';

const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.from('image')]);

describe('OcrController', () => {
  const upload = vi.fn().mockResolvedValue({ assetId: 'stored-asset', publicId: 'private-id', resourceType: 'image' });
  const controller = new OcrController({ upload } as unknown as CloudinaryStorageService);
  const req = { user: { organizationId: 'org-1' } } as AuthenticatedRequest;

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    upload.mockClear();
  });

  it('forwards a validated image with the private service token', async () => {
    vi.stubEnv('OCR_SERVICE_TOKEN', 'secret');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ text: 'សុខ ដារ៉ា' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(controller.extract({ buffer: png, size: png.length, mimetype: 'image/png' }, req)).resolves.toEqual({
      success: true,
      data: { text: 'សុខ ដារ៉ា', ocrError: null, scanAssetId: 'stored-asset' },
    });
    expect(upload).toHaveBeenCalledWith(png, expect.objectContaining({
      resourceType: 'image', folder: 'live-scans', mimeType: 'image/png',
    }));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:8000/api/ocr/extract');
    expect(init.headers).toEqual({ Authorization: 'Bearer secret' });
    expect(init.body).toBeInstanceOf(FormData);
  });

  it('rejects mismatched image type before contacting OCR', async () => {
    vi.stubEnv('OCR_SERVICE_TOKEN', 'secret');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(controller.extract({ buffer: png, size: png.length, mimetype: 'image/jpeg' }, req)).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it('fails closed without a service token or with malformed OCR output', async () => {
    vi.stubEnv('OCR_SERVICE_TOKEN', '');
    await expect(controller.extract({ buffer: png, size: png.length, mimetype: 'image/png' }, req)).resolves.toEqual({
      success: true, data: { text: null, ocrError: 'OCR is not configured.', scanAssetId: 'stored-asset' },
    });
    vi.stubEnv('OCR_SERVICE_TOKEN', 'secret');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ wrong: true }), { status: 200 })));
    await expect(controller.extract({ buffer: png, size: png.length, mimetype: 'image/png' }, req)).resolves.toEqual({
      success: true, data: { text: null, ocrError: 'OCR returned an invalid response.', scanAssetId: 'stored-asset' },
    });
  });
});
