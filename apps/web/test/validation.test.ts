// Test form xác thực phía web (chạy bằng `pnpm test`: node --test, bỏ kiểu TypeScript có sẵn trong Node 22).
// Quy tắc phải khớp backend (auth.schemas.ts) để người dùng thấy lỗi ngay dưới ô, trước khi gửi.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isValidVietnamesePhone,
  safeNextPath,
  validateConfirm,
  validateEmail,
  validateIdentifier,
  validateNewPassword,
  validatePersonName,
} from '../src/features/auth/validation.ts';

describe('validatePersonName (đăng ký)', () => {
  it('nhận họ tên tiếng Việt có dấu, nháy, gạch nối', () => {
    for (const name of ['Nguyễn Thị Bích', "Đặng O'Neil", 'Trần-Lê An']) assert.equal(validatePersonName(name), null);
  });
  it('từ chối số, đường dẫn, thẻ HTML, tên quá ngắn', () => {
    for (const name of ['Gọi 0912345678', 'Nhận quà tại http://x.test', '<b>Admin</b>', 'A', '   ']) {
      assert.notEqual(validatePersonName(name), null, name);
    }
  });
});

describe('email / định danh đăng nhập', () => {
  it('email hợp lệ và không hợp lệ', () => {
    assert.equal(validateEmail(' ten@gmail.com '), null);
    assert.notEqual(validateEmail('ten@gmail'), null);
    assert.notEqual(validateEmail(''), null);
  });
  it('ô đăng nhập nhận email hoặc số di động Việt Nam', () => {
    assert.equal(validateIdentifier('ten@gmail.com'), null);
    assert.equal(validateIdentifier('0912 345 678'), null);
    assert.equal(validateIdentifier('+84 912 345 678'), null);
    assert.notEqual(validateIdentifier('12345'), null);
    assert.equal(isValidVietnamesePhone('0212345678'), false);
  });
});

describe('mật khẩu', () => {
  it('tối thiểu 10 ký tự; xác nhận phải khớp', () => {
    assert.notEqual(validateNewPassword('ngan'), null);
    assert.equal(validateNewPassword('mat khau that dai'), null);
    assert.notEqual(validateConfirm('a b c d e f', 'a b c d e g'), null);
    assert.equal(validateConfirm('giong nhau 123', 'giong nhau 123'), null);
  });
});

describe('safeNextPath (chống open redirect)', () => {
  it('chỉ chấp nhận đường dẫn nội bộ', () => {
    assert.equal(safeNextPath('/tai-khoan/tin-dang'), '/tai-khoan/tin-dang');
    for (const bad of ['//evil.test', '/\\evil.test', 'https://evil.test', null, undefined]) assert.equal(safeNextPath(bad), '/tai-khoan');
  });

  it('chặn ký tự điều khiển mà trình duyệt bỏ qua (TAB, xuống dòng) và dấu \\ ở mọi vị trí', () => {
    for (const bad of ['/\t/evil.test', '/\n/evil.test', '/\r//evil.test', '/\u0000/evil.test', '/a\\..\\..\\x', '/\\/evil.test', 'javascript:alert(1)', '']) {
      assert.equal(safeNextPath(bad), '/tai-khoan', JSON.stringify(bad));
    }
  });

  it('giữ nguyên query và hash của đường dẫn nội bộ; kết quả luôn cùng origin', () => {
    assert.equal(safeNextPath('/tai-khoan/tin-dang?da-gui=1#top'), '/tai-khoan/tin-dang?da-gui=1#top');
    for (const value of ['/%2F%2Fevil.test', '/./..//evil.test', '/a/../..//evil.test']) {
      const result = safeNextPath(value);
      assert.ok(result.startsWith('/') && !result.startsWith('//'), `${value} → ${result}`);
      assert.equal(new URL(result, 'https://asteria.invalid').origin, 'https://asteria.invalid');
    }
  });
});
