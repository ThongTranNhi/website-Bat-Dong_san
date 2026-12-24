import { Body, Controller, HttpCode, HttpStatus, Logger, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public, PublicFormRateLimit } from '../../identity/index.js';
import { parseCspReports } from './csp-report.js';

/**
 * Nhận báo cáo vi phạm CSP từ trình duyệt (website chạy CSP ở chế độ Report-Only trước khi thực thi) và ghi log
 * cảnh báo để chỉnh chính sách. Không cần đăng nhập, giới hạn tần suất theo IP, luôn trả 204.
 */
@ApiTags('security')
@Controller('security/csp-report')
export class CspReportController {
  private readonly logger = new Logger('CSP');

  @Public()
  @PublicFormRateLimit()
  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Báo cáo vi phạm Content Security Policy do trình duyệt gửi (chỉ ghi log)' })
  receive(@Body() body: unknown): void {
    for (const violation of parseCspReports(body)) this.logger.warn(`CSP violation ${JSON.stringify(violation)}`);
  }
}
