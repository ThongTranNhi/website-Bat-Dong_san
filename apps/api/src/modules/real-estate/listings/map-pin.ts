import { createHmac } from 'node:crypto';
import type { LocationVisibility } from '../shared/listing-types.js';

/** Khoảng lệch của ghim gần đúng, tính bằng mét. */
const MIN_OFFSET_M = 150;
const MAX_OFFSET_M = 350;
const METERS_PER_DEGREE_LAT = 111_320;

export interface MapPin {
  lat: number;
  lng: number;
}

/** Khóa HMAC cho độ lệch ghim, dẫn xuất từ secret của server (không dùng trực tiếp khóa ký JWT). */
export function mapPinOffsetKey(serverSecret: string): Buffer {
  return createHmac('sha256', serverSecret).update('map-pin-offset:v1').digest();
}

const round = (value: number, digits: number) =>
  Math.round(value * 10 ** digits) / 10 ** digits;

/**
 * Tọa độ ghim công khai, tính khi tin được duyệt. EXACT: đúng tọa độ thành viên chọn.
 * APPROXIMATE: lệch 150–350 m theo hướng cố định suy ra từ id tin (cùng tin luôn cùng ghim,
 * nên không thể lấy trung bình nhiều lần để đoán vị trí thật), rồi làm tròn 4 chữ số (~11 m).
 * Độ lệch là HMAC với khóa bí mật phía server: id tin có thể lộ (ví dụ trong đường dẫn ảnh), nhưng không có
 * khóa thì không tính ngược được vị trí thật. Ghim được lưu khi duyệt, nên đổi khóa chỉ ảnh hưởng lần duyệt sau.
 */
export function publicMapPin(
  offsetKey: Buffer,
  listingId: string,
  latitude: number | null,
  longitude: number | null,
  visibility: LocationVisibility,
): MapPin | null {
  if (latitude === null || longitude === null) return null;
  if (visibility === 'EXACT')
    return { lat: round(latitude, 6), lng: round(longitude, 6) };

  const digest = createHmac('sha256', offsetKey).update(`map-pin:${listingId}`).digest();
  const angle = (digest.readUInt16BE(0) / 0xffff) * 2 * Math.PI;
  const distance =
    MIN_OFFSET_M + (digest.readUInt16BE(2) / 0xffff) * (MAX_OFFSET_M - MIN_OFFSET_M);
  const dLat = (distance * Math.cos(angle)) / METERS_PER_DEGREE_LAT;
  const dLng =
    (distance * Math.sin(angle)) /
    (METERS_PER_DEGREE_LAT * Math.cos((latitude * Math.PI) / 180));
  return {
    lat: round(Math.min(90, Math.max(-90, latitude + dLat)), 4),
    lng: round(Math.min(180, Math.max(-180, longitude + dLng)), 4),
  };
}
