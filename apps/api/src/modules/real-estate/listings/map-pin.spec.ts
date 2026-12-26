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

  describe('một thành phần trùng tọa độ thật do làm tròn 4 chữ số (dữ liệu cố định)', () => {
    // Tọa độ nhập 4 chữ số như form đăng tin. Với khóa kiểm thử ở trên:
    // 'listing-29' lệch gần đúng hướng Đông → vĩ độ làm tròn ra đúng giá trị cũ;
    // 'listing-38' lệch gần đúng hướng Bắc → kinh độ làm tròn ra đúng giá trị cũ.
    const typed = { lat: 10.7731, lng: 106.7004 };
    const cases = [
      { id: 'listing-29', sameAxis: 'lat', movedAxis: 'lng' },
      { id: 'listing-38', sameAxis: 'lng', movedAxis: 'lat' },
    ] as const;

    for (const { id, sameAxis, movedAxis } of cases) {
      it(`${id}: ${sameAxis} trùng nhưng ghim vẫn cách vị trí thật 150–350 m`, () => {
        const pin = publicMapPin(id, typed.lat, typed.lng, 'APPROXIMATE')!;
        // Đúng là trường hợp trùng một thành phần (nếu đổi thuật toán, cập nhật id cho khớp).
        expect(pin[sameAxis]).toBe(typed[sameAxis]);
        expect(pin[movedAxis]).not.toBe(typed[movedAxis]);
        expect(pin).not.toEqual(typed);
        const distance = distanceMeters(typed, pin);
        expect(distance).toBeGreaterThan(140);
        expect(distance).toBeLessThan(360);
      });
    }
  });

  it('APPROXIMATE luôn khác cặp tọa độ thật và nằm trong 140–360 m (1000 id cố định)', () => {
    const typed = { lat: 10.7731, lng: 106.7004 };
    for (let i = 0; i < 1000; i++) {
      const pin = publicMapPin(`fixed-${i}`, typed.lat, typed.lng, 'APPROXIMATE')!;
      expect(pin).not.toEqual(typed);
      const distance = distanceMeters(typed, pin);
      expect(distance).toBeGreaterThan(140);
      expect(distance).toBeLessThan(360);
    }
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
