import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import {
  encryptSecret,
  generateDeveloperApiKey,
  hashPassword,
} from '@botdeck/configuration';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.module';
import { CurrentUser, RequestUser, Roles } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { AuthModule } from '../auth/auth.module';

class UpdateOrgDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  gstin?: string;

  @IsOptional()
  @IsString()
  billingAddress?: string;

  @IsOptional()
  @IsEmail()
  billingEmail?: string;

  @IsOptional()
  @IsBoolean()
  useOwnRazorpay?: boolean;

  @IsOptional()
  @IsString()
  razorpayKeyId?: string;

  @IsOptional()
  @IsString()
  razorpayKeySecret?: string;

  @IsOptional()
  @IsString()
  razorpayWebhookSecret?: string;
}

class InviteMemberDto {
  @IsString()
  @MinLength(2)
  fullName: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsEnum(UserRole)
  role: UserRole;
}

class UpdateMemberRoleDto {
  @IsEnum(UserRole)
  role: UserRole;
}

class CreateApiKeyDto {
  @IsString()
  @MinLength(2)
  name: string;
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getDashboardOverview(organizationId: string) {
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
    fourteenDaysAgo.setHours(0, 0, 0, 0);

    const [
      botsCount,
      chatsCount,
      subscribersCount,
      activeVipCount,
      vipRevenueAgg,
      broadcastsAgg,
      pendingJoinRequests,
      unreadConversations,
      recentSubscribers,
      recentVipSales,
      recentCampaigns,
    ] = await Promise.all([
      this.prisma.telegramBot.count({ where: { organizationId, isActive: true } }),
      this.prisma.telegramChat.count({ where: { organizationId } }),
      this.prisma.telegramSubscriber.count({ where: { organizationId } }),
      this.prisma.vipSubscription.count({ where: { organizationId, status: 'ACTIVE' } }),
      this.prisma.vipSubscription.aggregate({
        where: {
          organizationId,
          status: { in: ['ACTIVE', 'EXPIRED', 'REVOKED'] },
          razorpayPaymentId: { not: null },
        },
        _sum: { grossAmountInr: true, creatorNetInr: true },
      }),
      this.prisma.broadcastCampaign.aggregate({
        where: { organizationId },
        _sum: { sentCount: true, blockedCount: true, clickedCount: true },
      }),
      this.prisma.joinRequestLog.count({ where: { organizationId, status: 'PENDING' } }),
      this.prisma.conversation.count({ where: { organizationId, unreadCount: { gt: 0 } } }),
      this.prisma.telegramSubscriber.findMany({
        where: { organizationId, firstSeenAt: { gte: fourteenDaysAgo } },
        select: { firstSeenAt: true },
      }),
      this.prisma.vipSubscription.findMany({
        where: {
          organizationId,
          createdAt: { gte: fourteenDaysAgo },
          razorpayPaymentId: { not: null },
        },
        select: {
          id: true,
          buyerName: true,
          grossAmountInr: true,
          status: true,
          createdAt: true,
          vipPlan: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.broadcastCampaign.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          name: true,
          status: true,
          totalRecipients: true,
          sentCount: true,
          blockedCount: true,
          createdAt: true,
        },
      }),
    ]);

    // Build exact 14-day series strictly from PostgreSQL rows (zero fabricated values)
    const dayMap = new Map<string, { date: string; subscribers: number; vipRevenueInr: number }>();
    for (let i = 0; i < 14; i++) {
      const d = new Date(fourteenDaysAgo.getTime() + i * 86400 * 1000);
      const key = d.toISOString().slice(0, 10);
      dayMap.set(key, { date: key, subscribers: 0, vipRevenueInr: 0 });
    }

    for (const s of recentSubscribers) {
      const key = s.firstSeenAt.toISOString().slice(0, 10);
      const bucket = dayMap.get(key);
      if (bucket) bucket.subscribers += 1;
    }

    for (const sale of recentVipSales) {
      const key = sale.createdAt.toISOString().slice(0, 10);
      const bucket = dayMap.get(key);
      if (bucket) bucket.vipRevenueInr += sale.grossAmountInr;
    }

    return {
      kpis: {
        activeBots: botsCount,
        connectedChats: chatsCount,
        totalSubscribers: subscribersCount,
        activeVipMembers: activeVipCount,
        totalVipGrossInr: vipRevenueAgg._sum.grossAmountInr ?? 0,
        totalCreatorNetInr: vipRevenueAgg._sum.creatorNetInr ?? 0,
        broadcastMessagesSent: broadcastsAgg._sum.sentCount ?? 0,
        broadcastClicks: broadcastsAgg._sum.clickedCount ?? 0,
        pendingJoinRequests,
        unreadConversations,
      },
      timeSeries: Array.from(dayMap.values()),
      recentVipSales: recentVipSales.slice(0, 6),
      recentCampaigns,
    };
  }

