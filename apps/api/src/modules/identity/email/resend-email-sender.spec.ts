import { Logger } from '@nestjs/common';
import { AuthError } from '../shared/auth-error.js';
import type { AuthEmail } from '../shared/email-sender.js';
import { escapeHtml, renderAuthEmail } from './email-templates.js';
import { ResendEmailSender } from './resend-email-sender.js';

const API_KEY = 're_testOnlyKey_abcdefghijk';
const OPTIONS = {
  apiKey: API_KEY,
  from: { address: 'otp@mail.example.test', name: 'Asteria Property' },
  brand: { name: 'Asteria Property' },
};
const OTP_EMAIL: AuthEmail = {
  type: 'OTP',
  to: 'member@example.test',
  code: '482915',
  purpose: 'REGISTER',
  expiresInMinutes: 5,
  recipientName: 'Nguyễn Thị B',
};

interface Call {
  url: string;
  init: RequestInit;
}

function fakeFetch(status: number, body: unknown) {
  const calls: Call[] = [];
  const impl = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  };
  return { calls, impl };
}

/** Gom mọi dòng log của Nest trong lúc chạy `run`. */
async function captureLogs(run: () => Promise<unknown>): Promise<string> {
  const lines: string[] = [];
  const spies = (['log', 'warn', 'error'] as const).map((level) =>
    vi.spyOn(Logger.prototype, level).mockImplementation((message: unknown) => {
      lines.push(String(message));
    }),
  );
  try {
    await run().catch(() => undefined);
  } finally {
    spies.forEach((spy) => spy.mockRestore());
  }
  return lines.join('\n');
}

