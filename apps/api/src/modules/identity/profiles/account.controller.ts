import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Patch, Post, Req } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { openApiSchema } from '../../../common/http/openapi.js';
import { CurrentAuth } from '../auth/auth.decorators.js';
import {
  type ChangePasswordBody,
  changePasswordBodySchema,
  currentUserResponseSchema,
  errorResponseSchema,
  otpIssuedResponseSchema,
  type PhoneOnlyBody,
  phoneOnlyBodySchema,
  type PhoneVerifyBody,
  phoneVerifyBodySchema,
  type UpdateProfileBody,
  updateProfileBodySchema,
} from '../auth/auth.schemas.js';
import type { AuthContext } from '../auth/authentication.service.js';
import { clientContextFrom } from '../auth/client-context.js';
import { CredentialsRateLimit } from '../auth/rate-limit.js';
import type { CurrentUserView } from '../users/user.types.js';
import { AccountService } from './account.service.js';

const ERROR = { schema: openApiSchema(errorResponseSchema) };
const PROFILE = { schema: openApiSchema(currentUserResponseSchema) };
const OTP_MESSAGE = 'If the phone number can receive a code, an SMS will be sent shortly.';

/** Hồ sơ và bảo mật của chính người dùng đang đăng nhập (Member Dashboard). */
@ApiTags('me')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ ...ERROR, description: 'AUTH_UNAUTHENTICATED | AUTH_TOKEN_INVALID | AUTH_SESSION_REVOKED' })
@Controller('me')
export class AccountController {
  constructor(@Inject(AccountService) private readonly account: AccountService) {}

  @Get('profile')
  @ApiOperation({ summary: 'Hồ sơ của tôi' })
  @ApiOkResponse(PROFILE)
  profile(@CurrentAuth() auth: AuthContext): Promise<CurrentUserView> {
    return this.account.profile(auth.user.id);
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Cập nhật họ tên và email liên hệ (email mới ở trạng thái chưa xác minh)' })
  @ApiOkResponse(PROFILE)
  @ApiConflictResponse({ ...ERROR, description: 'PROFILE_EMAIL_TAKEN' })
  @ApiBadRequestResponse({ ...ERROR, description: 'PROFILE_EMAIL_REQUIRED | dữ liệu không hợp lệ' })
  updateProfile(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: updateProfileBodySchema }) body: UpdateProfileBody,
    @Req() request: Request,
  ): Promise<CurrentUserView> {
    return this.account.updateProfile(auth.user, body, clientContextFrom(request));
  }

  @CredentialsRateLimit()
  @Post('phone/otp')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Gửi OTP tới số điện thoại mới (đổi số)' })
  @ApiAcceptedResponse({ schema: openApiSchema(otpIssuedResponseSchema) })
  @ApiTooManyRequestsResponse({ ...ERROR, description: 'OTP_RESEND_TOO_SOON | OTP_RATE_LIMITED' })
  async requestPhoneChange(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: phoneOnlyBodySchema }) body: PhoneOnlyBody,
    @Req() request: Request,
  ) {
    const issued = await this.account.requestPhoneChange(auth.user, body.phone, clientContextFrom(request));
    return { message: OTP_MESSAGE, ...issued };
  }

  @CredentialsRateLimit()
  @Post('phone')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác nhận đổi số điện thoại bằng OTP' })
  @ApiOkResponse(PROFILE)
  @ApiBadRequestResponse({ ...ERROR, description: 'OTP_INVALID' })
  confirmPhoneChange(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: phoneVerifyBodySchema }) body: PhoneVerifyBody,
    @Req() request: Request,
  ): Promise<CurrentUserView> {
    return this.account.confirmPhoneChange(auth.user, body.phone, body.code, clientContextFrom(request));
  }

  @CredentialsRateLimit()
  @Post('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đổi mật khẩu; đăng xuất mọi thiết bị khác' })
  @ApiNoContentResponse({ description: 'Đã đổi mật khẩu' })
  @ApiBadRequestResponse({ ...ERROR, description: 'AUTH_CURRENT_PASSWORD_INVALID | dữ liệu không hợp lệ' })
  async changePassword(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: changePasswordBodySchema }) body: ChangePasswordBody,
    @Req() request: Request,
  ): Promise<void> {
    await this.account.changePassword(
      auth.user,
      auth.sessionId,
      body.currentPassword,
      body.password,
      clientContextFrom(request),
    );
  }

  @Post('deletion-request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Gửi yêu cầu xóa tài khoản (quản trị viên xử lý)' })
  @ApiOkResponse(PROFILE)
  requestDeletion(@CurrentAuth() auth: AuthContext, @Req() request: Request): Promise<CurrentUserView> {
    return this.account.requestDeletion(auth.user, clientContextFrom(request));
  }
}
