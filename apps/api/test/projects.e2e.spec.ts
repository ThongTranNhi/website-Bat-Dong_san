import { createTestApp, type TestApp } from './support/test-app.js';

describe('Projects (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
    testApp.projects.seed({
      slug: 'p-2',
      title: 'Dự án thứ hai',
      homepageOrder: 20,
      cardImageUrl: 'assets/apt-1.jpg',
      cardBadges: [
        { kind: 'f1', label: 'F1 ĐỘC QUYỀN' },
        { kind: 'promo', label: 'CHIẾT KHẤU CAO' },
      ],
      cardPhotoCount: 18,
      cardSpecs: ['Bàn giao 2026', 'Tiêu chuẩn 6 sao', 'Sơn Kim Land'],
      advisor: {
        name: 'Lê Hoàng Long',
        phone: '0908 928 888',
        title: 'Chuyên gia Quận 1',
        avatarUrl: 'assets/advisor-hoang-long.jpg',
      },
    });
    testApp.projects.seed({
      slug: 'p-1',
      title: 'Dự án thứ nhất',
      homepageOrder: 10,
      cardImageUrl: 'assets/vn-apt-exterior.jpg',
    });
    testApp.projects.seed({ slug: 'the-opusk', title: 'The OpusK' });
    testApp.projects.seed({
      slug: 'p-9',
      title: 'Dự án đã ẩn',
      homepageOrder: 90,
      isActive: false,
    });
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  const get = (path: string) => fetch(`${testApp.baseUrl}/api/v1${path}`);

  it('danh sách công khai: chỉ dự án đang hoạt động, theo thứ tự băng chuyền, dự án không có thẻ xếp sau', async () => {
    const response = await get('/projects');
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      projects: { slug: string; card: unknown }[];
    };
    expect(body.projects.map((project) => project.slug)).toEqual([
      'p-1',
      'p-2',
      'the-opusk',
    ]);
    expect(body.projects[2]!.card).toBeNull();
  });

  it('chi tiết theo mã: đủ nội dung thẻ, chi tiết và chuyên viên', async () => {
    const response = await get('/projects/p-2');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      slug: 'p-2',
      title: 'Dự án thứ hai',
      developerName: 'Asteria Partner',
      price: {
        text: 'Từ 5.2 tỷ',
        fromAmount: 5_200_000_000,
        perSqmText: '~95 tr/m²',
      },
      description: ['Đoạn mô tả.'],
      advisor: {
        name: 'Lê Hoàng Long',
        phone: '0908 928 888',
        avatarUrl: 'assets/advisor-hoang-long.jpg',
      },
      card: {
        imageUrl: 'assets/apt-1.jpg',
        badges: [
          { kind: 'f1', label: 'F1 ĐỘC QUYỀN' },
          { kind: 'promo', label: 'CHIẾT KHẤU CAO' },
        ],
        photoCount: 18,
        specs: ['Bàn giao 2026', 'Tiêu chuẩn 6 sao', 'Sơn Kim Land'],
        order: 20,
      },
    });
  });

  it('dự án đã ẩn hoặc không tồn tại trả 404; mã sai định dạng trả 400', async () => {
    expect((await get('/projects/p-9')).status).toBe(404);
    expect((await get('/projects/khong-ton-tai')).status).toBe(404);
    expect((await get('/projects/P_1')).status).toBe(400);
  });
});
