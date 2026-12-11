import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import * as os from 'os';
import { ContactInquiryStatus, PayoutStatus, Prisma } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';
import {
  decryptSecret,
  encryptSecret,
  generateTelegramWebhookSecret,
  getPublicBaseUrl,
  hashPassword,
} from '@botdeck/configuration';
import { PrismaService } from '../prisma/prisma.service';
import { TelegramApiService } from '../telegram/telegram.module';
import { AuditService } from '../common/audit.module';
import { CurrentUser, RequestUser } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import { AuthModule } from '../auth/auth.module';

class UpdateOrgAdminDto {
  @IsOptional()
  @IsString()
  planId?: string;

  @IsOptional()
  @IsString()
  planExpiresAt?: string | null;

  @IsOptional()
  @IsNumber()
  commissionOverridePercent?: number | null;

  @IsOptional()
  @IsBoolean()
  isSuspended?: boolean;

  @IsOptional()
  @IsString()
  suspendedReason?: string | null;
}

class UpdateUserAdminDto {
  @IsOptional()
  @IsBoolean()
  isSuperAdmin?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(8)
  newPassword?: string;
}

class UpdatePayoutAdminDto {
  @IsEnum(PayoutStatus)
  status: PayoutStatus;

  @IsOptional()
  @IsString()
  payoutReference?: string;

  @IsOptional()
  @IsString()
  adminNotes?: string;
}

class UpdatePlanAdminDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceInr?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxBots?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxSubscribers?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxVipPlans?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxTeamMembers?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxBroadcastsPerMonth?: number;

  @IsOptional()
  @IsNumber()
  platformFeePercent?: number;

  @IsOptional()
  @IsBoolean()
  aiAgentEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  businessModeEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  apiAccessEnabled?: boolean;

  @IsOptional()
  @IsArray()
  features?: string[];
}

class UpdateSettingsAdminDto {
  @IsArray()
  items: Array<{ key: string; value: string }>;
}

class UpdateInquiryAdminDto {
  @IsEnum(ContactInquiryStatus)
  status: ContactInquiryStatus;

