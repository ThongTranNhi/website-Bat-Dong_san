import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Tin trang quận (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
    testApp.districtListings.seed({
      slug: 'thao-dien-2',
      sortOrder: 20,
      code: 'AST-1001',
      typeLabel: 'Biệt thự ven sông',
      has3dTour: true,
      isFeatured: true,
    });
    testApp.districtListings.seed({ slug: 'thao-dien-1', sortOrder: 10 });
    testApp.districtListings.seed({
      slug: 'thao-dien-3',
      sortOrder: 30,
      isVisible: false,
    });
    testApp.districtListings.seed({
      slug: 'quan-1-1',
      sortOrder: 10,
      districtSlug: 'quan-1',
    });
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  const get = (path: string) => fetch(`${testApp.baseUrl}/api/v1${path}`);

  it('chỉ tin hiển thị của đúng quận, theo thứ tự trang', async () => {
    const response = await get('/districts/thao-dien/listings');
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      district: string;
      items: { slug: string; order: number }[];
    };
    expect(body.district).toBe('thao-dien');
    expect(body.items.map((item) => [item.slug, item.order])).toEqual([
      ['thao-dien-1', 10],
      ['thao-dien-2', 20],
    ]);
  });

  it('dạng dữ liệu: giá, phòng, ảnh, vị trí bản đồ, loại hình; không có dữ liệu chủ nhà', async () => {
    const body = (await (
      await get('/districts/thao-dien/listings')
    ).json()) as {
      items: Record<string, unknown>[];
    };
    expect(body.items[1]).toEqual({
      slug: 'thao-dien-2',
      code: 'AST-1001',
      title: 'Tin thao-dien-2',
      projectName: 'Masteri Thảo Điền',
      type: 'Biệt thự ven sông',
      address: '159 Xa Lộ Hà Nội, Thảo Điền',
      price: { amount: 6_500_000_000, unit: 'TOTAL' },
      bedrooms: 2,
      bathrooms: 2,
      area: 75,
      imageUrl: 'assets/hero-villa.png',
      map: { lat: 10.8015, lng: 106.7388 },
      has3dTour: true,
      isFeatured: true,
      isVerified: true,
      order: 20,
    });
  });

  it('quận không có trang bị từ chối', async () => {
    expect((await get('/districts/quan-9/listings')).status).toBe(400);
  });
});
