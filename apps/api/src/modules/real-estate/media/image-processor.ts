import { createHash } from 'node:crypto';
import sharp, { type Metadata } from 'sharp';
import { RealEstateError } from '../shared/real-estate-error.js';

const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp']);
/** Cạnh dài tối đa của ảnh lưu trữ và ảnh thu nhỏ. */
const LARGE_EDGE = 2560;
const THUMB_EDGE = 480;
/** Chặn ảnh "bom giải nén" (kích thước khai báo cực lớn). */
const MAX_INPUT_PIXELS = 50_000_000;

// Máy chủ nhỏ (Render Free: 0.1 CPU, 512 MB RAM): xử lý từng ảnh một luồng và không giữ cache của libvips, để bộ nhớ
// trở lại ngay sau mỗi ảnh thay vì tích lũy tới khi bị dừng vì hết RAM.
sharp.concurrency(1);
sharp.cache(false);

export interface ProcessedImage {
  large: Buffer;
  thumb: Buffer;
  width: number;
  height: number;
  /** SHA-256 của tệp gốc, để bỏ ảnh tải trùng. */
  sha256: string;
  contentType: 'image/webp';
}

export interface ImageRules {
  minWidth: number;
  minHeight: number;
}

/**
 * Kiểm tra và chuẩn hóa ảnh tải lên. Định dạng được xác định từ nội dung tệp (không tin tên tệp hay
 * Content-Type). Ảnh được xoay theo EXIF rồi mã hóa lại sang WebP: sharp không giữ metadata nào
 * (EXIF, GPS, ICC, XMP) trừ khi được yêu cầu, nên tọa độ chụp ảnh bị loại bỏ.
 */
export async function processListingImage(
  input: Buffer,
  rules: ImageRules,
): Promise<ProcessedImage> {
  let metadata: Metadata;
  try {
    metadata = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch {
    throw new RealEstateError('MEDIA_UNSUPPORTED');
  }
  if (!metadata.format || !ACCEPTED_FORMATS.has(metadata.format))
    throw new RealEstateError('MEDIA_UNSUPPORTED');
  if ((metadata.pages ?? 1) > 1) throw new RealEstateError('MEDIA_UNSUPPORTED');

  // Kích thước sau khi xoay theo EXIF (orientation 5–8 đổi chiều rộng/cao).
  const rotated = (metadata.orientation ?? 1) >= 5;
  const width = (rotated ? metadata.height : metadata.width) ?? 0;
  const height = (rotated ? metadata.width : metadata.height) ?? 0;
  const [longSide, shortSide] = [Math.max(width, height), Math.min(width, height)];
  const [minLong, minShort] = [
    Math.max(rules.minWidth, rules.minHeight),
    Math.min(rules.minWidth, rules.minHeight),
  ];
  if (longSide < minLong || shortSide < minShort)
    throw new RealEstateError('MEDIA_TOO_SMALL');

  try {
    const base = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
    const large = await base
      .clone()
      .resize({ width: LARGE_EDGE, height: LARGE_EDGE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    const thumb = await base
      .clone()
      .resize({ width: THUMB_EDGE, height: THUMB_EDGE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 75 })
      .toBuffer();
    return {
      large: large.data,
      thumb,
      width: large.info.width,
      height: large.info.height,
      sha256: createHash('sha256').update(input).digest('hex'),
      contentType: 'image/webp',
    };
  } catch {
    throw new RealEstateError('MEDIA_UNSUPPORTED');
  }
}
