import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'crypto';
import { decryptSecret, getPublicBaseUrl, hashPassword, sha256Hex, verifyPassword } from '@botdeck/configuration';
import { sanitizeSlug, isValidEmail } from '@botdeck/validation';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.module';

const ACCESS_TTL_SECONDS = 60 * 30; // 30 minutes
const REFRESH_TTL_DAYS = 14;
const VERIFY_TTL_MINUTES = 10;
const MAX_VERIFY_ATTEMPTS_PER_15M = 5;
const MAX_OTP_WRONG_TRIES = 5;
const MAX_LOGIN_FAILURES_PER_15M = 5;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;

function maskPhoneNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.length < 6) return digits;
  const prefix = digits.startsWith('+') ? digits.slice(0, 3) : digits.slice(0, 2);
  const suffix = digits.slice(-3);
  return `${prefix} ••••• ••${suffix}`;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

@Injectable()
export class AuthService {
  private readonly failedLogins = new Map<string, { count: number; lockedUntil: number; firstFailureAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly audit: AuditService,
  ) {}

  private async resolvePlatformAuthBot() {
    const setting = await this.prisma.systemSetting.findUnique({
      where: { key: 'platform.auth_bot_id' },
    });
    if (setting?.value) {
      const configured = await this.prisma.telegramBot.findFirst({
        where: { id: setting.value.trim(), isActive: true },
      });
      if (configured) return configured;
    }

    const superAdmin = await this.prisma.user.findFirst({
      where: { isSuperAdmin: true, isActive: true },
      select: { organizationId: true },
      orderBy: { createdAt: 'asc' },
    });
    if (superAdmin) {
      const primaryBot = await this.prisma.telegramBot.findFirst({
        where: { organizationId: superAdmin.organizationId, isActive: true },
        orderBy: { createdAt: 'asc' },
      });
      if (primaryBot) return primaryBot;
    }

    return null;
  }

