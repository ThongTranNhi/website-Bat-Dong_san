import { maskEmail, normalizeEmail } from './normalize-email.js';

describe('normalizeEmail', () => {
  it('trim và chuyển chữ thường', () => {
    expect(normalizeEmail('  Member.One@Example.TEST ')).toBe('member.one@example.test');
  });

  it('không thay đổi phần local khác (không bỏ dấu chấm hay +tag)', () => {
    expect(normalizeEmail('A.B+tag@example.test')).toBe('a.b+tag@example.test');
  });
});

describe('maskEmail', () => {
  it('chỉ giữ ký tự đầu và domain', () => {
    expect(maskEmail('member.one@example.test')).toBe('m***@example.test');
    expect(maskEmail('không-phải-email')).toBe('***');
  });
});
