import {
  createRealEstateServices,
  PASSING_CHECKLIST,
  publishListing,
  submitCompleteListing,
} from '../../../../test/support/real-estate-services.js';
import { RealEstateError } from '../shared/real-estate-error.js';
import { type MapPin, mapPinOffsetKey, publicMapPin } from './map-pin.js';
import type { PublicListingFilter } from './public-listings.query.js';

const FILTER: PublicListingFilter = { sort: 'newest', page: 1, pageSize: 20 };
const PRIVATE_VALUES = [
  '12 Đường Lê Lợi',
  '0900000111',
  'Chủ nhà minh họa',
  'Ghi chú riêng cho nhân viên',
];
/** Tọa độ thật trong completeListingInput (chế độ mặc định APPROXIMATE). */
const EXACT = { lat: 10.7731, lng: 106.7004 };

const distanceMeters = (a: MapPin, b: MapPin) =>
  Math.hypot(
    (b.lat - a.lat) * 111_320,
    (b.lng - a.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180),
  );

/**
 * Ghim công khai được phép trùng MỘT thành phần với tọa độ thật (độ lệch theo trục đó < ~5 m nên làm tròn
 * 4 chữ số ra đúng giá trị cũ), vì vậy không so chuỗi '10.7731' / '106.7004' trên trường `map`. Thay vào đó:
 * ghim phải là ghim tính bằng khóa server, khác cặp tọa độ thật và cách vị trí thật 150–350 m (± làm tròn).
 * Ngoài trường `map`, tọa độ thật không được xuất hiện ở bất kỳ đâu.
 */
function expectApproximatePin(pin: MapPin | null, expected: MapPin) {
  expect(pin).toEqual(expected);
  expect(pin).not.toEqual(EXACT);
  const distance = distanceMeters(EXACT, pin!);
  expect(distance).toBeGreaterThan(140);
  expect(distance).toBeLessThan(360);
}

const withoutMapPins = (value: unknown) =>
  JSON.stringify(value, (key, nested: unknown) => (key === 'map' ? undefined : nested));