  async startTelegramVerification(emailRaw: string, meta: { ip?: string }) {
    const email = emailRaw.trim().toLowerCase();
    if (!isValidEmail(email)) {
      throw new BadRequestException('Please provide a valid email address.');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists. Please sign in instead.');
    }

    const windowStart = new Date(Date.now() - 15 * 60 * 1000);
    const [emailCount, ipCount] = await Promise.all([
      this.prisma.telegramAuthVerification.count({
        where: { email, createdAt: { gte: windowStart } },
      }),
      meta.ip
        ? this.prisma.telegramAuthVerification.count({
            where: { ipAddress: meta.ip, createdAt: { gte: windowStart } },
          })
        : Promise.resolve(0),
    ]);

    if (emailCount >= MAX_VERIFY_ATTEMPTS_PER_15M || ipCount >= MAX_VERIFY_ATTEMPTS_PER_15M * 2) {
      throw new HttpException(
        'Too many verification attempts. Please wait 15 minutes and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const authBot = await this.resolvePlatformAuthBot();
    if (!authBot) {
      throw new ServiceUnavailableException(
        'Telegram verification bot is temporarily unavailable. Please try again shortly.',
      );
    }

    const token = crypto.randomBytes(12).toString('hex');
    const expiresAt = new Date(Date.now() + VERIFY_TTL_MINUTES * 60 * 1000);

    await this.prisma.telegramAuthVerification.create({
      data: {
        token,
        botId: authBot.id,
        email,
        status: 'PENDING',
        ipAddress: meta.ip ?? null,
        expiresAt,
      },
    });

    const botUsername = authBot.username.replace(/^@/, '');
    return {
      verificationToken: token,
      botUsername,
      deepLink: `https://t.me/${botUsername}?start=verify_${token}`,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async getTelegramVerificationStatus(tokenRaw: string) {
    const token = (tokenRaw || '').trim();
    if (!token || token.length < 12) {
      throw new BadRequestException('Invalid verification token.');
    }

    const rec = await this.prisma.telegramAuthVerification.findUnique({
      where: { token },
    });
    if (!rec) {
      return { status: 'EXPIRED', maskedPhone: null, telegramUsername: null };
    }
    if (rec.status === 'CONSUMED') {
      return { status: 'CONSUMED', maskedPhone: maskPhoneNumber(rec.verifiedPhone), telegramUsername: rec.telegramUsername };
    }
    if (rec.expiresAt <= new Date()) {
      return { status: 'EXPIRED', maskedPhone: null, telegramUsername: null };
    }

    return {
      status: rec.status,
      maskedPhone: maskPhoneNumber(rec.verifiedPhone),
      telegramUsername: rec.telegramUsername,
      expiresAt: rec.expiresAt.toISOString(),
    };
  }

  async register(
    dto: {
      fullName: string;
      email: string;
      password: string;
      organizationName: string;
      verificationToken: string;
      otpCode: string;
    },
    meta: { ip?: string; userAgent?: string },
  ) {
    const email = dto.email.trim().toLowerCase();
    if (!isValidEmail(email)) {
      throw new BadRequestException('Please provide a valid email address.');
    }
    if (dto.password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters long.');
    }

    const token = (dto.verificationToken || '').trim();
    const otpCode = (dto.otpCode || '').trim();
    if (!token || !/^\d{6}$/.test(otpCode)) {
      throw new BadRequestException('Please complete Telegram verification and enter the 6-digit code sent to your Telegram.');
    }

    const verification = await this.prisma.telegramAuthVerification.findUnique({
      where: { token },
    });
    if (!verification || verification.email !== email) {
      throw new BadRequestException('Invalid Telegram verification session. Please restart verification.');
    }
    if (verification.status === 'CONSUMED') {
      throw new BadRequestException('This verification code has already been used.');
    }
    if (verification.expiresAt <= new Date()) {
      throw new BadRequestException('Your verification session expired. Please request a fresh Telegram code.');
    }
    if (
      verification.status !== 'VERIFIED' ||
      !verification.verifiedPhone ||
      !verification.telegramUserId ||
      !verification.otpHash
    ) {
      throw new BadRequestException('Please share your phone number inside our Telegram bot first to get your 6-digit code.');
    }
    if (verification.otpAttempts >= MAX_OTP_WRONG_TRIES) {
      throw new BadRequestException('Too many incorrect code attempts. Please start a fresh Telegram verification.');
    }

    const incomingHash = sha256Hex(otpCode);
    if (!timingSafeHexEqual(incomingHash, verification.otpHash)) {
      const updated = await this.prisma.telegramAuthVerification.update({
        where: { id: verification.id },
        data: { otpAttempts: { increment: 1 } },
      });
      const left = Math.max(0, MAX_OTP_WRONG_TRIES - updated.otpAttempts);
      throw new BadRequestException(
        left > 0
          ? `Incorrect 6-digit verification code. ${left} attempt${left === 1 ? '' : 's'} left.`
          : 'Too many incorrect code attempts. Please start a fresh Telegram verification.',
      );
    }

    const [existingEmail, existingPhone, existingTg] = await Promise.all([
      this.prisma.user.findUnique({ where: { email } }),
      this.prisma.user.findUnique({ where: { phone: verification.verifiedPhone } }),
      this.prisma.user.findUnique({ where: { telegramUserId: verification.telegramUserId } }),
    ]);
    if (existingEmail) {
      throw new ConflictException('An account with this email already exists.');
    }
    if (existingPhone || existingTg) {
      throw new ConflictException('This Telegram account or phone number is already registered with BotDeck. Please sign in instead.');
    }

    const trialPlan =
      (await this.prisma.saasPlan.findUnique({ where: { code: 'growth' } })) ||
      (await this.prisma.saasPlan.findUnique({ where: { code: 'starter' } }));
    if (!trialPlan) {
      throw new BadRequestException('SaaS plans are not initialized.');
    }

    const baseSlug = sanitizeSlug(dto.organizationName || dto.fullName) || 'workspace';
    const uniqueSlug = `${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;

    // Atomically consume verification token and create org + verified user (zero double-submit race condition!)
    const { org, user } = await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.telegramAuthVerification.updateMany({
        where: { id: verification.id, status: 'VERIFIED' },
        data: { status: 'CONSUMED', consumedAt: new Date() },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException('This verification session has already been used.');
      }

      const createdOrg = await tx.organization.create({
        data: {
          name: dto.organizationName.trim(),
          slug: uniqueSlug,
          planId: trialPlan.id,
          planExpiresAt: new Date(Date.now() - 1000),
          billingEmail: email,
        },
      });

      const createdUser = await tx.user.create({
        data: {
          organizationId: createdOrg.id,
          email,
          passwordHash: hashPassword(dto.password),
          fullName: dto.fullName.trim(),
          phone: verification.verifiedPhone!,
          telegramUserId: verification.telegramUserId!,
          telegramUsername: verification.telegramUsername ?? null,
          phoneVerifiedAt: new Date(),
          role: 'OWNER',
          isSuperAdmin: false,
          lastLoginAt: new Date(),
        },
        include: { organization: { include: { plan: true } } },
      });

      return { org: createdOrg, user: createdUser };
    });

    await this.audit.log({
      organizationId: org.id,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_REGISTER',
      resourceType: 'Organization',
      resourceId: org.id,
      ipAddress: meta.ip,
      metadata: { telegramVerified: true, maskedPhone: maskPhoneNumber(user.phone) },
    });

    return this.issueSessionTokens(user, meta);
  }

  async login(
    dto: { email: string; password: string; requireSuperAdmin?: boolean },
    meta: { ip?: string; userAgent?: string },
  ) {
    const email = dto.email.trim().toLowerCase();
    const now = Date.now();
    const failEntry = this.failedLogins.get(email);
    if (failEntry && failEntry.lockedUntil > now) {
      const waitMin = Math.max(1, Math.ceil((failEntry.lockedUntil - now) / 60_000));
      throw new HttpException(
        `Too many failed login attempts. Try again in ${waitMin} minute(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { organization: { include: { plan: true } } },
    });

    if (!user || !verifyPassword(dto.password, user.passwordHash)) {
      const prev = failEntry && now - failEntry.firstFailureAt < LOGIN_LOCKOUT_MS
        ? failEntry
        : { count: 0, lockedUntil: 0, firstFailureAt: now };
      const nextCount = prev.count + 1;
      const lockedUntil = nextCount >= MAX_LOGIN_FAILURES_PER_15M ? now + LOGIN_LOCKOUT_MS : 0;
      this.failedLogins.set(email, {
        count: nextCount,
        lockedUntil,
        firstFailureAt: prev.firstFailureAt,
      });
      if (user) {
        await this.audit.log({
          organizationId: user.organizationId,
          actorUserId: user.id,
          actorEmail: email,
          action: lockedUntil > 0 ? 'AUTH_LOGIN_LOCKED' : 'AUTH_LOGIN_FAILED',
          resourceType: 'User',
          resourceId: user.id,
          ipAddress: meta.ip,
          metadata: { attemptCount: nextCount },
        });
      }
      throw new UnauthorizedException('Invalid email or password.');
    }

    this.failedLogins.delete(email);

    if (!user.isActive) {
      throw new ForbiddenException('This user account has been deactivated.');
    }

    if (dto.requireSuperAdmin && !user.isSuperAdmin) {
      throw new ForbiddenException('Super Admin credentials required.');
    }

    if (!user.isSuperAdmin && user.organization.isSuspended) {
      throw new ForbiddenException(
        user.organization.suspendedReason
          ? `Workspace suspended: ${user.organization.suspendedReason}`
          : 'Your workspace is suspended. Contact support@emperorsmartsolutions.com.',
      );
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: dto.requireSuperAdmin ? 'ADMIN_LOGIN' : 'AUTH_LOGIN',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress: meta.ip,
    });

    return this.issueSessionTokens(user, meta);
  }

  async refresh(refreshToken: string, meta: { ip?: string; userAgent?: string }) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is required.');
    }
    const tokenHash = sha256Hex(refreshToken);
    const session = await this.prisma.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: {
        user: { include: { organization: { include: { plan: true } } } },
      },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date() ||
      !session.user.isActive ||
      (!session.user.isSuperAdmin && session.user.organization.isSuspended)
    ) {
      throw new UnauthorizedException('Refresh session is invalid or expired.');
    }

