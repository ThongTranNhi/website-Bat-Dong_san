import { createHash } from 'node:crypto';
import { mapPinOffsetKey, publicMapPin as pinWithKey } from './map-pin.js';

const KEY = mapPinOffsetKey('khoa-bi-mat-cua-server-dung-cho-kiem-thu-0123456789');
const publicMapPin = (...args: Parameters<typeof pinWithKey> extends [Buffer, ...infer Rest] ? Rest : never) =>
  pinWithKey(KEY, ...args);

const distanceMeters = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const dLat = (b.lat - a.lat) * 111_320;
  const dLng = (b.lng - a.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
};

describe('publicMapPin', () => {
  const exact = { lat: 10.773123, lng: 106.700456 };

  it('không có tọa độ thì không có ghim', () => {
    expect(publicMapPin('listing-1', null, 106.7, 'APPROXIMATE')).toBeNull();
  });

  it('EXACT giữ đúng tọa độ', () => {
    expect(publicMapPin('listing-1', exact.lat, exact.lng, 'EXACT')).toEqual(exact);
  });

  it('APPROXIMATE lệch khoảng 150–350 m, cố định theo tin', () => {
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const pin = publicMapPin(id, exact.lat, exact.lng, 'APPROXIMATE')!;
      const distance = distanceMeters(exact, pin);
      // Làm tròn 4 chữ số thêm tối đa ~8 m.
      expect(distance).toBeGreaterThan(140);
      expect(distance).toBeLessThan(360);
      expect(publicMapPin(id, exact.lat, exact.lng, 'APPROXIMATE')).toEqual(pin);
    }
    expect(publicMapPin('a', exact.lat, exact.lng, 'APPROXIMATE')).not.toEqual(
      publicMapPin('b', exact.lat, exact.lng, 'APPROXIMATE'),
    );
  });

  it('không tính ngược được vị trí thật nếu chỉ biết id tin (độ lệch phụ thuộc khóa bí mật)', () => {
    const pin = publicMapPin('listing-uuid', exact.lat, exact.lng, 'APPROXIMATE')!;
    // Cách tính cũ (sha256 không khóa) mà người ngoài tái tạo được: không còn ra đúng ghim.
    const digest = createHash('sha256').update('map-pin:listing-uuid').digest();
    const angle = (digest.readUInt16BE(0) / 0xffff) * 2 * Math.PI;
    const distance = 150 + (digest.readUInt16BE(2) / 0xffff) * 200;
    const guess = {
      lat: Math.round((pin.lat - (distance * Math.cos(angle)) / 111_320) * 1e4) / 1e4,
      lng: Math.round((pin.lng - (distance * Math.sin(angle)) / (111_320 * Math.cos((exact.lat * Math.PI) / 180))) * 1e4) / 1e4,
    };
    expect(distanceMeters(exact, guess)).toBeGreaterThan(50);
    // Khóa khác cho ghim khác.
    const other = pinWithKey(mapPinOffsetKey('mot-khoa-khac-hoan-toan-0123456789-abcdef'), 'listing-uuid', exact.lat, exact.lng, 'APPROXIMATE');
    expect(other).not.toEqual(pin);
  });
});
