/**
 * Thu nhỏ ảnh trên trình duyệt trước khi tải lên.
 *
 * API chạy trên Render Free (0.1 CPU, 512 MB RAM) và nhận request qua proxy của Vercel: ảnh gốc 10 MB từ điện thoại vừa
 * chậm khi tải, vừa tốn CPU / RAM khi server giải mã. Ảnh dài hơn 2560 px hoặc nặng hơn ~3.5 MB được vẽ lại thành JPEG
 * (đúng chiều xoay EXIF, không giữ metadata). Server vẫn kiểm tra định dạng, kích thước và bỏ metadata như cũ; nếu
 * trình duyệt không hỗ trợ hoặc ảnh không giải mã được, gửi nguyên ảnh gốc để server trả lỗi rõ ràng.
 */

export const MAX_UPLOAD_EDGE = 2560;
export const UPLOAD_TARGET_BYTES = 3.5 * 1024 * 1024;
/** Kích thước tối thiểu server chấp nhận (media: 600 × 400). Thu nhỏ không được làm ảnh hợp lệ thành không hợp lệ. */
export const MIN_UPLOAD_WIDTH = 600;
export const MIN_UPLOAD_HEIGHT = 400;
const JPEG_QUALITY = 0.88;

export interface Size {
  width: number;
  height: number;
}

/**
 * Kích thước sau khi thu nhỏ, hoặc `null` nếu giữ nguyên ảnh gốc.
 * Chỉ thu nhỏ khi ảnh quá dài hoặc quá nặng, và không bao giờ xuống dưới kích thước tối thiểu.
 */
export function plannedUploadSize(size: Size, bytes: number): Size | null {
  const { width, height } = size;
  if (!(width > 0 && height > 0)) return null;
  const longEdge = Math.max(width, height);
  if (longEdge <= MAX_UPLOAD_EDGE && bytes <= UPLOAD_TARGET_BYTES) return null;

  const floor = Math.max(MIN_UPLOAD_WIDTH / width, MIN_UPLOAD_HEIGHT / height);
  const scale = Math.min(1, Math.max(MAX_UPLOAD_EDGE / longEdge, floor));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function jpegName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, '') || 'anh';
  return `${base}.jpg`;
}

export async function prepareImageForUpload(file: File): Promise<File> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }
  try {
    const target = plannedUploadSize({ width: bitmap.width, height: bitmap.height }, file.size);
    if (!target) return file;

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    // PNG / WebP có nền trong suốt: JPEG không có kênh alpha, nên tô nền trắng thay vì đen.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, target.width, target.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, target.width, target.height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], jpegName(file.name), { type: 'image/jpeg', lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}
