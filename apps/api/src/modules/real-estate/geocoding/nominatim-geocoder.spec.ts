import { NominatimGeocoder, searchVariants } from './nominatim-geocoder.js';

function setup(response: (url: string) => Response = () =>
  Response.json([{ display_name: 'Chợ Bến Thành, Quận 1', lat: '10.7725', lon: '106.698' }]),
) {
  let clock = 0;
  const requests: { url: string; at: number; headers: HeadersInit | undefined }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    requests.push({ url, at: clock, headers: init.headers });
    return response(url);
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
      viewbox: '106.35,11.17,107.05,10.35',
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

  it('không có kết quả thì thử lại bản bỏ số nhà, phường/quận cũ và bỏ dấu; có kết quả thì dừng', async () => {
    const { geocoder, requests } = setup((url) =>
      new URL(url).searchParams.get('q') === 'bui dinh tuy binh thanh'
        ? Response.json([{ display_name: 'Bùi Đình Tuý, Phường Bình Thạnh', lat: '10.81', lon: '106.70' }])
        : Response.json([]),
    );
    expect(await geocoder.search('214/29A Bùi Đình Túy Phường 12 quận bình thạnh')).toEqual([
      { label: 'Bùi Đình Tuý, Phường Bình Thạnh', lat: 10.81, lng: 106.7 },
    ]);
    expect(requests.map((request) => new URL(request.url).searchParams.get('q'))).toEqual([
      '214/29a bùi đình túy phường 12 quận bình thạnh',
      'bui dinh tuy binh thanh',
    ]);

    // Lần sau dùng cache, không gửi thêm request.
    await geocoder.search('214/29A Bùi Đình Túy Phường 12 quận bình thạnh');
    expect(requests).toHaveLength(2);
  });
});

describe('searchVariants', () => {
  it.each([
    ['214/29A Bùi Đình Túy, Phường 12, Quận Bình Thạnh', 'bui dinh tuy binh thanh'],
    ['Số 12 đường Nguyễn Huệ, P. Bến Nghé, Q.1, TP.HCM', 'nguyen hue p. ben nghe tp.hcm'],
    ['hẻm 51/3 Thảo Điền, Thủ Đức', 'thao dien thu duc'],
  ])('%s → %s', (query, simplified) => {
    expect(searchVariants(query)).toEqual([query.toLowerCase().replace(/\s+/g, ' '), simplified]);
  });

  it('không lặp lại khi bản rút gọn trùng câu gốc, bỏ biến thể rỗng', () => {
    expect(searchVariants('  le loi ')).toEqual(['le loi']);
    expect(searchVariants('Quận 1')).toEqual(['quận 1']);
  });
});