  @IsOptional()
  @IsString()
  adminNotes?: string;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telegram: TelegramApiService,
    private readonly audit: AuditService,
  ) {}

  // (1) Executive Command Center
  async getExecutiveOverview() {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400 * 1000);

    const [
      totalOrgs,
      suspendedOrgs,
      totalUsers,
      activeSessions,
      activeBots,
      totalChats,
      totalSubscribers,
      activeVipSubs,
      vipAgg,
      saasInvoices30d,
      pendingPayouts,
      newInquiries,
      outboxCounts,
    ] = await Promise.all([
      this.prisma.organization.count(),
      this.prisma.organization.count({ where: { isSuspended: true } }),
      this.prisma.user.count(),
      this.prisma.userSession.count({
        where: { revokedAt: null, expiresAt: { gt: now } },
      }),
      this.prisma.telegramBot.count({ where: { isActive: true } }),
      this.prisma.telegramChat.count(),
      this.prisma.telegramSubscriber.count(),
      this.prisma.vipSubscription.count({ where: { status: 'ACTIVE' } }),
      this.prisma.vipSubscription.aggregate({
        where: {
          status: { in: ['ACTIVE', 'EXPIRED', 'REVOKED'] },
          razorpayPaymentId: { not: null },
        },
        _sum: { grossAmountInr: true, platformFeeInr: true, creatorNetInr: true },
      }),
      this.prisma.saasInvoice.aggregate({
        where: { status: 'PAID', paidAt: { gte: thirtyDaysAgo } },
        _sum: { subtotalInr: true, totalInr: true },
      }),
      this.prisma.creatorPayout.aggregate({
        where: { status: 'REQUESTED' },
        _sum: { amountInr: true },
        _count: true,
      }),
      this.prisma.contactInquiry.count({ where: { status: 'NEW' } }),
      this.prisma.outboxMessage.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const queueStats: Record<string, number> = {
      PENDING: 0,
      PROCESSING: 0,
      SENT: 0,
      FAILED: 0,
      DEAD: 0,
    };
    for (const row of outboxCounts) {
      queueStats[row.status] = row._count._all;
    }

    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const procMem = process.memoryUsage();

    return {
      kpis: {
        saasMrrInr: saasInvoices30d._sum.subtotalInr ?? 0,
        saasBilled30dInr: saasInvoices30d._sum.totalInr ?? 0,
        grossVipGmvInr: vipAgg._sum.grossAmountInr ?? 0,
        platformCommissionInr: vipAgg._sum.platformFeeInr ?? 0,
        creatorNetEarnedInr: vipAgg._sum.creatorNetInr ?? 0,
        totalOrganizations: totalOrgs,
        suspendedOrganizations: suspendedOrgs,
        totalUsers,
        liveSessions: activeSessions,
        activeBots,
        totalChats,
        totalSubscribers,
        activeVipSubscriptions: activeVipSubs,
        pendingPayoutsCount: pendingPayouts._count,
        pendingPayoutsInr: pendingPayouts._sum.amountInr ?? 0,
        newContactInquiries: newInquiries,
      },
      telemetry: {
        hostname: os.hostname(),
        uptimeSec: Math.floor(process.uptime()),
        cpuCores: os.cpus().length,
        loadAvg: os.loadavg().map((v) => Number(v.toFixed(2))),
        systemRamTotalMb: Math.round(totalMem / 1024 / 1024),
        systemRamUsedMb: Math.round(usedMem / 1024 / 1024),
        apiRssMb: Math.round(procMem.rss / 1024 / 1024),
        apiHeapUsedMb: Math.round(procMem.heapUsed / 1024 / 1024),
        queueStats,
      },
    };
  }

  // (2) Organizations & Tenant Drill-Down Drawer
  listOrganizations(search?: string) {
    const q = search?.trim();
    return this.prisma.organization.findMany({
      where: q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { slug: { contains: q, mode: 'insensitive' } },
              { billingEmail: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: {
        plan: { select: { id: true, code: true, name: true, priceInr: true, platformFeePercent: true } },
        _count: {
          select: {
            users: true,
            bots: true,
            subscribers: true,
            vipSubscriptions: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async getOrganizationDetail(orgId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      include: {
        plan: true,
        users: {
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            isSuperAdmin: true,
            isActive: true,
            lastLoginAt: true,
          },
        },
        bots: {
          select: {
            id: true,
            username: true,
            firstName: true,
            webhookStatus: true,
            isActive: true,
            lastUpdateAt: true,
            _count: { select: { subscribers: true, chats: true } },
          },
        },
        vipSubscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 15,
          include: { vipPlan: { select: { name: true } } },
        },
        invoices: {
          orderBy: { createdAt: 'desc' },
          take: 15,
          include: { plan: { select: { name: true } } },
        },
        creatorPayouts: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });
    if (!org) throw new NotFoundException('Organization not found.');
    return org;
  }

  async updateOrganization(admin: RequestUser, orgId: string, dto: UpdateOrgAdminDto) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) throw new NotFoundException('Organization not found.');

    const updated = await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        ...(dto.planId !== undefined ? { planId: dto.planId } : {}),
        ...(dto.planExpiresAt !== undefined
          ? { planExpiresAt: dto.planExpiresAt ? new Date(dto.planExpiresAt) : null }
          : {}),
        ...(dto.commissionOverridePercent !== undefined
          ? { commissionOverridePercent: dto.commissionOverridePercent }
          : {}),
        ...(dto.isSuspended !== undefined ? { isSuspended: dto.isSuspended } : {}),
        ...(dto.suspendedReason !== undefined
          ? { suspendedReason: dto.suspendedReason || null }
          : {}),
      },
      include: { plan: true },
    });

    // If suspending tenant, immediately revoke all active sessions of non-super-admin users
    if (dto.isSuspended === true) {
      await this.prisma.userSession.updateMany({
        where: {
          revokedAt: null,
          user: { organizationId: orgId, isSuperAdmin: false },
        },
        data: { revokedAt: new Date() },
      });
    }

    await this.audit.log({
      organizationId: orgId,
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: dto.isSuspended ? 'ADMIN_ORG_SUSPENDED' : 'ADMIN_ORG_UPDATED',
      resourceType: 'Organization',
      resourceId: orgId,
      metadata: dto as unknown as Record<string, unknown>,
    });

    return updated;
  }

  // (3) Users & Live Sessions
  listUsers(search?: string) {
    const q = search?.trim();
    return this.prisma.user.findMany({
      where: q
        ? {
            OR: [
              { email: { contains: q, mode: 'insensitive' } },
              { fullName: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isSuperAdmin: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        organization: { select: { id: true, name: true, isSuspended: true } },
        _count: {
          select: {
            sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  listActiveSessions() {
    return this.prisma.userSession.findMany({
      where: { revokedAt: null, expiresAt: { gt: new Date() } },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            isSuperAdmin: true,
            organization: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { lastUsedAt: 'desc' },
      take: 200,
    });
  }

  async revokeSession(admin: RequestUser, sid: string) {
    await this.prisma.userSession.updateMany({
      where: { id: sid, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.audit.log({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'ADMIN_FORCE_LOGOUT_SESSION',
      resourceType: 'UserSession',
      resourceId: sid,
    });
    return { ok: true };
  }

  async revokeAllUserSessions(admin: RequestUser, userId: string) {
    await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.audit.log({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'ADMIN_FORCE_LOGOUT_ALL',
      resourceType: 'User',
      resourceId: userId,
    });
    return { ok: true };
  }

  async updateUser(admin: RequestUser, userId: string, dto: UpdateUserAdminDto) {
    if (userId === admin.id && dto.isSuperAdmin === false) {
      throw new BadRequestException('You cannot demote your own Super Admin access.');
    }
    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw new NotFoundException('User not found.');

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.isSuperAdmin !== undefined ? { isSuperAdmin: dto.isSuperAdmin } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.newPassword ? { passwordHash: hashPassword(dto.newPassword) } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isSuperAdmin: true,
        isActive: true,
      },
    });

    if (dto.isActive === false || dto.newPassword) {
      await this.prisma.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.audit.log({
      organizationId: target.organizationId,
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'ADMIN_USER_UPDATED',
      resourceType: 'User',
      resourceId: userId,
      metadata: {
        isSuperAdmin: dto.isSuperAdmin,
        isActive: dto.isActive,
        passwordReset: Boolean(dto.newPassword),
      },
    });

    return updated;
  }

  // (4) Global Bots & Channels Monitor
  async listGlobalBotsAndChats() {
    const [bots, chats] = await Promise.all([
      this.prisma.telegramBot.findMany({
        select: {
          id: true,
          telegramBotId: true,
          username: true,
          firstName: true,
          webhookUrl: true,
          webhookStatus: true,
          webhookLastError: true,
          isActive: true,
          lastUpdateAt: true,
          createdAt: true,
          organization: { select: { id: true, name: true, isSuspended: true } },
          _count: {
            select: { subscribers: true, chats: true, vipPlans: true, businessConnections: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.prisma.telegramChat.findMany({
        include: {
          bot: { select: { username: true } },
          organization: { select: { name: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 200,
      }),
    ]);
    return { bots, chats };
  }

  async toggleBotActive(admin: RequestUser, botId: string) {
    const bot = await this.prisma.telegramBot.findUnique({ where: { id: botId } });
    if (!bot) throw new NotFoundException('Bot not found.');

    const updated = await this.prisma.telegramBot.update({
      where: { id: botId },
      data: { isActive: !bot.isActive },
      select: { id: true, username: true, isActive: true },
    });

    await this.audit.log({
      organizationId: bot.organizationId,
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: updated.isActive ? 'ADMIN_BOT_ENABLED' : 'ADMIN_BOT_DISABLED',
      resourceType: 'TelegramBot',
      resourceId: botId,
    });
    return updated;
  }

  async adminResyncWebhook(admin: RequestUser, botId: string) {
    const bot = await this.prisma.telegramBot.findUnique({ where: { id: botId } });
    if (!bot) throw new NotFoundException('Bot not found.');

    const token = decryptSecret(bot.tokenEnc);
    const secret = generateTelegramWebhookSecret();
    const webhookUrl = `${getPublicBaseUrl()}/api/v1/webhooks/telegram/${bot.id}`;
    await this.telegram.setWebhook(token, webhookUrl, secret);

    const updated = await this.prisma.telegramBot.update({
      where: { id: bot.id },
      data: {
        webhookSecretEnc: encryptSecret(secret),
        webhookUrl,
        webhookStatus: 'ACTIVE',
        webhookLastError: null,
      },
      select: { id: true, username: true, webhookStatus: true, webhookUrl: true },
    });

    await this.audit.log({
      organizationId: bot.organizationId,
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'ADMIN_BOT_WEBHOOK_RESYNC',
      resourceType: 'TelegramBot',
      resourceId: bot.id,
    });
    return updated;
  }

  // (5) VIP Subscriptions & Creator Payout Ledger
  async listGlobalVipAndPayouts() {
    const [subscriptions, payouts] = await Promise.all([
      this.prisma.vipSubscription.findMany({
        include: {
          organization: { select: { id: true, name: true } },
          vipPlan: { select: { name: true, slug: true, billingCycle: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.prisma.creatorPayout.findMany({
        include: {
          organization: { select: { id: true, name: true, billingEmail: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    ]);
    return { subscriptions, payouts };
  }

  async processPayout(admin: RequestUser, payoutId: string, dto: UpdatePayoutAdminDto) {
    const payout = await this.prisma.creatorPayout.findUnique({ where: { id: payoutId } });
    if (!payout) throw new NotFoundException('Payout record not found.');

    const updated = await this.prisma.creatorPayout.update({
      where: { id: payoutId },
      data: {
        status: dto.status,
        payoutReference: dto.payoutReference?.trim() || payout.payoutReference,
        adminNotes: dto.adminNotes?.trim() || payout.adminNotes,
        processedById: admin.id,
        processedAt: new Date(),
      },
    });

    await this.audit.log({
      organizationId: payout.organizationId,
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: `ADMIN_PAYOUT_${dto.status}`,
      resourceType: 'CreatorPayout',
      resourceId: payoutId,
      metadata: { amountInr: payout.amountInr, ref: dto.payoutReference },
    });

    await this.audit.notify({
      organizationId: payout.organizationId,
      title: `Creator Payout ${dto.status}`,
      body: `Payout of ₹${payout.amountInr} marked as ${dto.status}${
        dto.payoutReference ? ` (Ref: ${dto.payoutReference})` : ''
      }.`,
      type: 'BILLING',
      link: '/vip',
    });

    return updated;
  }

  // (6) SaaS Plans, Commission Rates & Razorpay Keys Config
  listPlans() {
    return this.prisma.saasPlan.findMany({ orderBy: { sortOrder: 'asc' } });
  }

  async updatePlan(admin: RequestUser, planId: string, dto: UpdatePlanAdminDto) {
    const plan = await this.prisma.saasPlan.findUnique({ where: { id: planId } });
    if (!plan) throw new NotFoundException('Plan not found.');

    const updated = await this.prisma.saasPlan.update({
      where: { id: planId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.priceInr !== undefined ? { priceInr: dto.priceInr } : {}),
        ...(dto.maxBots !== undefined ? { maxBots: dto.maxBots } : {}),
        ...(dto.maxSubscribers !== undefined ? { maxSubscribers: dto.maxSubscribers } : {}),
        ...(dto.maxVipPlans !== undefined ? { maxVipPlans: dto.maxVipPlans } : {}),
        ...(dto.maxTeamMembers !== undefined ? { maxTeamMembers: dto.maxTeamMembers } : {}),
        ...(dto.maxBroadcastsPerMonth !== undefined
          ? { maxBroadcastsPerMonth: dto.maxBroadcastsPerMonth }
          : {}),
        ...(dto.platformFeePercent !== undefined
          ? { platformFeePercent: dto.platformFeePercent }
          : {}),
        ...(dto.aiAgentEnabled !== undefined ? { aiAgentEnabled: dto.aiAgentEnabled } : {}),
        ...(dto.businessModeEnabled !== undefined
          ? { businessModeEnabled: dto.businessModeEnabled }
          : {}),
        ...(dto.apiAccessEnabled !== undefined ? { apiAccessEnabled: dto.apiAccessEnabled } : {}),
        ...(dto.features !== undefined
          ? { features: dto.features as Prisma.InputJsonValue }
          : {}),
      },
    });

    await this.audit.log({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'ADMIN_PLAN_UPDATED',
      resourceType: 'SaasPlan',
      resourceId: planId,
      metadata: { code: plan.code, priceInr: updated.priceInr },
    });

    return updated;
  }

  async listSystemSettings() {
    const rows = await this.prisma.systemSetting.findMany({ orderBy: { key: 'asc' } });
    return rows.map((r) => ({
      key: r.key,
      value: r.isSecret ? '' : r.value,
      isSecret: r.isSecret,
      isConfigured: r.value.length > 0,
      description: r.description,
      updatedBy: r.updatedBy,
      updatedAt: r.updatedAt,
    }));
  }

  async updateSystemSettings(admin: RequestUser, items: Array<{ key: string; value: string }>) {
    for (const item of items) {
      const existing = await this.prisma.systemSetting.findUnique({ where: { key: item.key } });
      if (!existing) continue;
      if (existing.isSecret) {
        if (!item.value || item.value.trim().length === 0) continue; // keep existing secret if blank
        await this.prisma.systemSetting.update({
          where: { key: item.key },
          data: {
            value: encryptSecret(item.value.trim()),
            updatedBy: admin.email,
          },
        });
      } else {
        await this.prisma.systemSetting.update({
          where: { key: item.key },
          data: {
            value: item.value.trim(),
            updatedBy: admin.email,
          },
        });
      }
    }

    await this.audit.log({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'ADMIN_SYSTEM_SETTINGS_UPDATED',
      resourceType: 'SystemSetting',
      metadata: { keys: items.map((i) => i.key) },
    });

    return this.listSystemSettings();
  }

  // (7) System Resource & Outbox Queue Manager + Contact Inquiries
  async getSystemAndQueue() {
    const [grouped, recentFailed, inquiries] = await Promise.all([
      this.prisma.outboxMessage.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.outboxMessage.findMany({
        where: { status: { in: ['FAILED', 'DEAD'] } },
        include: {
          bot: { select: { username: true } },
          organization: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.contactInquiry.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    const queueStats: Record<string, number> = {
      PENDING: 0,
      PROCESSING: 0,
      SENT: 0,
      FAILED: 0,
      DEAD: 0,
    };
    for (const g of grouped) queueStats[g.status] = g._count._all;

    return {
      queueStats,
      recentFailed,
      inquiries,
      runtime: {
        nodeVersion: process.version,
        uptimeSec: Math.floor(process.uptime()),
        cpuCores: os.cpus().length,
        loadAvg: os.loadavg().map((n) => Number(n.toFixed(2))),
        ramTotalMb: Math.round(os.totalmem() / 1024 / 1024),
        ramFreeMb: Math.round(os.freemem() / 1024 / 1024),
        processRssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      },
    };
  }

  async retryFailedOutbox(admin: RequestUser) {
    const res = await this.prisma.outboxMessage.updateMany({
      where: { status: { in: ['FAILED', 'DEAD'] } },
      data: { status: 'PENDING', attempts: 0, nextAttemptAt: new Date(), lastError: null },
    });
    await this.audit.log({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'ADMIN_OUTBOX_RETRY_ALL',
      resourceType: 'OutboxMessage',
      metadata: { count: res.count },
    });
    return { requeued: res.count };
  }

  async purgeDeadOutbox(admin: RequestUser) {
    const res = await this.prisma.outboxMessage.deleteMany({
      where: { status: 'DEAD' },
    });
    await this.audit.log({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'ADMIN_OUTBOX_PURGE_DEAD',
      resourceType: 'OutboxMessage',
      metadata: { deleted: res.count },
    });
    return { deleted: res.count };
  }

  async updateInquiry(admin: RequestUser, id: string, dto: UpdateInquiryAdminDto) {
    const updated = await this.prisma.contactInquiry.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.adminNotes !== undefined ? { adminNotes: dto.adminNotes.trim() || null } : {}),
      },
    });
    await this.audit.log({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: 'ADMIN_INQUIRY_UPDATED',
      resourceType: 'ContactInquiry',
      resourceId: id,
      metadata: { status: dto.status },
    });
    return updated;
  }

  // (8) Security Audit Logs
  listAuditLogs(query: { action?: string; search?: string }) {
    const s = query.search?.trim();
    return this.prisma.auditLog.findMany({
      where: {
        ...(query.action ? { action: { contains: query.action, mode: 'insensitive' } } : {}),
        ...(s
          ? {
              OR: [
                { actorEmail: { contains: s, mode: 'insensitive' } },
                { action: { contains: s, mode: 'insensitive' } },
                { resourceType: { contains: s, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        organization: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 250,
    });
  }
}

@ApiTags('Super Admin Control Plane')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, SuperAdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly service: AdminService) {}

  @Get('overview')
  overview() {
    return this.service.getExecutiveOverview();
  }

  @Get('organizations')
  listOrgs(@Query('search') search?: string) {
    return this.service.listOrganizations(search);
  }

  @Get('organizations/:id')
  getOrg(@Param('id') id: string) {
    return this.service.getOrganizationDetail(id);
  }

  @Patch('organizations/:id')
  updateOrg(
    @CurrentUser() admin: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateOrgAdminDto,
  ) {
    return this.service.updateOrganization(admin, id, dto);
  }

  @Get('users')
  listUsers(@Query('search') search?: string) {
    return this.service.listUsers(search);
  }

  @Get('sessions')
  listSessions() {
    return this.service.listActiveSessions();
  }

  @Post('sessions/:sid/revoke')
  revokeSession(@CurrentUser() admin: RequestUser, @Param('sid') sid: string) {
    return this.service.revokeSession(admin, sid);
  }

  @Post('users/:id/revoke-all-sessions')
  revokeUserSessions(@CurrentUser() admin: RequestUser, @Param('id') id: string) {
    return this.service.revokeAllUserSessions(admin, id);
  }

  @Patch('users/:id')
  updateUser(
    @CurrentUser() admin: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateUserAdminDto,
  ) {
    return this.service.updateUser(admin, id, dto);
  }

  @Get('bots')
  listBots() {
    return this.service.listGlobalBotsAndChats();
  }

  @Post('bots/:id/toggle')
  toggleBot(@CurrentUser() admin: RequestUser, @Param('id') id: string) {
    return this.service.toggleBotActive(admin, id);
  }

  @Post('bots/:id/resync-webhook')
  resyncBot(@CurrentUser() admin: RequestUser, @Param('id') id: string) {
    return this.service.adminResyncWebhook(admin, id);
  }

  @Get('vip')
  listVip() {
    return this.service.listGlobalVipAndPayouts();
  }

  @Patch('payouts/:id')
  processPayout(
    @CurrentUser() admin: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdatePayoutAdminDto,
  ) {
    return this.service.processPayout(admin, id, dto);
  }

  @Get('plans')
  listPlans() {
    return this.service.listPlans();
  }

  @Patch('plans/:id')
  updatePlan(
    @CurrentUser() admin: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdatePlanAdminDto,
  ) {
    return this.service.updatePlan(admin, id, dto);
  }

  @Get('settings')
  listSettings() {
    return this.service.listSystemSettings();
  }

  @Put('settings')
  updateSettings(@CurrentUser() admin: RequestUser, @Body() dto: UpdateSettingsAdminDto) {
    return this.service.updateSystemSettings(admin, dto.items);
  }

  @Get('system')
  system() {
    return this.service.getSystemAndQueue();
  }

  @Post('outbox/retry-failed')
  retryOutbox(@CurrentUser() admin: RequestUser) {
    return this.service.retryFailedOutbox(admin);
  }

  @Post('outbox/purge-dead')
  purgeOutbox(@CurrentUser() admin: RequestUser) {
    return this.service.purgeDeadOutbox(admin);
  }

  @Patch('inquiries/:id')
  updateInquiry(
    @CurrentUser() admin: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateInquiryAdminDto,
  ) {
    return this.service.updateInquiry(admin, id, dto);
  }

  @Get('audit-logs')
  auditLogs(@Query('action') action?: string, @Query('search') search?: string) {
    return this.service.listAuditLogs({ action, search });
  }
}

@Module({
  imports: [AuthModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