describe('PublicListingsService', () => {
  it('tin chưa duyệt không xuất hiện công khai', async () => {
    const services = createRealEstateServices();
    await services.memberListings.create(services.users.member.id, {
      transactionType: 'SALE',
      categoryId: services.catalog.house.id,
      locationId: services.catalog.ward.id,
    });
    await submitCompleteListing(services);

    expect((await services.publicListings.list(FILTER)).totalItems).toBe(0);
  });

  it('chỉ trả dữ liệu công khai, không có thông tin riêng của chủ nhà hay id nội bộ', async () => {
    const services = createRealEstateServices();
    const { listingId, slug } = await publishListing(services);

    const detail = await services.publicListings.getBySlug(slug);
    const list = await services.publicListings.list(FILTER);
    const serialized = JSON.stringify([detail, list]);

    for (const value of PRIVATE_VALUES) expect(serialized).not.toContain(value);

    // Tọa độ thật chỉ được phản ánh qua ghim gần đúng; mọi chỗ khác không chứa vĩ độ / kinh độ thật.
    const nonMap = withoutMapPins([detail, list]);
    expect(nonMap).not.toContain(String(EXACT.lat));
    expect(nonMap).not.toContain(String(EXACT.lng));
    const expectedPin = publicMapPin(
      mapPinOffsetKey(services.config.auth.jwt.secret),
      listingId,
      EXACT.lat,
      EXACT.lng,
      'APPROXIMATE',
    )!;
    expectApproximatePin(detail.map, expectedPin);
    expect(list.items).toHaveLength(1);
    expectApproximatePin(list.items[0].map, expectedPin);
    for (const key of [
      'memberId',
      'propertyId',
      'ownerName',
      'ownerPhone',
      'fullAddress',
      'latitude',
      'internalNote',
      'moderator',
    ]) {
      expect(serialized).not.toContain(`"${key}"`);
    }
    expect(detail).toMatchObject({
      slug,
      title: 'Nhà phố 3 tầng gần chợ Bến Thành',
      publicAddress: 'Đường Lê Lợi',
      category: { slug: 'nha-rieng', name: 'Nhà riêng' },
      locations: [
        { level: 'PROVINCE', slug: 'ho-chi-minh', name: 'TP. Hồ Chí Minh' },
        { level: 'WARD', slug: 'phuong-ben-nghe', name: 'Phường Bến Nghé' },
      ],
      price: { amount: 8_500_000_000, unit: 'TOTAL', isNegotiable: false },
    });
  });

  it('bản đã duyệt cũ vẫn công khai trong lúc bản mới chờ duyệt hoặc bị từ chối', async () => {
    const services = createRealEstateServices();
    const { listingId, slug } = await publishListing(services);
    await services.memberListings.update(services.users.member.id, listingId, {
      title: 'Tiêu đề mới chưa duyệt',
    });
    await services.memberListings.submit(services.users.member.id, listingId);

    expect((await services.publicListings.getBySlug(slug)).title).toBe(
      'Nhà phố 3 tầng gần chợ Bến Thành',
    );

    const pendingRevision = services.store.revisionsOf(listingId)[1].id;
    await services.moderation.reject(
      services.users.moderator.id,
      pendingRevision,
      {
        checklist: PASSING_CHECKLIST,
        reasonCode: 'OTHER',
        memberFeedback: 'Không phù hợp',
      },
    );
    expect((await services.publicListings.getBySlug(slug)).title).toBe(
      'Nhà phố 3 tầng gần chợ Bến Thành',
    );
  });

  it('tin đã lưu trữ hoặc slug không tồn tại trả LISTING_NOT_FOUND', async () => {
    const services = createRealEstateServices();
    const { listingId, slug } = await publishListing(services);
    await services.memberListings.archive(services.users.member.id, listingId);

    for (const target of [slug, 'khong-ton-tai']) {
      const error = await services.publicListings
        .getBySlug(target)
        .catch((caught: unknown) => caught);
      expect((error as RealEstateError).code).toBe('LISTING_NOT_FOUND');
    }
  });

  it('lọc theo category, location (gồm cấp con), giá, diện tích; sắp xếp và phân trang', async () => {
    const services = createRealEstateServices();
    await publishListing(services, {
      title: 'Nhà A',
      priceAmount: 3_000_000_000,
      area: 40,
    });
    services.clock.advanceMinutes(1);
    await publishListing(services, {
      title: 'Nhà B',
      priceAmount: 9_000_000_000,
      area: 120,
    });
    services.clock.advanceMinutes(1);
    await publishListing(services, {
      title: 'Đất C',
      categoryId: services.catalog.land.id,
      locationId: services.catalog.otherWard.id,
      priceAmount: 2_000_000_000,
      area: 100,
    });

    const titles = async (filter: Partial<PublicListingFilter>) =>
      (await services.publicListings.list({ ...FILTER, ...filter })).items.map(
        (item) => item.title,
      );

    expect(
      await titles({ categorySlug: 'nha-rieng', sort: 'price_asc' }),
    ).toEqual(['Nhà A', 'Nhà B']);
    expect(await titles({ locationId: services.catalog.province.id })).toEqual([
      'Nhà B',
      'Nhà A',
    ]);
    expect(
      await titles({ minPrice: 2_500_000_000, maxPrice: 5_000_000_000 }),
    ).toEqual(['Nhà A']);
    expect(await titles({ minArea: 100, sort: 'area_desc' })).toEqual([
      'Nhà B',
      'Đất C',
    ]);

    const page = await services.publicListings.list({
      ...FILTER,
      page: 2,
      pageSize: 2,
    });
    expect(page).toMatchObject({
      page: 2,
      pageSize: 2,
      totalItems: 3,
      totalPages: 2,
    });
    expect(page.items).toHaveLength(1);
  });

  it('lọc theo nhóm danh mục của website (bán, cho thuê, dự án)', async () => {
    const services = createRealEstateServices();
    services.catalog.land.group = 'PROJECT';
    await publishListing(services, { title: 'Nhà bán' });
    await publishListing(services, {
      title: 'Đất dự án',
      categoryId: services.catalog.land.id,
    });

    const titles = async (
      categoryGroup: PublicListingFilter['categoryGroup'],
    ) =>
      (
        await services.publicListings.list({ ...FILTER, categoryGroup })
      ).items.map((item) => [item.title, item.category.group]);

    expect(await titles('SALE')).toEqual([['Nhà bán', 'ban']]);
    expect(await titles('PROJECT')).toEqual([['Đất dự án', 'du-an']]);
    expect(await titles('RENT')).toEqual([]);
  });
});
