import { RealEstateError } from '../shared/real-estate-error.js';
import type {
  ListingRecord,
  ListingStatus,
  RevisionStatus,
} from '../shared/listing-types.js';
import {
  canArchive,
  canHide,
  canRenew,
  canUnhide,
  effectiveStatus,
  expiryFrom,
  isPubliclyVisible,
  planDecision,
  planEdit,
  planSubmit,
} from './listing-state.js';

const NOW = new Date('2026-12-01T00:00:00Z');

function listing(
  status: ListingStatus,
  overrides: Partial<ListingRecord> = {},
): ListingRecord {
  return {
    id: 'listing-1',
    propertyId: 'property-1',
    memberId: 'member-1',
    transactionType: 'SALE',
    status,
    slug: null,
    currentApprovedRevisionId: null,
    submittedAt: null,
    publishedAt: null,
    rejectedAt: null,
    archivedAt: null,
    expiresAt: null,
    createdAt: new Date('2026-11-01T00:00:00Z'),
    updatedAt: new Date('2026-11-01T00:00:00Z'),
    ...overrides,
  };
}

const published = (overrides: Partial<ListingRecord> = {}) =>
  listing('PUBLISHED', {
    currentApprovedRevisionId: 'rev-approved',
    slug: 'nha-dep',
    publishedAt: new Date(),
    ...overrides,
  });

function expectCode(run: () => unknown, code: string) {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(RealEstateError);
    expect((error as RealEstateError).code).toBe(code);
    return;
  }
  throw new Error(`expected ${code}`);
}

const revision = (status: RevisionStatus, revisionNumber = 1) => ({
  id: `rev-${revisionNumber}`,
  status,
  revisionNumber,
});

