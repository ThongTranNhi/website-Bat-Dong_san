import { publicMapPin } from './map-pin.js';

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
});
