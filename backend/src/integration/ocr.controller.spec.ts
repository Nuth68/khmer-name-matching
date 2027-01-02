import { BadGatewayException, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { OcrController } from './ocr.controller.js';

const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.from('image')]);

describe('OcrController', () => {
  const controller = new OcrController();

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('forwards a validated image with the private service token', async () => {
    vi.stubEnv('OCR_SERVICE_TOKEN', 'secret');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ text: 'សុខ ដារ៉ា' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(controller.extract({ buffer: png, size: png.length, mimetype: 'image/png' })).resolves.toEqual({
      success: true,
      data: { text: 'សុខ ដារ៉ា' },
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:8000/api/ocr/extract');
    expect(init.headers).toEqual({ Authorization: 'Bearer secret' });
    expect(init.body).toBeInstanceOf(FormData);
  });

  it('rejects mismatched image type before contacting OCR', async () => {
    vi.stubEnv('OCR_SERVICE_TOKEN', 'secret');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(controller.extract({ buffer: png, size: png.length, mimetype: 'image/jpeg' })).rejects.toBeInstanceOf(BadRequestException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails closed without a service token or with malformed OCR output', async () => {
    vi.stubEnv('OCR_SERVICE_TOKEN', '');
    await expect(controller.extract({ buffer: png, size: png.length, mimetype: 'image/png' })).rejects.toBeInstanceOf(ServiceUnavailableException);
    vi.stubEnv('OCR_SERVICE_TOKEN', 'secret');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ wrong: true }), { status: 200 })));
    await expect(controller.extract({ buffer: png, size: png.length, mimetype: 'image/png' })).rejects.toBeInstanceOf(BadGatewayException);
  });
});