describe('listing state machine', () => {
  describe('planEdit', () => {
    it('sửa trực tiếp revision DRAFT', () => {
      expect(planEdit(listing('DRAFT'), revision('DRAFT'))).toEqual({
        kind: 'update-draft',
        revisionId: 'rev-1',
      });
    });

    it.each(['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'] as const)(
      'tạo revision mới khi revision mới nhất là %s',
      (status) => {
        expect(planEdit(published(), revision(status, 3))).toEqual({
          kind: 'new-revision',
          revisionNumber: 4,
        });
      },
    );

    it('không cho sửa khi revision đang chờ duyệt', () => {
      expectCode(
        () => planEdit(listing('PENDING_REVIEW'), revision('SUBMITTED')),
        'REVISION_LOCKED',
      );
      expectCode(
        () => planEdit(published(), revision('SUBMITTED', 2)),
        'REVISION_LOCKED',
      );
    });

    it('không cho sửa tin đã lưu trữ', () => {
      expectCode(
        () =>
          planEdit(
            listing('ARCHIVED', { archivedAt: new Date() }),
            revision('DRAFT'),
          ),
        'LISTING_INVALID_STATE',
      );
    });
  });

  describe('planSubmit', () => {
    it('tin chưa từng duyệt chuyển sang PENDING_REVIEW', () => {
      expect(planSubmit(listing('DRAFT'), revision('DRAFT'))).toEqual({
        listingStatus: 'PENDING_REVIEW',
      });
      expect(
        planSubmit(listing('CHANGES_REQUESTED'), revision('DRAFT', 2)),
      ).toEqual({ listingStatus: 'PENDING_REVIEW' });
      expect(planSubmit(listing('REJECTED'), revision('DRAFT', 2))).toEqual({
        listingStatus: 'PENDING_REVIEW',
      });
    });

    it('tin đang công khai giữ PUBLISHED trong lúc revision mới chờ duyệt', () => {
      expect(planSubmit(published(), revision('DRAFT', 2))).toEqual({
        listingStatus: 'PUBLISHED',
      });
    });

    it('chỉ gửi được revision DRAFT', () => {
      expectCode(
        () => planSubmit(listing('PENDING_REVIEW'), revision('SUBMITTED')),
        'LISTING_INVALID_STATE',
      );
      expectCode(
        () => planSubmit(published(), revision('APPROVED')),
        'LISTING_INVALID_STATE',
      );
      expectCode(
        () =>
          planSubmit(
            listing('ARCHIVED', { archivedAt: new Date() }),
            revision('DRAFT'),
          ),
        'LISTING_INVALID_STATE',
      );
    });
  });

  describe('planDecision', () => {
    it('duyệt: revision APPROVED, listing PUBLISHED, revision duyệt trước bị SUPERSEDED', () => {
      expect(
        planDecision(published(), revision('SUBMITTED', 2), 'APPROVED'),
      ).toEqual({
        revisionStatus: 'APPROVED',
        listingStatus: 'PUBLISHED',
        supersededRevisionId: 'rev-approved',
      });
      expect(
        planDecision(
          listing('PENDING_REVIEW'),
          revision('SUBMITTED'),
          'APPROVED',
        ),
      ).toEqual({
        revisionStatus: 'APPROVED',
        listingStatus: 'PUBLISHED',
        supersededRevisionId: null,
      });
    });

    it('từ chối / yêu cầu sửa tin chưa công khai đổi trạng thái listing', () => {
      expect(
        planDecision(
          listing('PENDING_REVIEW'),
          revision('SUBMITTED'),
          'REJECTED',
        ),
      ).toMatchObject({
        revisionStatus: 'REJECTED',
        listingStatus: 'REJECTED',
      });
      expect(
        planDecision(
          listing('PENDING_REVIEW'),
          revision('SUBMITTED'),
          'CHANGES_REQUESTED',
        ),
      ).toMatchObject({
        revisionStatus: 'CHANGES_REQUESTED',
        listingStatus: 'CHANGES_REQUESTED',
      });
    });

    it('từ chối revision mới của tin đang công khai: bản cũ vẫn công khai', () => {
      expect(
        planDecision(published(), revision('SUBMITTED', 2), 'REJECTED'),
      ).toMatchObject({
        revisionStatus: 'REJECTED',
        listingStatus: 'PUBLISHED',
        supersededRevisionId: null,
      });
    });

    it('chỉ quyết định được revision đang SUBMITTED', () => {
      expectCode(
        () => planDecision(listing('DRAFT'), revision('DRAFT'), 'APPROVED'),
        'LISTING_INVALID_STATE',
      );
      expectCode(
        () => planDecision(published(), revision('APPROVED'), 'REJECTED'),
        'LISTING_INVALID_STATE',
      );
    });
  });

  describe('canArchive và hiển thị công khai', () => {
    it('cho lưu trữ khi không có revision chờ duyệt', () => {
      expect(canArchive(listing('DRAFT'), revision('DRAFT'))).toBe(true);
      expect(canArchive(published(), revision('APPROVED'))).toBe(true);
      expect(canArchive(listing('PENDING_REVIEW'), revision('SUBMITTED'))).toBe(
        false,
      );
      expect(
        canArchive(
          listing('ARCHIVED', { archivedAt: new Date() }),
          revision('DRAFT'),
        ),
      ).toBe(false);
    });

    it('chỉ tin PUBLISHED có revision đã duyệt mới công khai', () => {
      expect(isPubliclyVisible(published(), NOW)).toBe(true);
      expect(isPubliclyVisible(listing('PENDING_REVIEW'), NOW)).toBe(false);
      expect(
        isPubliclyVisible(
          listing('ARCHIVED', {
            archivedAt: new Date(),
            currentApprovedRevisionId: 'r',
          }),
          NOW,
        ),
      ).toBe(false);
      expect(
        isPubliclyVisible(published({ status: 'HIDDEN' }), NOW),
      ).toBe(false);
    });
  });

  describe('ẩn/hiện, hết hạn, gia hạn', () => {
    it('hết hạn sau 30 ngày; tin quá hạn hiện EXPIRED và không công khai', () => {
      const expiresAt = expiryFrom(NOW);
      expect(expiresAt.toISOString()).toBe('2026-12-31T00:00:00.000Z');
      const expired = published({ expiresAt: NOW });
      expect(effectiveStatus(expired, NOW)).toBe('EXPIRED');
      expect(isPubliclyVisible(expired, NOW)).toBe(false);
      expect(effectiveStatus(published({ expiresAt }), NOW)).toBe('PUBLISHED');
      // Tin website có sẵn (expiresAt null) không hết hạn.
      expect(isPubliclyVisible(published(), NOW)).toBe(true);
    });

    it('ẩn chỉ từ PUBLISHED, hiện lại chỉ từ HIDDEN', () => {
      expect(canHide(published())).toBe(true);
      expect(canHide(listing('PENDING_REVIEW'))).toBe(false);
      expect(canUnhide(published({ status: 'HIDDEN' }))).toBe(true);
      expect(canUnhide(published())).toBe(false);
    });

    it('gia hạn khi đã hết hạn hoặc còn ≤ 3 ngày', () => {
      const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
      expect(canRenew(published({ expiresAt: days(-2) }), NOW)).toBe(true);
      expect(canRenew(published({ expiresAt: days(3) }), NOW)).toBe(true);
      expect(canRenew(published({ expiresAt: days(4) }), NOW)).toBe(false);
      expect(canRenew(published(), NOW)).toBe(false);
      expect(canRenew(listing('DRAFT', { expiresAt: days(-1) }), NOW)).toBe(
        false,
      );
    });

    it('tin đang ẩn giữ HIDDEN khi gửi bản mới và khi bản mới được duyệt/từ chối', () => {
      const hidden = published({ status: 'HIDDEN' });
      expect(planSubmit(hidden, revision('DRAFT')).listingStatus).toBe('HIDDEN');
      expect(
        planDecision(hidden, revision('SUBMITTED'), 'APPROVED').listingStatus,
      ).toBe('HIDDEN');
      expect(
        planDecision(hidden, revision('SUBMITTED'), 'REJECTED').listingStatus,
      ).toBe('HIDDEN');
    });
  });
});
