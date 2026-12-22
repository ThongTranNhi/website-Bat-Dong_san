import { Body, Controller, Cookies, Get, HttpCode, HttpStatus, Inject, Post, Req, Res } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { openApiSchema } from '../../../common/http/openapi.js';
import type { IssuedTokens } from '../sessions/session.service.js';
import { SessionService } from '../sessions/session.service.js';
import { AuthError } from '../shared/auth-error.js';
import { toCurrentUserView } from '../users/current-user-view.js';
import type { CurrentUserView } from '../users/user.types.js';
import { EmailVerificationService } from '../verification/email-verification.service.js';
import { PasswordResetService } from '../verification/password-reset.service.js';
import { CurrentAuth, Public } from './auth.decorators.js';
import {
  acceptedResponseSchema,
  accessTokenResponseSchema,
  authOptionsResponseSchema,
  currentUserResponseSchema,
  type EmailBody,
  emailBodySchema,
  errorResponseSchema,
  type LoginBody,
  loginBodySchema,
  type RegisterBody,
  registerBodySchema,
  type ResetPasswordBody,
  resetPasswordBodySchema,
  type TokenBody,
  tokenBodySchema,
} from './auth.schemas.js';
import { APP_CONFIG } from '../../../config/app-config.token.js';
import type { AppConfig } from '../../../config/env.js';
import { emailDeliveryEnabled } from '../email/email-provider.js';

/** Cách xác thực đang bật (GET /auth/options). */
interface AuthOptions {
  demoMode: boolean;
  emailCodeSignIn: boolean;
}
import type { AuthContext } from './authentication.service.js';
import { clientContextFrom } from './client-context.js';
import { LoginService } from './login.service.js';
import { CredentialsRateLimit, RefreshRateLimit } from './rate-limit.js';
import { RefreshCookie } from './refresh-cookie.js';
import { RegistrationService } from './registration.service.js';

interface AccessTokenResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

/** Nội dung giống nhau cho mọi trường hợp, để không tiết lộ email có tồn tại hay không. */
const ACCEPTED = { message: 'If the request is valid, an email will be sent shortly.' };

