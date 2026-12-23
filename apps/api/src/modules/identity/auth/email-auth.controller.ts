import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req, Res } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiCreatedResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { openApiSchema } from '../../../common/http/openapi.js';
import type { OtpIssued } from '../otp/otp.service.js';
import type { IssuedTokens } from '../sessions/session.service.js';
import { Public } from './auth.decorators.js';
import {
  accessTokenResponseSchema,
  type EmailOtpLoginBody,
  emailOtpLoginBodySchema,
  type EmailOtpRequestBody,
  emailOtpRequestBodySchema,
  type EmailRegisterBody,
  emailRegisterBodySchema,
  type EmailResetPasswordBody,
  emailResetPasswordBodySchema,
  type EmailVerifyBody,
  emailVerifyBodySchema,
  errorResponseSchema,
  otpIssuedResponseSchema,
} from './auth.schemas.js';
import { clientContextFrom } from './client-context.js';
import { EmailAuthService } from './email-auth.service.js';
import { CredentialsRateLimit } from './rate-limit.js';
import { RefreshCookie } from './refresh-cookie.js';

interface AccessTokenResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

/** Nội dung giống nhau dù email có tài khoản hay không. */
const OTP_MESSAGE = 'If the email address can receive a code, an email will be sent shortly.';

const ERROR = { schema: openApiSchema(errorResponseSchema) };
const RATE_LIMITED = { ...ERROR, description: 'AUTH_RATE_LIMITED | OTP_RESEND_TOO_SOON | OTP_RATE_LIMITED' };
const EMAIL_UNAVAILABLE = {
  ...ERROR,
  description: 'EMAIL_DELIVERY_UNAVAILABLE (chưa cấu hình) | EMAIL_DELIVERY_FAILED (gửi lỗi) | EMAIL_QUOTA_EXCEEDED (hết hạn mức)',
};
const OTP_ISSUED = { schema: openApiSchema(otpIssuedResponseSchema), description: 'Giống nhau dù email có tài khoản hay không' };
const TOKENS = {
  schema: openApiSchema(accessTokenResponseSchema),
  description: 'Đặt cookie refresh token (HttpOnly, SameSite=Lax, Path=/api/v1/auth); không có Max-Age nếu rememberMe=false',
};

/** Đăng ký, xác minh, đăng nhập và quên mật khẩu bằng email + mã OTP gửi qua email. Mọi route đều công khai. */
@ApiTags('auth')
@Controller('auth/email')
export class EmailAuthController {
  constructor(
    @Inject(EmailAuthService) private readonly emailAuth: EmailAuthService,
    @Inject(RefreshCookie) private readonly refreshCookie: RefreshCookie,
  ) {}

  @Public()
  @CredentialsRateLimit()
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Đăng ký (họ tên, email, số điện thoại, mật khẩu)',
    description:
      'Xác thực thật: gửi mã xác minh tới email (202). Chế độ Business Demo (DEMO_MODE=true): không OTP, tài khoản dùng được ' +
      'ngay và đã đăng nhập (201 + access token, cookie refresh); email / số KHÔNG được đánh dấu đã xác minh.',
  })
  @ApiAcceptedResponse({ schema: openApiSchema(otpIssuedResponseSchema) })
  @ApiCreatedResponse({ ...TOKENS, description: 'DEMO_MODE: đã tạo tài khoản và đăng nhập' })
  @ApiBadRequestResponse({ ...ERROR, description: 'Dữ liệu không hợp lệ' })
  @ApiConflictResponse({ ...ERROR, description: 'AUTH_ACCOUNT_EXISTS, details: field=email | field=phone' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  @ApiServiceUnavailableResponse(EMAIL_UNAVAILABLE)
  async register(
    @Body({ schema: emailRegisterBodySchema }) body: EmailRegisterBody,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.emailAuth.register(
      { fullName: body.fullName, email: body.email, phone: body.phone, password: body.password },
      clientContextFrom(request),
    );
    if (result.kind === 'CODE_SENT') return this.otpResponse(result.issued);
    response.status(HttpStatus.CREATED);
    return this.respondWithTokens(response, result.tokens);
  }

  @Public()
  @CredentialsRateLimit()
  @Post('otp')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Gửi (lại) mã qua email: REGISTER, LOGIN hoặc RESET_PASSWORD' })
  @ApiAcceptedResponse(OTP_ISSUED)
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  @ApiServiceUnavailableResponse(EMAIL_UNAVAILABLE)
  async sendOtp(@Body({ schema: emailOtpRequestBodySchema }) body: EmailOtpRequestBody, @Req() request: Request) {
    return this.otpResponse(await this.emailAuth.sendOtp(body.purpose, body.email, clientContextFrom(request)));
  }

  @Public()
  @CredentialsRateLimit()
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác minh mã đăng ký: xác minh email, kích hoạt tài khoản và đăng nhập' })
  @ApiOkResponse(TOKENS)
  @ApiBadRequestResponse({ ...ERROR, description: 'OTP_INVALID' })
  @ApiUnauthorizedResponse({ ...ERROR, description: 'AUTH_INVALID_CREDENTIALS: mật khẩu khác mật khẩu đang chờ xác minh' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async verify(
    @Body({ schema: emailVerifyBodySchema }) body: EmailVerifyBody,
    @Req() request: Request,
    @Res({ passthrough: true }) response: unknown,
  ): Promise<AccessTokenResponse> {
    const tokens = await this.emailAuth.verifyRegistration(body.email, body.code, body.password, clientContextFrom(request));
    return this.respondWithTokens(response, tokens);
  }

  @Public()
  @CredentialsRateLimit()
  @Post('login-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng nhập bằng email + mã OTP email (purpose LOGIN)' })
  @ApiOkResponse(TOKENS)
  @ApiBadRequestResponse({ ...ERROR, description: 'OTP_INVALID' })
  @ApiForbiddenResponse({ ...ERROR, description: 'AUTH_ACCOUNT_DISABLED' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async loginWithOtp(
    @Body({ schema: emailOtpLoginBodySchema }) body: EmailOtpLoginBody,
    @Req() request: Request,
    @Res({ passthrough: true }) response: unknown,
  ): Promise<AccessTokenResponse> {
    const tokens = await this.emailAuth.loginWithOtp(
      { email: body.email, code: body.code, remember: body.rememberMe },
      clientContextFrom(request),
    );
    return this.respondWithTokens(response, tokens);
  }

  @Public()
  @CredentialsRateLimit()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đặt lại mật khẩu bằng mã email (purpose RESET_PASSWORD); thu hồi mọi phiên' })
  @ApiNoContentResponse({ description: 'Đã đặt mật khẩu mới' })
  @ApiBadRequestResponse({ ...ERROR, description: 'OTP_INVALID' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async resetPassword(
    @Body({ schema: emailResetPasswordBodySchema }) body: EmailResetPasswordBody,
    @Req() request: Request,
  ): Promise<void> {
    await this.emailAuth.resetPassword(body.email, body.code, body.password, clientContextFrom(request));
  }

  private otpResponse(issued: OtpIssued) {
    return { message: OTP_MESSAGE, ...issued };
  }

  private respondWithTokens(response: unknown, tokens: IssuedTokens): AccessTokenResponse {
    this.refreshCookie.set(response, tokens.refreshToken, tokens.persistent);
    return { accessToken: tokens.accessToken, tokenType: 'Bearer', expiresIn: tokens.expiresIn };
  }
}
