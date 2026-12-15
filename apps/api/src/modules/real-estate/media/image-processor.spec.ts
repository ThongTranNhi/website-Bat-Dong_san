import sharp from 'sharp';
import { processListingImage } from './image-processor.js';

const RULES = { minWidth: 600, minHeight: 400 };

function photo(width: number, height: number, format: 'jpeg' | 'png' | 'webp' | 'gif' = 'jpeg') {
  return sharp({
    create: { width, height, channels: 3, background: { r: 120, g: 160, b: 200 } },
  })
    .toFormat(format)
    .toBuffer();
}

async function expectCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ code });
}

describe('processListingImage', () => {
  it('chuyển sang WebP, giới hạn cạnh dài 2560 px và tạo ảnh thu nhỏ 480 px', async () => {
    const result = await processListingImage(await photo(3200, 1800), RULES);
    expect(result.contentType).toBe('image/webp');
    expect([result.width, result.height]).toEqual([2560, 1440]);
    expect((await sharp(result.large).metadata()).format).toBe('webp');
    const thumb = await sharp(result.thumb).metadata();
    expect(Math.max(thumb.width ?? 0, thumb.height ?? 0)).toBe(480);
    expect(result.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('bỏ toàn bộ metadata EXIF (gồm GPS) và xoay ảnh theo hướng chụp', async () => {
    const withExif = await sharp(await photo(800, 600))
      .withMetadata({ orientation: 6 })
      .withExif({
        IFD0: { Make: 'TestCam' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '10/1 46/1 23/1' },
      })
      .jpeg()
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();

    const result = await processListingImage(withExif, RULES);
    const metadata = await sharp(result.large).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.orientation).toBeUndefined();
    // Orientation 6 (xoay 90°): ảnh 800×600 thành 600×800.
    expect([result.width, result.height]).toEqual([600, 800]);
  });

  it('nhận PNG và WebP; từ chối GIF và tệp không phải ảnh', async () => {
    await expect(processListingImage(await photo(800, 600, 'png'), RULES)).resolves.toBeDefined();
    await expect(processListingImage(await photo(800, 600, 'webp'), RULES)).resolves.toBeDefined();
    await expectCode(processListingImage(await photo(800, 600, 'gif'), RULES), 'MEDIA_UNSUPPORTED');
    await expectCode(processListingImage(Buffer.from('not an image'), RULES), 'MEDIA_UNSUPPORTED');
  });

  it('từ chối ảnh độ phân giải thấp (theo cả hai chiều xoay)', async () => {
    await expectCode(processListingImage(await photo(500, 400), RULES), 'MEDIA_TOO_SMALL');
    await expect(processListingImage(await photo(400, 600), RULES)).resolves.toBeDefined();
  });
});