const ERROR = { schema: openApiSchema(errorResponseSchema) };
const RATE_LIMITED = { ...ERROR, description: 'AUTH_RATE_LIMITED — vượt giới hạn tần suất' };

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(RegistrationService) private readonly registration: RegistrationService,
    @Inject(LoginService) private readonly loginService: LoginService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(EmailVerificationService) private readonly emailVerification: EmailVerificationService,
    @Inject(PasswordResetService) private readonly passwordReset: PasswordResetService,
    @Inject(RefreshCookie) private readonly refreshCookie: RefreshCookie,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Public()
  @CredentialsRateLimit()
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Đăng ký thành viên (luôn là MEMBER, chờ xác minh email)' })
  @ApiAcceptedResponse({ schema: openApiSchema(acceptedResponseSchema), description: 'Giống nhau dù email đã tồn tại' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async register(@Body({ schema: registerBodySchema }) body: RegisterBody): Promise<typeof ACCEPTED> {
    await this.registration.register(body);
    return ACCEPTED;
  }

  @Public()
  @CredentialsRateLimit()
  @Post('verify-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xác minh email bằng token một lần' })
  @ApiNoContentResponse({ description: 'Đã xác minh; người dùng có thể đăng nhập' })
  @ApiUnauthorizedResponse({ ...ERROR, description: 'AUTH_TOKEN_INVALID | AUTH_TOKEN_EXPIRED' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async verifyEmail(@Body({ schema: tokenBodySchema }) body: TokenBody): Promise<void> {
    await this.emailVerification.verify(body.token);
  }

  @Public()
  @CredentialsRateLimit()
  @Post('resend-verification')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Gửi lại email xác minh (vô hiệu token cũ)' })
  @ApiAcceptedResponse({ schema: openApiSchema(acceptedResponseSchema), description: 'Giống nhau dù email có tồn tại' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async resendVerification(@Body({ schema: emailBodySchema }) body: EmailBody): Promise<typeof ACCEPTED> {
    await this.emailVerification.resend(body.email);
    return ACCEPTED;
  }

  @Public()
  @CredentialsRateLimit()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đăng nhập bằng email hoặc số điện thoại + mật khẩu; sai 5 lần khóa 15 phút',
    description: 'Access token trong JSON, refresh token trong HttpOnly cookie. Body cũ { email, password } vẫn được nhận.',
  })
  @ApiOkResponse({
    schema: openApiSchema(accessTokenResponseSchema),
    description: 'Đặt cookie refresh token (HttpOnly, SameSite=Lax, Path=/api/v1/auth)',
  })
  @ApiUnauthorizedResponse({ ...ERROR, description: 'AUTH_INVALID_CREDENTIALS' })
  @ApiForbiddenResponse({ ...ERROR, description: 'AUTH_EMAIL_NOT_VERIFIED | AUTH_PHONE_NOT_VERIFIED | AUTH_ACCOUNT_DISABLED' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async login(
    @Body({ schema: loginBodySchema }) body: LoginBody,
    @Req() request: Request,
    @Res({ passthrough: true }) response: unknown,
  ): Promise<AccessTokenResponse> {
    const tokens = await this.loginService.login(
      { identifier: body.identifier ?? body.email ?? '', password: body.password, remember: body.rememberMe },
      clientContextFrom(request),
    );
    return this.respondWithTokens(response, tokens);
  }

  @Public()
  @RefreshRateLimit()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('refresh-cookie')
  @ApiOperation({ summary: 'Đổi refresh token (cookie) lấy access token mới; cookie được thay bằng token mới' })
  @ApiOkResponse({ schema: openApiSchema(accessTokenResponseSchema) })
  @ApiUnauthorizedResponse({
    ...ERROR,
    description: 'AUTH_TOKEN_INVALID | AUTH_TOKEN_EXPIRED | AUTH_SESSION_REVOKED (gồm phát hiện token bị dùng lại)',
  })
  @ApiForbiddenResponse({ ...ERROR, description: 'AUTH_ACCOUNT_DISABLED' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async refresh(
    @Cookies() cookies: Record<string, string> | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: unknown,
  ): Promise<AccessTokenResponse> {
    const refreshToken = this.refreshCookie.read(cookies);
    if (!refreshToken) throw new AuthError('AUTH_TOKEN_INVALID');
    try {
      const tokens = await this.sessions.refresh(refreshToken, clientContextFrom(request));
      return this.respondWithTokens(response, tokens);
    } catch (error) {
      // Cookie không còn dùng được: xóa để trình duyệt không gửi lại.
      this.refreshCookie.clear(response);
      throw error;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('refresh-cookie')
  @ApiOperation({ summary: 'Đăng xuất phiên hiện tại; an toàn khi cookie đã hết hạn hoặc không có' })
  @ApiNoContentResponse({ description: 'Đã thu hồi session (nếu có) và xóa cookie' })
  async logout(
    @Cookies() cookies: Record<string, string> | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: unknown,
  ): Promise<void> {
    await this.sessions.logout(this.refreshCookie.read(cookies), clientContextFrom(request));
    this.refreshCookie.clear(response);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đăng xuất khỏi mọi thiết bị' })
  @ApiNoContentResponse({ description: 'Đã thu hồi mọi session và xóa cookie' })
  @ApiUnauthorizedResponse({ ...ERROR, description: 'AUTH_UNAUTHENTICATED | AUTH_TOKEN_INVALID | AUTH_SESSION_REVOKED' })
  async logoutAll(
    @CurrentAuth() auth: AuthContext,
    @Req() request: Request,
    @Res({ passthrough: true }) response: unknown,
  ): Promise<void> {
    await this.sessions.logoutAll(auth.user.id, clientContextFrom(request));
    this.refreshCookie.clear(response);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Thông tin người dùng hiện tại' })
  @ApiOkResponse({ schema: openApiSchema(currentUserResponseSchema) })
  @ApiUnauthorizedResponse({ ...ERROR, description: 'AUTH_UNAUTHENTICATED | AUTH_TOKEN_INVALID | AUTH_TOKEN_EXPIRED' })
  me(@CurrentAuth() auth: AuthContext): CurrentUserView {
    return toCurrentUserView(auth.user);
  }

  @Public()
  @Get('options')
  @ApiOperation({ summary: 'Các cách xác thực đang bật (giao diện ẩn luồng không dùng được)' })
  @ApiOkResponse({ schema: openApiSchema(authOptionsResponseSchema) })
  options(): AuthOptions {
    return {
      demoMode: this.config.demoMode,
      // Tài khoản Demo không có email đã xác minh, nên mã email (đăng nhập / quên mật khẩu) không dùng được cho họ.
      emailCodeSignIn: !this.config.demoMode && emailDeliveryEnabled(this.config),
    };
  }

  @Public()
  @CredentialsRateLimit()
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Yêu cầu email đặt lại mật khẩu' })
  @ApiAcceptedResponse({ schema: openApiSchema(acceptedResponseSchema), description: 'Giống nhau dù email có tồn tại' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async forgotPassword(@Body({ schema: emailBodySchema }) body: EmailBody, @Req() request: Request): Promise<typeof ACCEPTED> {
    await this.passwordReset.requestReset(body.email, clientContextFrom(request));
    return ACCEPTED;
  }

  @Public()
  @CredentialsRateLimit()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đặt lại mật khẩu bằng token một lần; thu hồi mọi session, không tự đăng nhập' })
  @ApiNoContentResponse({ description: 'Đã đặt mật khẩu mới' })
  @ApiUnauthorizedResponse({ ...ERROR, description: 'AUTH_TOKEN_INVALID | AUTH_TOKEN_EXPIRED' })
  @ApiTooManyRequestsResponse(RATE_LIMITED)
  async resetPassword(@Body({ schema: resetPasswordBodySchema }) body: ResetPasswordBody, @Req() request: Request): Promise<void> {
    await this.passwordReset.resetPassword(body.token, body.password, clientContextFrom(request));
  }

  private respondWithTokens(response: unknown, tokens: IssuedTokens): AccessTokenResponse {
    this.refreshCookie.set(response, tokens.refreshToken, tokens.persistent);
    return { accessToken: tokens.accessToken, tokenType: 'Bearer', expiresIn: tokens.expiresIn };
  }
}
