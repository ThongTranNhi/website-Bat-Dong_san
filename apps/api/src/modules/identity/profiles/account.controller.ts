import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Patch, Post, Req } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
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
  type CodeOnlyBody,
  codeOnlyBodySchema,
  type EmailChangeConfirmBody,
  emailChangeConfirmBodySchema,
  type EmailChangeRequestBody,
  emailChangeRequestBodySchema,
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
const EMAIL_OTP_MESSAGE = 'A verification code will be sent to the email address shortly.';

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
  @ApiOperation({
    summary: 'Cập nhật họ tên; gỡ email (cần mật khẩu nếu email đã xác minh). Đổi / thêm email dùng POST /me/email/change/*',
  })
  @ApiOkResponse(PROFILE)
  @ApiBadRequestResponse({ ...ERROR, description: 'PROFILE_EMAIL_REQUIRED | PROFILE_EMAIL_CHANGE_NEEDS_CODE | dữ liệu không hợp lệ' })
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
  @Post('email/otp')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Gửi mã xác minh tới email hiện tại của tài khoản (tài khoản cũ chưa xác minh email)' })
  @ApiAcceptedResponse({ schema: openApiSchema(otpIssuedResponseSchema) })
  @ApiBadRequestResponse({ ...ERROR, description: 'PROFILE_EMAIL_NOT_SET' })
  @ApiConflictResponse({ ...ERROR, description: 'PROFILE_EMAIL_ALREADY_VERIFIED' })
  @ApiTooManyRequestsResponse({ ...ERROR, description: 'OTP_RESEND_TOO_SOON | OTP_RATE_LIMITED' })
  @ApiServiceUnavailableResponse({ ...ERROR, description: 'EMAIL_DELIVERY_UNAVAILABLE | EMAIL_DELIVERY_FAILED | EMAIL_QUOTA_EXCEEDED' })
  async requestEmailVerification(@CurrentAuth() auth: AuthContext, @Req() request: Request) {
    const issued = await this.account.requestEmailVerification(auth.user, clientContextFrom(request));
    return { message: EMAIL_OTP_MESSAGE, ...issued };
  }

  @CredentialsRateLimit()
  @Post('email/change/otp')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Đổi / thêm email: kiểm tra mật khẩu hiện tại rồi gửi mã tới email MỚI (email chưa được gắn)' })
  @ApiAcceptedResponse({ schema: openApiSchema(otpIssuedResponseSchema) })
  @ApiBadRequestResponse({ ...ERROR, description: 'AUTH_CURRENT_PASSWORD_INVALID' })
  @ApiConflictResponse({ ...ERROR, description: 'PROFILE_EMAIL_ALREADY_VERIFIED' })
  @ApiTooManyRequestsResponse({ ...ERROR, description: 'OTP_RESEND_TOO_SOON | OTP_RATE_LIMITED' })
  @ApiServiceUnavailableResponse({ ...ERROR, description: 'EMAIL_DELIVERY_UNAVAILABLE | EMAIL_DELIVERY_FAILED | EMAIL_QUOTA_EXCEEDED' })
  async requestEmailChange(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: emailChangeRequestBodySchema }) body: EmailChangeRequestBody,
    @Req() request: Request,
  ) {
    const issued = await this.account.requestEmailChange(auth.user, body.email, body.currentPassword, clientContextFrom(request));
    return { message: EMAIL_OTP_MESSAGE, ...issued };
  }

  @CredentialsRateLimit()
  @Post('email/change')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đổi / thêm email: nhập mã nhận ở email mới; email mới được gắn và đã xác minh' })
  @ApiOkResponse(PROFILE)
  @ApiBadRequestResponse({ ...ERROR, description: 'OTP_INVALID' })
  @ApiConflictResponse({ ...ERROR, description: 'PROFILE_EMAIL_TAKEN' })
  confirmEmailChange(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: emailChangeConfirmBodySchema }) body: EmailChangeConfirmBody,
    @Req() request: Request,
  ): Promise<CurrentUserView> {
    return this.account.confirmEmailChange(auth.user, body.email, body.code, clientContextFrom(request));
  }

  @CredentialsRateLimit()
  @Post('email/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác minh email của tài khoản bằng mã đã gửi' })
  @ApiOkResponse(PROFILE)
  @ApiBadRequestResponse({ ...ERROR, description: 'OTP_INVALID | PROFILE_EMAIL_NOT_SET' })
  confirmEmailVerification(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: codeOnlyBodySchema }) body: CodeOnlyBody,
    @Req() request: Request,
  ): Promise<CurrentUserView> {
    return this.account.confirmEmailVerification(auth.user, body.code, clientContextFrom(request));
  }

  @CredentialsRateLimit()
  @Post('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đổi mật khẩu; đăng xuất mọi thiết bị khác; báo qua email (nếu email đã xác minh)' })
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

  @Post('verification/demo/email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Business Demo: hoàn thành xác minh email MINH HỌA',
    description: 'Không gửi email / OTP; không đánh dấu email đã xác minh thật. Chỉ có khi DEMO_MODE=true.',
  })
  @ApiOkResponse(PROFILE)
  @ApiBadRequestResponse({ ...ERROR, description: 'PROFILE_EMAIL_NOT_SET' })
  @ApiNotFoundResponse({ ...ERROR, description: 'DEMO_MODE_DISABLED' })
  completeDemoEmail(@CurrentAuth() auth: AuthContext, @Req() request: Request): Promise<CurrentUserView> {
    return this.account.completeDemoVerification(auth.user, 'EMAIL', clientContextFrom(request));
  }

  @Post('verification/demo/identity')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Business Demo: hoàn thành xác minh CCCD MINH HỌA',
    description: 'Không nhận số CCCD, ảnh giấy tờ hay khuôn mặt; không lưu dữ liệu danh tính. Chỉ có khi DEMO_MODE=true.',
  })
  @ApiOkResponse(PROFILE)
  @ApiNotFoundResponse({ ...ERROR, description: 'DEMO_MODE_DISABLED' })
  completeDemoIdentity(@CurrentAuth() auth: AuthContext, @Req() request: Request): Promise<CurrentUserView> {
    return this.account.completeDemoVerification(auth.user, 'IDENTITY', clientContextFrom(request));
  }
}
