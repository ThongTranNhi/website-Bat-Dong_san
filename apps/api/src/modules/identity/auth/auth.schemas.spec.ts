import { emailRegisterBodySchema } from './auth.schemas.js';

const base = {
  email: 'a@example.test',
  phone: '0912345678',
  password: 'mat khau that dai 2026',
  confirmPassword: 'mat khau that dai 2026',
  acceptTerms: true,
};

describe('emailRegisterBodySchema – họ tên', () => {
  it('nhận họ tên tiếng Việt có dấu, dấu nháy và gạch nối', () => {
    for (const fullName of ['Nguyễn Thị Bích', "Đặng O'Neil", 'Trần-Lê An', 'Nguyen Van A.']) {
      expect(emailRegisterBodySchema.safeParse({ ...base, fullName }).success).toBe(true);
    }
  });

  it('từ chối họ tên chứa số, đường dẫn hoặc ký tự lạ (không dùng làm nội dung lừa đảo)', () => {
    for (const fullName of ['Nhận quà tại http://x.test', 'Gọi 0912345678', '<b>Admin</b>', '  ', '.Tên']) {
      expect(emailRegisterBodySchema.safeParse({ ...base, fullName }).success).toBe(false);
    }
  });
});