  async getOrganization(organizationId: string) {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      include: { plan: true },
    });

    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      gstin: org.gstin,
      billingAddress: org.billingAddress,
      billingEmail: org.billingEmail,
      useOwnRazorpay: org.useOwnRazorpay,
      razorpayKeyId: org.razorpayKeyId,
      hasRazorpaySecret: Boolean(org.razorpayKeySecretEnc),
      hasRazorpayWebhookSecret: Boolean(org.razorpayWebhookSecretEnc),
      plan: org.plan,
      planExpiresAt: org.planExpiresAt,
    };
  }

  async updateOrganization(user: RequestUser, dto: UpdateOrgDto) {
    const updated = await this.prisma.organization.update({
      where: { id: user.organizationId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.gstin !== undefined ? { gstin: dto.gstin.trim() || null } : {}),
        ...(dto.billingAddress !== undefined
          ? { billingAddress: dto.billingAddress.trim() || null }
          : {}),
        ...(dto.billingEmail !== undefined
          ? { billingEmail: dto.billingEmail.trim().toLowerCase() || null }
          : {}),
        ...(dto.useOwnRazorpay !== undefined ? { useOwnRazorpay: dto.useOwnRazorpay } : {}),
        ...(dto.razorpayKeyId !== undefined
          ? { razorpayKeyId: dto.razorpayKeyId.trim() || null }
          : {}),
        ...(dto.razorpayKeySecret && dto.razorpayKeySecret.trim().length > 0
          ? { razorpayKeySecretEnc: encryptSecret(dto.razorpayKeySecret.trim()) }
          : {}),
        ...(dto.razorpayWebhookSecret && dto.razorpayWebhookSecret.trim().length > 0
          ? { razorpayWebhookSecretEnc: encryptSecret(dto.razorpayWebhookSecret.trim()) }
          : {}),
      },
    });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'ORG_SETTINGS_UPDATED',
      resourceType: 'Organization',
      resourceId: updated.id,
    });

    return this.getOrganization(user.organizationId);
  }

  listTeam(organizationId: string) {
    return this.prisma.user.findMany({
      where: { organizationId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async addTeamMember(user: RequestUser, dto: InviteMemberDto) {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.organizationId },
      include: { plan: true, _count: { select: { users: true } } },
    });
    if (org._count.users >= org.plan.maxTeamMembers) {
      throw new BadRequestException(
        `Your ${org.plan.name} plan includes up to ${org.plan.maxTeamMembers} team seats.`,
      );
    }

    if (dto.role === 'OWNER' && user.role !== 'OWNER') {
      throw new BadRequestException('Only a workspace OWNER can invite another OWNER.');
    }

    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new ConflictException('A user with this email already exists.');

    const created = await this.prisma.user.create({
      data: {
        organizationId: user.organizationId,
        email,
        fullName: dto.fullName.trim(),
        passwordHash: hashPassword(dto.password),
        role: dto.role,
        isSuperAdmin: false,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'TEAM_MEMBER_ADDED',
      resourceType: 'User',
      resourceId: created.id,
      metadata: { email, role: dto.role },
    });

    return created;
  }

  async updateMemberRole(user: RequestUser, memberId: string, role: UserRole) {
    if (memberId === user.id) {
      throw new BadRequestException('You cannot modify your own role.');
    }
    const target = await this.prisma.user.findFirst({
      where: { id: memberId, organizationId: user.organizationId },
    });
    if (!target) throw new NotFoundException('Team member not found.');

    if ((target.role === 'OWNER' || role === 'OWNER') && user.role !== 'OWNER') {
      throw new BadRequestException('Only a workspace OWNER can assign or modify OWNER roles.');
    }

    const updated = await this.prisma.user.update({
      where: { id: target.id },
      data: { role },
      select: { id: true, email: true, fullName: true, role: true, isActive: true },
    });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'TEAM_ROLE_UPDATED',
      resourceType: 'User',
      resourceId: target.id,
      metadata: { oldRole: target.role, newRole: role },
    });

    return updated;
  }

  async removeTeamMember(user: RequestUser, memberId: string) {
    if (memberId === user.id) {
      throw new BadRequestException('You cannot delete your own account.');
    }
    const target = await this.prisma.user.findFirst({
      where: { id: memberId, organizationId: user.organizationId },
    });
    if (!target) throw new NotFoundException('Team member not found.');
    if (target.role === 'OWNER' && user.role !== 'OWNER') {
      throw new BadRequestException('Only a workspace OWNER can remove another OWNER.');
    }
    if (target.isSuperAdmin) {
      throw new BadRequestException('Cannot remove a platform Super Admin from workspace.');
    }

    await this.prisma.user.delete({ where: { id: target.id } });
    return { ok: true };
  }

  listApiKeys(organizationId: string) {
    return this.prisma.apiKey.findMany({
      where: { organizationId, revokedAt: null },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        lastUsedAt: true,
        createdAt: true,
        createdBy: { select: { fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createApiKey(user: RequestUser, name: string) {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.organizationId },
      include: { plan: true },
    });
    if (!user.isSuperAdmin && !org.plan.apiAccessEnabled) {
      throw new BadRequestException(
        'Integration API keys are unlocked on the Growth (₹2,499/mo) and Enterprise plans. Upgrade in Billing to generate keys.',
      );
    }

    const { plaintextKey, keyPrefix, keyHash } = generateDeveloperApiKey();
    const key = await this.prisma.apiKey.create({
      data: {
        organizationId: user.organizationId,
        createdById: user.id,
        name: name.trim(),
        keyPrefix,
        keyHash,
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        createdAt: true,
      },
    });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'API_KEY_CREATED',
      resourceType: 'ApiKey',
      resourceId: key.id,
      metadata: { keyPrefix },
    });

    return { ...key, plaintextKey };
  }

  async revokeApiKey(user: RequestUser, keyId: string) {
    const key = await this.prisma.apiKey.findFirst({
      where: { id: keyId, organizationId: user.organizationId },
    });
    if (!key) throw new NotFoundException('API key not found.');

    await this.prisma.apiKey.update({
      where: { id: key.id },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  listNotifications(organizationId: string) {
    return this.prisma.notification.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }

  async markAllNotificationsRead(organizationId: string) {
    await this.prisma.notification.updateMany({
      where: { organizationId, isRead: false },
      data: { isRead: true },
    });
    return { ok: true };
  }
}

@ApiTags('Workspace Settings & Overview')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@Controller('settings')
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Get('dashboard-overview')
  dashboardOverview(@CurrentUser() user: RequestUser) {
    return this.service.getDashboardOverview(user.organizationId);
  }

  @Get('organization')
  getOrg(@CurrentUser() user: RequestUser) {
    return this.service.getOrganization(user.organizationId);
  }

  @Roles('OWNER', 'ADMIN')
  @Patch('organization')
  updateOrg(@CurrentUser() user: RequestUser, @Body() dto: UpdateOrgDto) {
    return this.service.updateOrganization(user, dto);
  }

  @Get('team')
  listTeam(@CurrentUser() user: RequestUser) {
    return this.service.listTeam(user.organizationId);
  }

  @Roles('OWNER', 'ADMIN')
  @Post('team')
  addMember(@CurrentUser() user: RequestUser, @Body() dto: InviteMemberDto) {
    return this.service.addTeamMember(user, dto);
  }

  @Roles('OWNER', 'ADMIN')
  @Patch('team/:id/role')
  updateRole(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.service.updateMemberRole(user, id, dto.role);
  }

  @Roles('OWNER', 'ADMIN')
  @Delete('team/:id')
  removeMember(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.removeTeamMember(user, id);
  }

  @Get('api-keys')
  listKeys(@CurrentUser() user: RequestUser) {
    return this.service.listApiKeys(user.organizationId);
  }

  @Roles('OWNER', 'ADMIN')
  @Post('api-keys')
  createKey(@CurrentUser() user: RequestUser, @Body() dto: CreateApiKeyDto) {
    return this.service.createApiKey(user, dto.name);
  }

  @Roles('OWNER', 'ADMIN')
  @Delete('api-keys/:id')
  revokeKey(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.revokeApiKey(user, id);
  }

  @Get('notifications')
  listNotifications(@CurrentUser() user: RequestUser) {
    return this.service.listNotifications(user.organizationId);
  }

  @Post('notifications/read-all')
  readAll(@CurrentUser() user: RequestUser) {
    return this.service.markAllNotificationsRead(user.organizationId);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [SettingsController],
  providers: [SettingsService],
})
export class SettingsModule {}
