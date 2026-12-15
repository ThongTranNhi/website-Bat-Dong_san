import { formatPhoneForDisplay, maskPhone, normalizePhone } from './normalize-phone.js';

describe('normalizePhone', () => {
  it.each([
    ['0912345678', '+84912345678'],
    ['+84912345678', '+84912345678'],
    ['84912345678', '+84912345678'],
    [' 0912.345.678 ', '+84912345678'],
    ['(091) 234-5678', '+84912345678'],
    ['0358 123 456', '+84358123456'],
  ])('%s → %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(['', '091234567', '09123456789', '0212345678', '+1 415 555 0100', 'abc0912345678', '0012345678'])(
    'từ chối %j',
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );

  it('định dạng hiển thị và che số', () => {
    expect(formatPhoneForDisplay('+84912345678')).toBe('0912 345 678');
    expect(maskPhone('+84912345678')).toBe('+84******678');
  });
});
