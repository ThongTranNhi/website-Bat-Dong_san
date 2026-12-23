// Thu nhỏ ảnh trước khi tải lên: chỉ khi cần, giữ tỉ lệ, không bao giờ xuống dưới kích thước server chấp nhận.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_UPLOAD_EDGE,
  MIN_UPLOAD_HEIGHT,
  MIN_UPLOAD_WIDTH,
  plannedUploadSize,
  UPLOAD_TARGET_BYTES,
} from '../src/features/listings/prepare-upload.ts';

const MB = 1024 * 1024;

describe('plannedUploadSize', () => {
  it('giữ nguyên ảnh nhỏ và nhẹ', () => {
    assert.equal(plannedUploadSize({ width: 1600, height: 1200 }, 1 * MB), null);
    assert.equal(plannedUploadSize({ width: MAX_UPLOAD_EDGE, height: 1440 }, UPLOAD_TARGET_BYTES), null);
  });

  it('thu ảnh điện thoại 4032 × 3024 về cạnh dài 2560, giữ tỉ lệ', () => {
    assert.deepEqual(plannedUploadSize({ width: 4032, height: 3024 }, 6 * MB), { width: 2560, height: 1920 });
    assert.deepEqual(plannedUploadSize({ width: 3024, height: 4032 }, 6 * MB), { width: 1920, height: 2560 });
  });

  it('ảnh không quá dài nhưng quá nặng: mã hóa lại, không phóng to', () => {
    assert.deepEqual(plannedUploadSize({ width: 2000, height: 1500 }, 8 * MB), { width: 2000, height: 1500 });
  });

  it('ảnh rất dẹt không bị thu xuống dưới 600 × 400', () => {
    const size = plannedUploadSize({ width: 12000, height: 800 }, 5 * MB);
    assert.ok(size);
    assert.ok(size.width >= MIN_UPLOAD_WIDTH && size.height >= MIN_UPLOAD_HEIGHT);
    assert.equal(size.height, MIN_UPLOAD_HEIGHT);
  });

  it('kích thước không hợp lệ thì để server xử lý', () => {
    assert.equal(plannedUploadSize({ width: 0, height: 0 }, 20 * MB), null);
  });
});
