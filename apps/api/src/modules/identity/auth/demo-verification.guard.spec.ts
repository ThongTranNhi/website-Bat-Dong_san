import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createTestConfig } from '../../../../test/test-config.js';
import { AuthError } from '../shared/auth-error.js';
import type { UserAccount } from '../users/user.types.js';
import { DemoVerificationGuard, RequireDemoVerification } from './demo-verification.guard.js';

class Handlers {
  @RequireDemoVerification()
  guarded() {}
  open() {}
}

function contextFor(handler: keyof Handlers, user?: Partial<UserAccount>): ExecutionContext {
  return {
    getHandler: () => Handlers.prototype[handler],
    getClass: () => Handlers,
    switchToHttp: () => ({ getRequest: () => ({ auth: user ? { user } : undefined }) }),
  } as unknown as ExecutionContext;
}

function check(demoMode: boolean, handler: keyof Handlers, user?: Partial<UserAccount>) {
  const guard = new DemoVerificationGuard(new Reflector(), createTestConfig({ demoMode }));
  try {
    return guard.canActivate(contextFor(handler, user));
  } catch (error) {
    if (!(error instanceof AuthError)) return error;
    const body = error.getResponse() as { details?: string[] };
    return `${error.code}:${(body.details ?? []).join(',')}`;
  }
}

const at = new Date('2026-12-20T00:00:00Z');

describe('DemoVerificationGuard', () => {
  it('chặn khi thiếu bước, cho qua khi đủ hai bước', () => {
    expect(check(true, 'guarded', { demoEmailVerifiedAt: null, demoIdentityVerifiedAt: null })).toBe(
      'DEMO_VERIFICATION_REQUIRED:missing=email,missing=identity',
    );
    expect(check(true, 'guarded', { demoEmailVerifiedAt: at, demoIdentityVerifiedAt: null })).toBe(
      'DEMO_VERIFICATION_REQUIRED:missing=identity',
    );
    expect(check(true, 'guarded', { demoEmailVerifiedAt: null, demoIdentityVerifiedAt: at })).toBe(
      'DEMO_VERIFICATION_REQUIRED:missing=email',
    );
    expect(check(true, 'guarded', { demoEmailVerifiedAt: at, demoIdentityVerifiedAt: at })).toBe(true);
  });

  it('không áp dụng cho route không đánh dấu, hoặc khi DEMO_MODE tắt', () => {
    expect(check(true, 'open', { demoEmailVerifiedAt: null, demoIdentityVerifiedAt: null })).toBe(true);
    expect(check(false, 'guarded', { demoEmailVerifiedAt: null, demoIdentityVerifiedAt: null })).toBe(true);
  });

  it('route đánh dấu nhưng không có phiên → 401', () => {
    expect(check(true, 'guarded')).toBe('AUTH_UNAUTHENTICATED:');
  });
});