describe('ResendEmailSender', () => {
  it('gọi POST /emails với khóa trong header, người gửi có tên, HTML và bản text; trả id của Resend', async () => {
    const { calls, impl } = fakeFetch(200, { id: 'email-id-123' });
    const result = await new ResendEmailSender(OPTIONS, impl).send(OTP_EMAIL);
    expect(result).toEqual({ status: 'SENT', providerMessageId: 'email-id-123' });

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.resend.com/emails');
    expect(calls[0].init.method).toBe('POST');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Bearer ${API_KEY}`);
    const body = JSON.parse(calls[0].init.body as string);
    expect(body).toMatchObject({
      from: 'Asteria Property <otp@mail.example.test>',
      to: ['member@example.test'],
      subject: 'Mã xác minh đăng ký tài khoản – Asteria Property',
      tags: [{ name: 'category', value: 'otp_register' }],
    });
    expect(body.html).toContain('482915');
    expect(body.text).toContain('MÃ XÁC MINH: 482915');
    // Mã không nằm trong tiêu đề (tránh lộ trên màn hình khóa / thông báo).
    expect(body.subject).not.toContain('482915');
  });

  it('Resend từ chối: EMAIL_DELIVERY_FAILED; log không chứa khóa, mã OTP hay địa chỉ người nhận', async () => {
    const { impl } = fakeFetch(403, { name: 'validation_error', message: 'You can only send to member@example.test' });
    const sender = new ResendEmailSender(OPTIONS, impl);
    const error = await sender.send(OTP_EMAIL).catch((caught: unknown) => caught);
    expect((error as AuthError).code).toBe('EMAIL_DELIVERY_FAILED');

    const logs = await captureLogs(() => sender.send(OTP_EMAIL));
    expect(logs).toContain('HTTP 403 validation_error');
    expect(logs).not.toContain(API_KEY);
    expect(logs).not.toContain('482915');
    expect(logs).not.toContain('member@example.test');
  });

  it('Resend báo hết hạn mức: EMAIL_QUOTA_EXCEEDED (không tự nâng gói)', async () => {
    const { impl } = fakeFetch(429, { name: 'daily_quota_exceeded', message: 'quota' });
    const error = await new ResendEmailSender(OPTIONS, impl).send(OTP_EMAIL).catch((caught: unknown) => caught);
    expect((error as AuthError).code).toBe('EMAIL_QUOTA_EXCEEDED');
  });

  it('giới hạn tần suất (429 thường) hoặc mất mạng: EMAIL_DELIVERY_FAILED', async () => {
    const { impl } = fakeFetch(429, { name: 'rate_limit_exceeded' });
    expect(((await new ResendEmailSender(OPTIONS, impl).send(OTP_EMAIL).catch((e: unknown) => e)) as AuthError).code).toBe(
      'EMAIL_DELIVERY_FAILED',
    );
    const offline = async () => {
      throw new TypeError('fetch failed');
    };
    expect(((await new ResendEmailSender(OPTIONS, offline).send(OTP_EMAIL).catch((e: unknown) => e)) as AuthError).code).toBe(
      'EMAIL_DELIVERY_FAILED',
    );
  });

  it('liên kết xác minh của luồng cũ không được gửi (không có trang nhận liên kết)', async () => {
    const { calls, impl } = fakeFetch(200, { id: 'x' });
    const result = await new ResendEmailSender(OPTIONS, impl).send({ type: 'PASSWORD_RESET', to: 'a@example.test', token: 'secret-token' });
    expect(result).toEqual({ status: 'SKIPPED' });
    expect(calls).toHaveLength(0);
  });

  it('email "đã có tài khoản" của luồng đăng ký cũ không còn gửi thật (chống spam / đốt hạn mức)', async () => {
    const { calls, impl } = fakeFetch(200, { id: 'x' });
    expect(await new ResendEmailSender(OPTIONS, impl).send({ type: 'ACCOUNT_ALREADY_EXISTS', to: 'a@example.test' })).toEqual({
      status: 'SKIPPED',
    });
    expect(calls).toHaveLength(0);
  });

  it('kiểm tra domain gửi: verified / chưa xác minh / không có / khóa chỉ có quyền gửi', async () => {
    const domains = (status: string) => fakeFetch(200, { data: [{ name: 'mail.example.test', status }] }).impl;
    expect(await new ResendEmailSender(OPTIONS, domains('verified')).checkSenderDomain()).toBe('VERIFIED');
    expect(await new ResendEmailSender(OPTIONS, domains('pending')).checkSenderDomain()).toBe('NOT_VERIFIED');
    expect(await new ResendEmailSender(OPTIONS, fakeFetch(200, { data: [] }).impl).checkSenderDomain()).toBe('NOT_FOUND');
    expect(await new ResendEmailSender(OPTIONS, fakeFetch(401, { name: 'restricted_api_key' }).impl).checkSenderDomain()).toBe('UNKNOWN');
  });
});

describe('renderAuthEmail', () => {
  const brand = { name: 'Asteria Property', supportAddress: 'hotro@example.test' };

  it('đủ 5 mẫu: OTP đăng ký, OTP đăng nhập, OTP đặt lại mật khẩu, đã đổi mật khẩu, đăng ký thành công', () => {
    const emails: AuthEmail[] = [
      OTP_EMAIL,
      { ...OTP_EMAIL, purpose: 'LOGIN' },
      { ...OTP_EMAIL, purpose: 'RESET_PASSWORD' },
      { type: 'PASSWORD_CHANGED', to: 'a@example.test', recipientName: 'B', changedAt: new Date('2026-12-17T03:00:00Z') },
      { type: 'WELCOME', to: 'a@example.test', recipientName: 'B' },
    ];
    const subjects = emails.map((email) => {
      const rendered = renderAuthEmail(email, brand)!;
      // Thương hiệu, hỗ trợ, bản quyền có trong cả HTML lẫn text.
      for (const part of [rendered.html, rendered.text]) {
        expect(part).toContain('028 7302 3456');
        expect(part).toContain('hotro@example.test');
        expect(part).toContain('Trần Hoàng Thông');
      }
      expect(rendered.html).toContain('ASTERIA PROPERTY');
      expect(rendered.html).toMatch(/^<!DOCTYPE html>/);
      expect(rendered.html).not.toMatch(/<(script|style|img|link)\b/i);
      return rendered.subject;
    });
    expect(new Set(subjects).size).toBe(5);

    const otp = renderAuthEmail(OTP_EMAIL, brand)!;
    expect(otp.text).toContain('5 phút');
    expect(otp.text).toContain('Không chia sẻ mã');
    const changed = renderAuthEmail(emails[3], brand)!;
    expect(changed.text).toContain('10:00 ngày 17/12/2026'); // 03:00 UTC = 10:00 giờ Việt Nam
  });

  it('thoát HTML cho tên người dùng (không chèn được thẻ)', () => {
    const rendered = renderAuthEmail({ ...OTP_EMAIL, recipientName: '<img src=x onerror=alert(1)>' }, brand)!;
    expect(rendered.html).not.toContain('<img');
    expect(rendered.html).toContain(escapeHtml('<img src=x onerror=alert(1)>'));
  });

  it('email báo đổi email tài khoản: giờ Việt Nam, hướng dẫn liên hệ hỗ trợ', () => {
    const rendered = renderAuthEmail(
      { type: 'EMAIL_CHANGED', to: 'a@example.test', recipientName: 'B', changedAt: new Date('2026-12-17T03:00:00Z') },
      brand,
    )!;
    expect(rendered.subject).toContain('Email tài khoản đã được thay đổi');
    expect(rendered.text).toContain('10:00 ngày 17/12/2026');
    expect(rendered.text).toContain('liên hệ ngay bộ phận hỗ trợ');
  });

  it('không có địa chỉ hỗ trợ: ghi rõ email tự động', () => {
    const rendered = renderAuthEmail(OTP_EMAIL, { name: 'Asteria Property' })!;
    expect(rendered.text).toContain('vui lòng không trả lời');
  });
});
