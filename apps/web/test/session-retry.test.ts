// Làm mới phiên: lỗi tạm thời (429, mất mạng, 5xx) không được làm người dùng bị đăng xuất.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isTransientStatus, retryDelayMs } from '../src/features/auth/session-retry.ts';

describe('isTransientStatus', () => {
  it('429, mất mạng và 5xx là lỗi tạm thời', () => {
    for (const status of [0, 429, 500, 502, 503]) assert.equal(isTransientStatus(status), true);
  });
  it('401 / 403 / 400 là kết quả chắc chắn (đăng xuất thật)', () => {
    for (const status of [400, 401, 403, 404]) assert.equal(isTransientStatus(status), false);
  });
});

describe('retryDelayMs', () => {
  it('theo Retry-After khi có, tối đa 10 giây', () => {
    assert.equal(retryDelayMs(0, 3), 3000);
    assert.equal(retryDelayMs(0, 60), 10_000);
  });
  it('tăng dần khi không có Retry-After', () => {
    assert.deepEqual([0, 1, 2, 5].map((attempt) => retryDelayMs(attempt)), [1000, 2000, 4000, 10_000]);
  });
});
