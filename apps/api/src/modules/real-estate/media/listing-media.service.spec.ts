import sharp from 'sharp';
import {
  attachPhotos,
  createRealEstateServices,
  publishListing,
} from '../../../../test/support/real-estate-services.js';

async function jpeg(seed: number) {
  return sharp({
    create: { width: 800, height: 600, channels: 3, background: { r: seed, g: 100, b: 50 } },
  })
    .jpeg()
    .toBuffer();
}

const file = (buffer: Buffer) => ({ buffer, size: buffer.length });

async function draft(services: ReturnType<typeof createRealEstateServices>) {
  return services.memberListings.create(services.users.member.id, {
    transactionType: 'SALE',
    categoryId: services.catalog.house.id,
    locationId: services.catalog.ward.id,
  });
}

describe('ListingMediaService', () => {
  it('tải ảnh: lưu bản lớn và ảnh thu nhỏ, trả URL ký; ảnh trùng không lưu lần hai', async () => {
    const services = createRealEstateServices();
    const listing = await draft(services);
    const memberId = services.users.member.id;

    const first = await services.listingMedia.upload(memberId, listing.id, file(await jpeg(1)));
    expect(first.url).toMatch(/^https:\/\/storage\.test\/listings\/.+\.webp\?ttl=3600$/);
    expect(first.thumbUrl).toContain('-thumb.webp');
    expect(services.mediaStorage.files.size).toBe(2);

    const again = await services.listingMedia.upload(memberId, listing.id, file(await jpeg(1)));
    expect(again.id).toBe(first.id);
    expect(services.mediaStorage.files.size).toBe(2);

    const detail = await services.memberListings.get(memberId, listing.id);
    expect(detail.media.map((media) => media.id)).toEqual([first.id]);
  });

  it('chặn tin của người khác, tệp quá lớn, thiếu tệp và vượt giới hạn kho ảnh', async () => {
    const services = createRealEstateServices();
    const listing = await draft(services);
    const memberId = services.users.member.id;
    const image = await jpeg(2);

    await expect(
      services.listingMedia.upload(services.users.otherMember.id, listing.id, file(image)),
    ).rejects.toMatchObject({ code: 'LISTING_NOT_FOUND' });
    await expect(services.listingMedia.upload(memberId, listing.id, undefined)).rejects.toMatchObject({
      code: 'MEDIA_REQUIRED',
    });
    await expect(
      services.listingMedia.upload(memberId, listing.id, { buffer: image, size: 11 * 1024 * 1024 }),
    ).rejects.toMatchObject({ code: 'MEDIA_TOO_LARGE' });

    services.media.seed(listing.id, memberId, services.config.media.maxPerListing);
    await expect(services.listingMedia.upload(memberId, listing.id, file(image))).rejects.toMatchObject({
      code: 'MEDIA_LIMIT_REACHED',
    });
  });

  it('lỗi kho tệp khi lưu ảnh thu nhỏ: dọn tệp đã lưu, không tạo bản ghi', async () => {
    const services = createRealEstateServices();
    const listing = await draft(services);
    const storage = services.mediaStorage;
    const put = storage.put.bind(storage);
    let calls = 0;
    storage.put = async (...args) => {
      calls += 1;
      if (calls === 2) throw new Error('storage down');
      return put(...args);
    };
    await expect(
      services.listingMedia.upload(services.users.member.id, listing.id, file(await jpeg(3))),
    ).rejects.toThrow('storage down');
    expect(storage.files.size).toBe(0);
    expect(await services.media.listForListing(listing.id)).toEqual([]);
  });

  it('xóa ảnh của bản nháp gỡ ảnh khỏi bản nháp; ảnh thuộc bản đã gửi duyệt không xóa được', async () => {
    const services = createRealEstateServices();
    const memberId = services.users.member.id;
    const listing = await draft(services);
    const [first, second] = await attachPhotos(services, listing.id, 3);

    await services.listingMedia.remove(memberId, listing.id, first);
    const detail = await services.memberListings.get(memberId, listing.id);
    expect(detail.workingRevision.content.mediaIds).not.toContain(first);
    await expect(services.listingMedia.remove(memberId, listing.id, first)).rejects.toMatchObject({
      code: 'MEDIA_NOT_FOUND',
    });

    const { listingId, revisionId } = await publishListing(services);
    const published = services.store.revisions.get(revisionId)!.mediaIds[0];
    await expect(services.listingMedia.remove(memberId, listingId, published)).rejects.toMatchObject({
      code: 'MEDIA_IN_USE',
    });
    expect(second).toBeDefined();
  });

  it('chỉ gắn được ảnh thuộc kho ảnh của chính tin đó', async () => {
    const services = createRealEstateServices();
    const memberId = services.users.member.id;
    const listing = await draft(services);
    const other = await draft(services);
    const [foreign] = services.media.seed(other.id, memberId, 1);
    await expect(
      services.memberListings.update(memberId, listing.id, { mediaIds: [foreign] }),
    ).rejects.toMatchObject({ code: 'MEDIA_NOT_IN_LISTING' });
  });

  it('ảnh công khai chỉ khi thuộc bản đang hiển thị của tin chưa hết hạn', async () => {
    const services = createRealEstateServices();
    const memberId = services.users.member.id;
    const listing = await draft(services);
    const [unpublished] = await attachPhotos(services, listing.id, 3);
    await expect(services.listingMedia.publicUrl(unpublished, 'large')).rejects.toMatchObject({
      code: 'MEDIA_NOT_FOUND',
    });

    const { listingId, slug } = await publishListing(services);
    const [cover] = services.store.revisionsOf(listingId).at(-1)!.mediaIds;
    expect(await services.listingMedia.publicUrl(cover, 'thumb')).toContain('-thumb.webp');
    const publicDetail = await services.publicListings.getBySlug(slug);
    expect(publicDetail.photoUrls[0]).toBe(`/api/v1/media/${cover}`);
    expect(publicDetail.photoUrls).toHaveLength(3);

    await services.memberListings.hide(memberId, listingId);
    await expect(services.listingMedia.publicUrl(cover, 'large')).rejects.toMatchObject({
      code: 'MEDIA_NOT_FOUND',
    });
  });
});
