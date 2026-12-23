import type { ListingContent } from '../shared/listing-types.js';
import {
  CONTENT_PATCH_KEYS,
  applyContentPatch,
  emptyContent,
  findMissingFields,
  priceUnitFor,
} from './listing-content.js';

function completeContent(): ListingContent {
  return {
    ...emptyContent({
      categoryId: 'cat-1',
      locationId: 'loc-1',
      transactionType: 'SALE',
    }),
    title: 'Nhà phố 3 tầng gần chợ',
    description: 'Mô tả đầy đủ',
    priceAmount: 5_000_000_000,
    publicAddress: 'Đường Trần Quốc Thảo',
    area: 62.5,
    legalStatus: 'PINK_BOOK',
    fullAddress: '12 Đường Trần Quốc Thảo',
    ownerName: 'Chủ nhà',
    ownerPhone: '0900000000',
    latitude: 10.78,
    longitude: 106.69,
    mediaIds: ['m1', 'm2', 'm3'],
  };
}

describe('listing content', () => {
  it('đơn vị giá suy ra từ loại giao dịch', () => {
    expect(priceUnitFor('SALE')).toBe('TOTAL');
    expect(priceUnitFor('RENT')).toBe('PER_MONTH');
    expect(
      emptyContent({
        categoryId: 'c',
        locationId: 'l',
        transactionType: 'RENT',
      }).priceUnit,
    ).toBe('PER_MONTH');
  });

  it('nội dung đủ dữ liệu không thiếu trường nào', () => {
    expect(findMissingFields(completeContent())).toEqual([]);
  });

  it('liệt kê các trường bắt buộc còn thiếu', () => {
    expect(
      findMissingFields(
        emptyContent({
          categoryId: 'c',
          locationId: 'l',
          transactionType: 'SALE',
        }),
      ),
    ).toEqual([
      'title',
      'description',
      'priceAmount',
      'area',
      'legalStatus',
      'publicAddress',
      'location',
      'photos',
      'fullAddress',
      'ownerName',
      'ownerPhone',
    ]);
  });

  it('giá thỏa thuận không cần priceAmount', () => {
    expect(
      findMissingFields({
        ...completeContent(),
        priceAmount: null,
        isNegotiable: true,
      }),
    ).toEqual([]);
  });

  it('chuỗi chỉ có khoảng trắng bị coi là thiếu', () => {
    expect(findMissingFields({ ...completeContent(), title: '   ' })).toEqual([
      'title',
    ]);
  });

  it('cần vị trí trên bản đồ và tối thiểu 3 ảnh', () => {
    expect(
      findMissingFields({
        ...completeContent(),
        longitude: null,
        mediaIds: ['m1', 'm2'],
      }),
    ).toEqual(['location', 'photos']);
    expect(
      emptyContent({ categoryId: 'c', locationId: 'l', transactionType: 'SALE' })
        .locationVisibility,
    ).toBe('APPROXIMATE');
  });

  it('áp dụng bản vá: chỉ đổi trường có trong patch, null để xóa giá trị', () => {
    const next = applyContentPatch(completeContent(), {
      title: 'Tiêu đề mới',
      bedrooms: 3,
      frontage: null,
    });
    expect(next).toMatchObject({
      title: 'Tiêu đề mới',
      bedrooms: 3,
      frontage: null,
      description: 'Mô tả đầy đủ',
    });
  });
});

describe('applyContentPatch — chống ghi thuộc tính tùy ý (bảo mật)', () => {
  const base = () => emptyContent({ categoryId: 'c', locationId: 'l', transactionType: 'SALE' });

  it('khóa lạ, __proto__, constructor không được ghi và không làm bẩn prototype', () => {
    const patch = JSON.parse('{"title":"Căn hộ","__proto__":{"polluted":true},"constructor":{"prototype":{"x":1}},"isAdmin":true}');
    const next = applyContentPatch(base(), patch);
    expect(next.title).toBe('Căn hộ');
    expect(Object.hasOwn(next, 'isAdmin')).toBe(false);
    expect(Object.hasOwn(next, '__proto__')).toBe(false);
    expect(Object.getPrototypeOf(next)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(next).sort()).toEqual(Object.keys(base()).sort());
  });

  it('priceUnit suy ra từ loại giao dịch, không sửa được qua bản vá', () => {
    const next = applyContentPatch(base(), { priceUnit: 'PER_MONTH' } as never);
    expect(next.priceUnit).toBe('TOTAL');
  });

  it('danh sách trường sửa được = mọi trường nội dung trừ priceUnit', () => {
    expect([...CONTENT_PATCH_KEYS].sort()).toEqual(Object.keys(base()).filter((key) => key !== 'priceUnit').sort());
  });
});
