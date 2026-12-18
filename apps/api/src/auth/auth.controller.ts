import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { Request, Response } from 'express';
import { CurrentUser, Public, RequestUser } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthService } from './auth.service';

const REFRESH_COOKIE_NAME = 'botdeck_rt';
const REFRESH_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

function parseCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

class StartTelegramVerifyDto {
  @IsEmail()
  email: string;
}

class RegisterDto {
  @IsString()
  @MinLength(2)
  fullName: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsString()
  @MinLength(2)
  organizationName: string;

  @IsString()
  @MinLength(12)
  verificationToken: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'Please enter the 6-digit code sent to your Telegram.' })
  otpCode: string;
}

class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  password: string;

  @IsOptional()
  @IsBoolean()
  requireSuperAdmin?: boolean;
}

class RefreshDto {
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

class ForgotPasswordDto {
  @IsEmail()
  email: string;
}

class ResetPasswordDto {
  @IsString()
  @MinLength(20)
  token: string;

  @IsString()
  @MinLength(8)
  newPassword: string;
}

class UpdateProfileDto {
  @IsString()
  @MinLength(2)
  fullName: string;
}

class ChangePasswordDto {
  @IsString()
  currentPassword: string;

  @IsString()
  @MinLength(8)
  newPassword: string;
}

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private extractMeta(req: Request) {
    const xRealIp = (req.headers['x-real-ip'] as string | undefined)?.trim();
    const xff = (req.headers['x-forwarded-for'] as string | undefined)
      ?.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const ip = xRealIp || (xff && xff.length > 0 ? xff[xff.length - 1] : undefined) || req.socket.remoteAddress;
    const userAgent = req.headers['user-agent'];
    return { ip, userAgent };
  }

  private setRefreshCookie(res: Response, refreshToken: string) {
    const isProd = process.env.NODE_ENV === 'production';
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/api/v1/auth',
      maxAge: REFRESH_MAX_AGE_MS,
    });
  }

  private clearRefreshCookie(res: Response) {
    const isProd = process.env.NODE_ENV === 'production';
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/api/v1/auth',
    });
  }

  private assertCsrfOrigin(req: Request) {
    const origin = req.headers['origin'] as string | undefined;
    if (!origin) return;
    const allowed = (process.env.CORS_ORIGINS || 'https://botdeck.emperorsmartsolutions.com')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    if (!allowed.includes('*') && !allowed.includes(origin)) {
      throw new ForbiddenException('CSRF origin check failed.');
    }
  }

  @Public()
  @Post('telegram-verify/start')
  startTelegramVerification(@Body() dto: StartTelegramVerifyDto, @Req() req: Request) {
    return this.authService.startTelegramVerification(dto.email, this.extractMeta(req));
  }

  @Public()
  @Get('telegram-verify/status')
  getTelegramVerificationStatus(@Query('token') token: string) {
    return this.authService.getTelegramVerificationStatus(token);
  }

  @Public()
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.register(dto, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Public()
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Public()
  @Post('refresh')
  async refresh(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookieToken = parseCookie(req.headers.cookie, REFRESH_COOKIE_NAME);
    if (cookieToken && !dto?.refreshToken) {
      this.assertCsrfOrigin(req);
    }
    const token = cookieToken || dto?.refreshToken || '';
    const result = await this.authService.refresh(token, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return result;
  }

  @Public()
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    return this.authService.requestPasswordReset(dto.email, this.extractMeta(req));
  }

  @Public()
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    return this.authService.resetPassword(dto.token, dto.newPassword, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('logout')
  async logout(
    @CurrentUser() user: RequestUser,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.clearRefreshCookie(res);
    return this.authService.logout(user.sid, user.id, this.extractMeta(req).ip);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: RequestUser) {
    return this.authService.me(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('profile')
  updateProfile(@CurrentUser() user: RequestUser, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(user.id, dto.fullName);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  changePassword(@CurrentUser() user: RequestUser, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user.id, user.sid, dto);
  }
}
