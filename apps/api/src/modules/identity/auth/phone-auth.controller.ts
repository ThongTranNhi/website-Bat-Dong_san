import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req, Res } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { openApiSchema } from '../../../common/http/openapi.js';
import type { OtpIssued } from '../otp/otp.service.js';
import type { IssuedTokens } from '../sessions/session.service.js';
import { Public } from './auth.decorators.js';
import {
  accessTokenResponseSchema,
  errorResponseSchema,
  otpIssuedResponseSchema,
  type PhoneLoginBody,
  phoneLoginBodySchema,
  type PhoneOtpLoginBody,
  phoneOtpLoginBodySchema,
  type PhoneOtpRequestBody,
  phoneOtpRequestBodySchema,
  type PhoneRegisterBody,
  phoneRegisterBodySchema,
  type PhoneResetPasswordBody,
  phoneResetPasswordBodySchema,
  type PhoneVerifyBody,
  phoneVerifyBodySchema,
} from './auth.schemas.js';
import { clientContextFrom } from './client-context.js';
import { PhoneAuthService } from './phone-auth.service.js';
import { CredentialsRateLimit } from './rate-limit.js';
import { RefreshCookie } from './refresh-cookie.js';

interface AccessTokenResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

/** Nội dung giống nhau dù số có tài khoản hay không. */
const OTP_MESSAGE = 'If the phone number can receive a code, an SMS will be sent shortly.';

const ERROR = { schema: openApiSchema(errorResponseSchema) };
const RATE_LIMITED = { ...ERROR, description: 'AUTH_RATE_LIMITED | OTP_RESEND_TOO_SOON | OTP_RATE_LIMITED' };
const SMS_UNAVAILABLE = { ...ERROR, description: 'OTP_DELIVERY_UNAVAILABLE — chưa cấu hình nhà cung cấp SMS' };
const OTP_ISSUED = { schema: openApiSchema(otpIssuedResponseSchema), description: 'Giống nhau dù số có tài khoản hay không' };
const TOKENS = {
  schema: openApiSchema(accessTokenResponseSchema),
  description: 'Đặt cookie refresh token (HttpOnly, SameSite=Lax, Path=/api/v1/auth); không có Max-Age nếu rememberMe=false',
};

/** Đăng ký, xác minh, đăng nhập và quên mật khẩu bằng số điện thoại + OTP SMS. Mọi route đều công khai. */
@ApiTags('auth')
@Controller('auth/phone')
export class PhoneAuthController {
  constructor(
    @Inject(PhoneAuthService) private readonly phoneAuth: PhoneAuthService,
    @Inject(RefreshCookie) private readonly refreshCookie: RefreshCookie,
  ) {}

