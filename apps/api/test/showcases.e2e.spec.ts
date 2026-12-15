import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Bộ sưu tập tin (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
    testApp.showcases.seed({
      slug: 'p-22',
      sortOrder: 20,
      transactionType: 'RENT',
      priceAmount: 38_000_000,
      priceUnit: 'PER_MONTH',
      priceText: '38 tr/tháng',
      cardBadges: [
        { kind: 'rent', label: 'CHO THUÊ' },
        { kind: 'furnish', label: 'FULL NỘI THẤT' },
      ],
      cardPhotoCount: 8,
      cardSpecs: ['85 m²', '2 PN', '2 WC'],
      advisor: {
        name: 'Nguyễn Thị Mai',
        phone: '0908 776 889',
        title: 'Chuyên gia Thủ Thiêm',
        avatarUrl: 'assets/advisor-thi-mai.jpg',
      },
    });
    testApp.showcases.seed({ slug: 'p-21', sortOrder: 10 });
    testApp.showcases.seed({ slug: 'p-29', sortOrder: 90, isVisible: false });
    testApp.showcases.seed({
      slug: 'khac-1',
      sortOrder: 5,
      collection: 'bo-suu-tap-khac',
    });
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  const get = (path: string) => fetch(`${testApp.baseUrl}/api/v1${path}`);

  it('chỉ tin hiển thị của đúng bộ sưu tập, theo thứ tự', async () => {
    const response = await get('/collections/doc-quyen-asteria');
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      collection: string;
      items: { slug: string; order: number }[];
    };
    expect(body.collection).toBe('doc-quyen-asteria');
    expect(body.items.map((item) => [item.slug, item.order])).toEqual([
      ['p-21', 10],
      ['p-22', 20],
    ]);
  });

  it('dạng dữ liệu: mô tả tách đoạn, giá, thẻ, chuyên viên; không có dữ liệu chủ nhà', async () => {
    const body = (await (
      await get('/collections/doc-quyen-asteria')
    ).json()) as {
      items: Record<string, unknown>[];
    };
    const rent = body.items[1]!;
    expect(rent).toMatchObject({
      slug: 'p-22',
      transactionType: 'RENT',
      description: ['Đoạn một.', 'Đoạn hai.'],
      price: {
        text: '38 tr/tháng',
        amount: 38_000_000,
        unit: 'PER_MONTH',
        perSqmText: '~219 tr/m²',
      },
      legalText: 'Sổ hồng sở hữu lâu dài',
      card: {
        imageUrl: 'assets/villa-2.jpg',
        badges: [
          { kind: 'rent', label: 'CHO THUÊ' },
          { kind: 'furnish', label: 'FULL NỘI THẤT' },
        ],
        photoCount: 8,
        specs: ['85 m²', '2 PN', '2 WC'],
      },
      advisor: { name: 'Nguyễn Thị Mai', phone: '0908 776 889' },
    });
    const text = JSON.stringify(body);
    for (const key of ['owner', 'fullAddress', 'latitude', 'memberId']) {
      expect(text).not.toContain(key);
    }
  });

  it('bộ sưu tập không có tin trả danh sách rỗng; slug sai định dạng bị từ chối', async () => {
    const empty = await get('/collections/khong-co');
    expect(empty.status).toBe(200);
    expect(await empty.json()).toEqual({ collection: 'khong-co', items: [] });
    expect((await get('/collections/Sai_Dinh_Dang')).status).toBe(400);
  });
});
