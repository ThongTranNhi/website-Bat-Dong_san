import { NominatimGeocoder } from './nominatim-geocoder.js';

function setup(response: () => Response = () =>
  Response.json([{ display_name: 'Chợ Bến Thành, Quận 1', lat: '10.7725', lon: '106.698' }]),
) {
  let clock = 0;
  const requests: { url: string; at: number; headers: HeadersInit | undefined }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    requests.push({ url, at: clock, headers: init.headers });
    return response();
  }) as unknown as typeof fetch;
  const geocoder = new NominatimGeocoder(
    { baseUrl: 'https://nominatim.test', userAgent: 'test-agent/1.0' },
    fetchFn,
    () => clock,
    async (ms) => {
      clock += ms;
    },
  );
  return { geocoder, requests };
}

describe('NominatimGeocoder', () => {
  it('tìm trong Việt Nam, tiếng Việt, gửi User-Agent; chuẩn hóa kết quả', async () => {
    const { geocoder, requests } = setup();
    expect(await geocoder.search('  Chợ   Bến Thành ')).toEqual([
      { label: 'Chợ Bến Thành, Quận 1', lat: 10.7725, lng: 106.698 },
    ]);
    const url = new URL(requests[0].url);
    expect(url.pathname).toBe('/search');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      q: 'chợ bến thành',
      countrycodes: 'vn',
      'accept-language': 'vi',
      limit: '5',
    });
    expect(requests[0].headers).toMatchObject({ 'user-agent': 'test-agent/1.0' });
  });

  it('cache theo truy vấn đã chuẩn hóa; các request cách nhau ít nhất 1,1 giây', async () => {
    const { geocoder, requests } = setup();
    await Promise.all([
      geocoder.search('Quận 1'),
      geocoder.search('Quận 3'),
      geocoder.reverse(10.77251, 106.69812),
    ]);
    await geocoder.search('quận 1');
    expect(requests).toHaveLength(3);
    expect(requests[1].at - requests[0].at).toBeGreaterThanOrEqual(1100);
    expect(requests[2].at - requests[1].at).toBeGreaterThanOrEqual(1100);
    // Tọa độ gửi ra ngoài được làm tròn 4 chữ số.
    expect(new URL(requests[2].url).searchParams.get('lat')).toBe('10.7725');
  });

  it('lỗi từ dịch vụ được báo GEOCODING_UNAVAILABLE và không bị cache', async () => {
    let ok = false;
    const { geocoder, requests } = setup(() =>
      ok ? Response.json([]) : new Response('busy', { status: 429 }),
    );
    await expect(geocoder.search('Quận 1')).rejects.toMatchObject({ code: 'GEOCODING_UNAVAILABLE' });
    ok = true;
    await expect(geocoder.search('Quận 1')).resolves.toEqual([]);
    expect(requests).toHaveLength(2);
  });
});
