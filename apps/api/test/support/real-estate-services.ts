import { UserDirectory } from '../../src/modules/identity/users/user-directory.js';
import { InMemoryAuditTrail, InMemoryNotifier } from './platform-fakes.js';
import type { CreateListingInput } from '../../src/modules/real-estate/listings/member-listings.service.js';
import { MemberListingsService } from '../../src/modules/real-estate/listings/member-listings.service.js';
import { PublicListingsService } from '../../src/modules/real-estate/listings/public-listings.service.js';
import { ListingMediaService } from '../../src/modules/real-estate/media/listing-media.service.js';
import { CHECKLIST_ITEMS } from '../../src/modules/real-estate/moderation/checklist.js';
import { createTestConfig } from '../test-config.js';
import { ModerationService } from '../../src/modules/real-estate/moderation/moderation.service.js';
import {
  FakeClock,
  InMemoryIdentityStore,
  InMemoryUsersRepository,
} from './identity-fakes.js';
import { createRealEstateFakes } from './real-estate-fakes.js';

/** Dựng các service Real Estate trên fake in-memory, kèm dữ liệu danh mục và người dùng mẫu. */
export function createRealEstateServices() {
  const identity = new InMemoryIdentityStore();
  const clock = new FakeClock();
  const fakes = createRealEstateFakes(() => clock.now());
  const config = createTestConfig();

  const member = identity.seedUser({
    email: 'member@example.test',
    passwordHash: 'x',
    displayName: 'Thành viên A',
  });
  const otherMember = identity.seedUser({
    email: 'other@example.test',
    passwordHash: 'x',
    displayName: 'Thành viên B',
  });
  const moderator = identity.seedUser({
    email: 'moderator@example.test',
    passwordHash: 'x',
    displayName: 'Kiểm duyệt viên',
    roles: ['MEMBER', 'EMPLOYEE'],
    permissions: ['real_estate.listings.moderate'],
  });

  const house = fakes.store.seedCategory({
    slug: 'nha-rieng',
    name: 'Nhà riêng',
    allowedTransactionTypes: ['SALE', 'RENT'],
  });
  const land = fakes.store.seedCategory({
    slug: 'dat-nen',
    name: 'Đất nền',
    allowedTransactionTypes: ['SALE'],
  });
  const province = fakes.store.seedLocation({
    slug: 'ho-chi-minh',
    name: 'TP. Hồ Chí Minh',
    level: 'PROVINCE',
  });
  const ward = fakes.store.seedLocation({
    slug: 'phuong-ben-nghe',
    name: 'Phường Bến Nghé',
    level: 'WARD',
    parentId: province.id,
  });
  const otherProvince = fakes.store.seedLocation({
    slug: 'ha-noi',
    name: 'Hà Nội',
    level: 'PROVINCE',
  });
  const otherWard = fakes.store.seedLocation({
    slug: 'phuong-hang-bac',
    name: 'Phường Hàng Bạc',
    level: 'WARD',
    parentId: otherProvince.id,
  });

  const listingMedia = new ListingMediaService(
    fakes.media,
    fakes.mediaStorage,
    fakes.listings,
    clock,
    config,
  );
  const memberListings = new MemberListingsService(
    fakes.listings,
    fakes.categories,
    fakes.locations,
    clock,
    listingMedia,
  );
  const notifier = new InMemoryNotifier();
  const audit = new InMemoryAuditTrail();
  const moderation = new ModerationService(
    fakes.moderation,
    new UserDirectory(new InMemoryUsersRepository(identity)),
    clock,
    listingMedia,
    config,
    notifier,
    audit,
  );
  const publicListings = new PublicListingsService(fakes.publicListings);

  return {
    ...fakes,
    notifier,
    audit,
    identity,
    clock,
    users: { member, otherMember, moderator },
    catalog: { house, land, province, ward, otherProvince, otherWard },
    config,
    listingMedia,
    memberListings,
    moderation,
    publicListings,
  };
}

export type RealEstateServices = ReturnType<typeof createRealEstateServices>;

/** Dữ liệu đủ để gửi duyệt. */
export function completeListingInput(
  services: RealEstateServices,
  overrides: Partial<CreateListingInput> = {},
): CreateListingInput {
  return {
    transactionType: 'SALE',
    categoryId: services.catalog.house.id,
    locationId: services.catalog.ward.id,
    title: 'Nhà phố 3 tầng gần chợ Bến Thành',
    description: 'Nhà mới sơn sửa, hẻm xe hơi.',
    priceAmount: 8_500_000_000,
    publicAddress: 'Đường Lê Lợi',
    area: 62.5,
    bedrooms: 4,
    bathrooms: 3,
    legalStatus: 'PINK_BOOK',
    fullAddress: '12 Đường Lê Lợi, Phường Bến Nghé',
    latitude: 10.7731,
    longitude: 106.7004,
    ownerName: 'Chủ nhà minh họa',
    ownerPhone: '0900000111',
    noteForStaff: 'Ghi chú riêng cho nhân viên',
    ...overrides,
  };
}

export const PASSING_CHECKLIST = CHECKLIST_ITEMS.map((code) => ({
  code,
  passed: true,
}));

/** Gắn `count` ảnh (thêm thẳng vào kho ảnh của tin) vào revision đang soạn. */
export async function attachPhotos(
  services: RealEstateServices,
  listingId: string,
  count = 3,
  memberId = services.users.member.id,
) {
  const mediaIds = services.media.seed(listingId, memberId, count);
  await services.memberListings.update(memberId, listingId, { mediaIds });
  return mediaIds;
}

/** Tạo tin đầy đủ (kèm 3 ảnh) và gửi duyệt; trả id listing và id revision đang chờ duyệt. */
export async function submitCompleteListing(
  services: RealEstateServices,
  overrides: Partial<CreateListingInput> = {},
) {
  const created = await services.memberListings.create(
    services.users.member.id,
    completeListingInput(services, overrides),
  );
  await attachPhotos(services, created.id);
  const submitted = await services.memberListings.submit(
    services.users.member.id,
    created.id,
  );
  const revision = services.store.revisionsOf(created.id).at(-1)!;
  return { listingId: submitted.id, revisionId: revision.id };
}

/** Tạo, gửi duyệt và duyệt một tin; trả slug công khai. */
export async function publishListing(
  services: RealEstateServices,
  overrides: Partial<CreateListingInput> = {},
) {
  const { listingId, revisionId } = await submitCompleteListing(
    services,
    overrides,
  );
  await services.moderation.approve(services.users.moderator.id, revisionId, {
    checklist: PASSING_CHECKLIST,
  });
  const slug = services.store.listings.get(listingId)!.slug!;
  return { listingId, revisionId, slug };
}