    // Rotate refresh token on each use
    const nextRefreshPlain = crypto.randomBytes(40).toString('base64url');
    const nextRefreshHash = sha256Hex(nextRefreshPlain);
    const nextExpiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 86400 * 1000);

    await this.prisma.userSession.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: nextRefreshHash,
        lastUsedAt: new Date(),
        expiresAt: nextExpiresAt,
        ipAddress: meta.ip ?? session.ipAddress,
        userAgent: meta.userAgent ?? session.userAgent,
      },
    });

    const accessToken = await this.signAccessToken(session.user, session.id);

    return {
      accessToken,
      refreshToken: nextRefreshPlain,
      expiresIn: ACCESS_TTL_SECONDS,
      user: await this.formatUser(session.user),
    };
  }

  async logout(sid: string | undefined, userId: string, ip?: string) {
    if (sid) {
      await this.prisma.userSession.updateMany({
        where: { id: sid, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await this.audit.log({
      actorUserId: userId,
      action: 'AUTH_LOGOUT',
      resourceType: 'UserSession',
      resourceId: sid ?? null,
      ipAddress: ip,
    });
    return { ok: true };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { organization: { include: { plan: true } } },
    });
    if (!user) {
      throw new UnauthorizedException('User not found.');
    }
    return this.formatUser(user);
  }

  async updateProfile(userId: string, fullName: string) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { fullName: fullName.trim() },
      include: { organization: { include: { plan: true } } },
    });
    return this.formatUser(updated);
  }

  async changePassword(
    userId: string,
    currentSid: string | undefined,
    dto: { currentPassword: string; newPassword: string },
  ) {
    if (dto.newPassword.length < 8) {
      throw new BadRequestException('New password must be at least 8 characters long.');
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !verifyPassword(dto.currentPassword, user.passwordHash)) {
      throw new BadRequestException('Current password is incorrect.');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hashPassword(dto.newPassword) },
    });

    // Revoke all other sessions for security
    await this.prisma.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(currentSid ? { id: { not: currentSid } } : {}),
      },
      data: { revokedAt: new Date() },
    });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_PASSWORD_CHANGED',
      resourceType: 'User',
      resourceId: user.id,
    });

    return { ok: true };
  }

  private async issueSessionTokens(
    user: {
      id: string;
      email: string;
      fullName: string;
      role: 'OWNER' | 'ADMIN' | 'AGENT';
      isSuperAdmin: boolean;
      organizationId: string;
      organization: {
        name: string;
        slug: string;
        isSuspended: boolean;
        planExpiresAt: Date | null;
        plan: {
          code: string;
          name: string;
          aiAgentEnabled: boolean;
          apiAccessEnabled: boolean;
        };
      };
    },
    meta: { ip?: string; userAgent?: string },
  ) {
    const refreshPlain = crypto.randomBytes(40).toString('base64url');
    const refreshHash = sha256Hex(refreshPlain);
    const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 86400 * 1000);

    const session = await this.prisma.userSession.create({
      data: {
        userId: user.id,
        refreshTokenHash: refreshHash,
        ipAddress: meta.ip ?? null,
        userAgent: meta.userAgent ?? null,
        expiresAt,
      },
    });

    const accessToken = await this.signAccessToken(user, session.id);

    return {
      accessToken,
      refreshToken: refreshPlain,
      expiresIn: ACCESS_TTL_SECONDS,
      user: await this.formatUser(user),
    };
  }

  private signAccessToken(
    user: {
      id: string;
      email: string;
      role: 'OWNER' | 'ADMIN' | 'AGENT';
      isSuperAdmin: boolean;
      organizationId: string;
    },
    sid: string,
  ) {
    return this.jwtService.signAsync(
      {
        sub: user.id,
        sid,
        orgId: user.organizationId,
        email: user.email,
        role: user.role,
        isSuperAdmin: user.isSuperAdmin,
      },
      {
        secret: process.env.JWT_ACCESS_SECRET,
        expiresIn: ACCESS_TTL_SECONDS,
      },
    );
  }

  private async formatUser(user: {
    id: string;
    email: string;
    fullName: string;
    role: 'OWNER' | 'ADMIN' | 'AGENT';
    isSuperAdmin: boolean;
    organizationId: string;
    organization: {
      name: string;
      slug: string;
      isSuspended: boolean;
      planExpiresAt: Date | null;
      plan: {
        code: string;
        name: string;
        aiAgentEnabled: boolean;
        apiAccessEnabled: boolean;
      };
    };
  }) {
    const expiresAt = user.organization.planExpiresAt;
    const now = new Date();
    let subscriptionState: 'ACTIVE' | 'TRIAL_PENDING' | 'EXPIRED' = 'ACTIVE';
    let daysRemaining: number | null = null;

    if (!user.isSuperAdmin && expiresAt !== null) {
      if (expiresAt > now) {
        subscriptionState = 'ACTIVE';
        daysRemaining = Math.max(1, Math.ceil((expiresAt.getTime() - now.getTime()) / 86400_000));
      } else {
        const paidCount = await this.prisma.saasInvoice.count({
          where: { organizationId: user.organizationId, status: 'PAID' },
        });
        subscriptionState = paidCount === 0 ? 'TRIAL_PENDING' : 'EXPIRED';
        daysRemaining = 0;
      }
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      isSuperAdmin: user.isSuperAdmin,
      organizationId: user.organizationId,
      organizationName: user.organization.name,
      organizationSlug: user.organization.slug,
      planCode: user.organization.plan.code,
      planName: user.organization.plan.name,
      planExpiresAt: expiresAt ? expiresAt.toISOString() : null,
      subscriptionState,
      daysRemaining,
      aiAgentEnabled: user.organization.plan.aiAgentEnabled,
      apiAccessEnabled: user.organization.plan.apiAccessEnabled,
      isSuspended: user.organization.isSuspended,
    };
  }

  async requestPasswordReset(emailRaw: string, meta: { ip?: string }) {
    const email = emailRaw.trim().toLowerCase();
    const genericResponse = {
      ok: true,
      message: 'If an account matches this email, password reset instructions have been sent.',
    };
    if (!isValidEmail(email)) return genericResponse;

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) return genericResponse;

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = Date.now() + 15 * 60 * 1000;

    await this.prisma.systemSetting.upsert({
      where: { key: `pwreset:${tokenHash}` },
      create: {
        key: `pwreset:${tokenHash}`,
        value: JSON.stringify({ userId: user.id, expiresAt }),
      },
      update: {
        value: JSON.stringify({ userId: user.id, expiresAt }),
      },
    });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_PASSWORD_RESET_REQUESTED',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress: meta.ip,
    });

    // Deliver reset link via verified Telegram DM if available
    if (user.telegramUserId) {
      const authBot = await this.resolvePlatformAuthBot();
      if (authBot) {
        try {
          const botToken = decryptSecret(authBot.tokenEnc);
          const resetUrl = `${getPublicBaseUrl()}/login?resetToken=${rawToken}`;
          await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: user.telegramUserId,
              text:
                `🔐 <b>BotDeck Password Reset</b>\n\n` +
                `Use this one-time link within 15 minutes to reset your password:\n${resetUrl}\n\n` +
                `If you did not request this, ignore this message.`,
              parse_mode: 'HTML',
            }),
          }).catch(() => {});
        } catch {
          // Best-effort Telegram delivery
        }
      }
    }

    return genericResponse;
  }

  async resetPassword(rawToken: string, newPassword: string, meta: { ip?: string }) {
    const tokenHash = sha256Hex(rawToken.trim());
    const key = `pwreset:${tokenHash}`;
    const record = await this.prisma.systemSetting.findUnique({ where: { key } });
    if (!record) {
      throw new BadRequestException('Invalid or expired password reset token.');
    }

    let payload: { userId?: string; expiresAt?: number } = {};
    try {
      payload = JSON.parse(record.value);
    } catch {
      await this.prisma.systemSetting.delete({ where: { key } }).catch(() => {});
      throw new BadRequestException('Invalid password reset token.');
    }

    // Consume token immediately (single-use)
    await this.prisma.systemSetting.delete({ where: { key } }).catch(() => {});

    if (!payload.userId || !payload.expiresAt || payload.expiresAt <= Date.now()) {
      throw new BadRequestException('Password reset token has expired. Please request a new one.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user || !user.isActive) {
      throw new BadRequestException('Account is unavailable.');
    }

    // Update password and revoke ALL active sessions
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: hashPassword(newPassword) },
      }),
      this.prisma.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    this.failedLogins.delete(user.email);

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress: meta.ip,
    });

    return { ok: true, message: 'Password updated cleanly. Please sign in with your new password.' };
  }
}