  @Public()
  @CredentialsRateLimit()
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Đăng ký bằng số điện thoại; gửi OTP xác minh qua SMS' })
  @ApiAcceptedResponse(OTP_ISSUED)
  @ApiBadRequestResponse({ ...ERROR, description: 'Dữ liệu không hợp lệ' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  @ApiServiceUnavailableResponse(SMS_UNAVAILABLE)
  async register(@Body({ schema: phoneRegisterBodySchema }) body: PhoneRegisterBody, @Req() request: Request) {
    const issued = await this.phoneAuth.register(
      { fullName: body.fullName, phone: body.phone, password: body.password, email: body.email ?? null },
      clientContextFrom(request),
    );
    return this.otpResponse(issued);
  }

  @Public()
  @CredentialsRateLimit()
  @Post('otp')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Gửi (lại) OTP: REGISTER, LOGIN hoặc RESET_PASSWORD' })
  @ApiAcceptedResponse(OTP_ISSUED)
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  @ApiServiceUnavailableResponse(SMS_UNAVAILABLE)
  async sendOtp(@Body({ schema: phoneOtpRequestBodySchema }) body: PhoneOtpRequestBody, @Req() request: Request) {
    return this.otpResponse(await this.phoneAuth.sendOtp(body.purpose, body.phone, clientContextFrom(request)));
  }

  @Public()
  @CredentialsRateLimit()
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác minh OTP đăng ký: kích hoạt tài khoản và đăng nhập' })
  @ApiOkResponse(TOKENS)
  @ApiBadRequestResponse({ ...ERROR, description: 'OTP_INVALID' })
  @ApiUnauthorizedResponse({ ...ERROR, description: 'AUTH_INVALID_CREDENTIALS: mật khẩu khác mật khẩu đang chờ xác minh (số đã được đăng ký lại)' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async verify(
    @Body({ schema: phoneVerifyBodySchema }) body: PhoneVerifyBody,
    @Req() request: Request,
    @Res({ passthrough: true }) response: unknown,
  ): Promise<AccessTokenResponse> {
    const tokens = await this.phoneAuth.verifyRegistration(body.phone, body.code, body.password, clientContextFrom(request));
    return this.respondWithTokens(response, tokens);
  }

  @Public()
  @CredentialsRateLimit()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng nhập bằng số điện thoại + mật khẩu; sai 5 lần khóa 15 phút' })
  @ApiOkResponse(TOKENS)
  @ApiUnauthorizedResponse({ ...ERROR, description: 'AUTH_INVALID_CREDENTIALS' })
  @ApiForbiddenResponse({ ...ERROR, description: 'AUTH_PHONE_NOT_VERIFIED | AUTH_ACCOUNT_DISABLED' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async login(
    @Body({ schema: phoneLoginBodySchema }) body: PhoneLoginBody,
    @Req() request: Request,
    @Res({ passthrough: true }) response: unknown,
  ): Promise<AccessTokenResponse> {
    const tokens = await this.phoneAuth.loginWithPassword(
      { phone: body.phone, password: body.password, remember: body.rememberMe },
      clientContextFrom(request),
    );
    return this.respondWithTokens(response, tokens);
  }

  @Public()
  @CredentialsRateLimit()
  @Post('login-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng nhập bằng số điện thoại + OTP (purpose LOGIN)' })
  @ApiOkResponse(TOKENS)
  @ApiBadRequestResponse({ ...ERROR, description: 'OTP_INVALID' })
  @ApiForbiddenResponse({ ...ERROR, description: 'AUTH_ACCOUNT_DISABLED' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async loginWithOtp(
    @Body({ schema: phoneOtpLoginBodySchema }) body: PhoneOtpLoginBody,
    @Req() request: Request,
    @Res({ passthrough: true }) response: unknown,
  ): Promise<AccessTokenResponse> {
    const tokens = await this.phoneAuth.loginWithOtp(
      { phone: body.phone, code: body.code, remember: body.rememberMe },
      clientContextFrom(request),
    );
    return this.respondWithTokens(response, tokens);
  }

  @Public()
  @CredentialsRateLimit()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đặt lại mật khẩu bằng OTP (purpose RESET_PASSWORD); thu hồi mọi phiên' })
  @ApiNoContentResponse({ description: 'Đã đặt mật khẩu mới' })
  @ApiBadRequestResponse({ ...ERROR, description: 'OTP_INVALID' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async resetPassword(
    @Body({ schema: phoneResetPasswordBodySchema }) body: PhoneResetPasswordBody,
    @Req() request: Request,
  ): Promise<void> {
    await this.phoneAuth.resetPassword(body.phone, body.code, body.password, clientContextFrom(request));
  }

  private otpResponse(issued: OtpIssued) {
    return { message: OTP_MESSAGE, ...issued };
  }

  private respondWithTokens(response: unknown, tokens: IssuedTokens): AccessTokenResponse {
    this.refreshCookie.set(response, tokens.refreshToken, tokens.persistent);
    return { accessToken: tokens.accessToken, tokenType: 'Bearer', expiresIn: tokens.expiresIn };
  }
}
