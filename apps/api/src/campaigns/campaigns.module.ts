import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BroadcastAudienceType, MediaType, Prisma } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.module';
import { CurrentUser, RequestUser, Roles } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { AuthModule } from '../auth/auth.module';

class CreateCampaignDto {
  @IsString()
  botId: string;

  @IsString()
  @MinLength(2)
  name: string;

  @IsString()
  @MinLength(1)
  messageText: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsEnum(MediaType)
  mediaType?: MediaType;

  @IsOptional()
  @IsArray()
  buttons?: unknown[];

  @IsEnum(BroadcastAudienceType)
  audienceType: BroadcastAudienceType;

  @IsOptional()
  @IsArray()
  audienceTags?: string[];

  @IsOptional()
  @IsISO8601()
  scheduledAt?: string;
}

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(organizationId: string) {
    return this.prisma.broadcastCampaign.findMany({
      where: { organizationId },
      include: { bot: { select: { id: true, username: true, firstName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async resolveRecipients(
    organizationId: string,
    botId: string,
    audienceType: BroadcastAudienceType,
    audienceTags: string[],
  ) {
    const baseWhere: Prisma.TelegramSubscriberWhereInput = {
      organizationId,
      botId,
      isBlocked: false,
    };

    if (audienceType === 'TAGS' && audienceTags.length > 0) {
      baseWhere.tags = { hasSome: audienceTags };
    } else if (audienceType === 'VIP_ACTIVE') {
      baseWhere.vipSubscriptions = { some: { status: 'ACTIVE' } };
    } else if (audienceType === 'VIP_EXPIRED') {
      baseWhere.vipSubscriptions = { some: { status: 'EXPIRED' } };
    }

    return this.prisma.telegramSubscriber.findMany({
      where: baseWhere,
      select: { id: true, telegramUserId: true, firstName: true, username: true },
    });
  }

  async previewAudienceCount(
    organizationId: string,
    botId: string,
    audienceType: BroadcastAudienceType,
    tagsCsv?: string,
  ) {
    const tags = (tagsCsv || '')
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    const recipients = await this.resolveRecipients(organizationId, botId, audienceType, tags);
    return { count: recipients.length };
  }

  async create(user: RequestUser, dto: CreateCampaignDto) {
    const bot = await this.prisma.telegramBot.findFirst({
      where: { id: dto.botId, organizationId: user.organizationId },
    });
    if (!bot) throw new NotFoundException('Bot not found.');

    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.organizationId },
      include: { plan: true },
    });

    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);
    const monthCount = await this.prisma.broadcastCampaign.count({
      where: {
        organizationId: user.organizationId,
        createdAt: { gte: startOfMonth },
        status: { not: 'CANCELLED' },
      },
    });
    if (monthCount >= org.plan.maxBroadcastsPerMonth) {
      throw new BadRequestException(
        `Monthly broadcast limit (${org.plan.maxBroadcastsPerMonth}) reached for your ${org.plan.name} plan.`,
      );
    }

    const tags = (dto.audienceTags ?? []).map((t) => String(t).trim().toLowerCase()).filter(Boolean);
    const scheduledDate = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    const isFuture = scheduledDate && scheduledDate.getTime() > Date.now() + 10_000;

    const recipients = await this.resolveRecipients(
      user.organizationId,
      bot.id,
      dto.audienceType,
      tags,
    );

    if (!isFuture && recipients.length === 0) {
      throw new BadRequestException(
        'No active (unblocked) subscribers matched this audience filter yet.',
      );
    }

    const campaign = await this.prisma.$transaction(async (tx) => {
      const created = await tx.broadcastCampaign.create({
        data: {
          organizationId: user.organizationId,
          botId: bot.id,
          name: dto.name.trim(),
          messageText: dto.messageText.trim(),
          mediaUrl: dto.mediaUrl?.trim() || null,
          mediaType: dto.mediaType ?? (dto.mediaUrl ? 'PHOTO' : 'NONE'),
          buttons: (dto.buttons ?? []) as Prisma.InputJsonValue,
          audienceType: dto.audienceType,
          audienceTags: tags,
          status: isFuture ? 'SCHEDULED' : 'QUEUED',
          scheduledAt: isFuture ? scheduledDate : null,
          totalRecipients: recipients.length,
        },
        include: { bot: { select: { id: true, username: true } } },
      });

      if (!isFuture && recipients.length > 0) {
        await tx.outboxMessage.createMany({
          data: recipients.map((r) => {
            const personalizedText = created.messageText
              .replace(/\{\{first_name\}\}/gi, r.firstName || 'there')
              .replace(/\{\{username\}\}/gi, r.username ? `@${r.username}` : r.firstName || 'there');
            return {
              organizationId: user.organizationId,
              botId: bot.id,
              campaignId: created.id,
              subscriberId: r.id,
              telegramChatId: r.telegramUserId,
              payload: {
                text: personalizedText,
                mediaUrl: created.mediaUrl,
                mediaType: created.mediaType,
                buttons: created.buttons,
                campaignId: created.id,
              } as Prisma.InputJsonValue,
              status: 'PENDING',
            };
          }),
        });
      }

      return created;
    });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'BROADCAST_CREATED',
      resourceType: 'BroadcastCampaign',
      resourceId: campaign.id,
      metadata: {
        status: campaign.status,
        totalRecipients: campaign.totalRecipients,
      },
    });

    return campaign;
  }

  async cancel(user: RequestUser, campaignId: string) {
    const camp = await this.prisma.broadcastCampaign.findFirst({
      where: { id: campaignId, organizationId: user.organizationId },
    });
    if (!camp) throw new NotFoundException('Campaign not found.');

    await this.prisma.$transaction([
      this.prisma.broadcastCampaign.update({
        where: { id: camp.id },
        data: { status: 'CANCELLED' },
      }),
      this.prisma.outboxMessage.deleteMany({
        where: { campaignId: camp.id, status: 'PENDING' },
      }),
    ]);

    return { ok: true };
  }

  async remove(user: RequestUser, campaignId: string) {
    const camp = await this.prisma.broadcastCampaign.findFirst({
      where: { id: campaignId, organizationId: user.organizationId },
    });
    if (!camp) throw new NotFoundException('Campaign not found.');
    await this.prisma.broadcastCampaign.delete({ where: { id: camp.id } });
    return { ok: true };
  }
}

@ApiTags('Broadcast Campaigns')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly service: CampaignsService) {}

  @Get()
  list(@CurrentUser() user: RequestUser) {
    return this.service.list(user.organizationId);
  }

  @Get('audience-count')
  previewCount(
    @CurrentUser() user: RequestUser,
    @Query('botId') botId: string,
    @Query('audienceType') audienceType: BroadcastAudienceType,
    @Query('tags') tags?: string,
  ) {
    return this.service.previewAudienceCount(user.organizationId, botId, audienceType, tags);
  }

  @Roles('OWNER', 'ADMIN')
  @Post()
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateCampaignDto) {
    return this.service.create(user, dto);
  }

  @Roles('OWNER', 'ADMIN')
  @Post(':id/cancel')
  cancel(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.cancel(user, id);
  }

  @Roles('OWNER', 'ADMIN')
  @Delete(':id')
  remove(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.remove(user, id);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [CampaignsController],
  providers: [CampaignsService],
})
export class CampaignsModule {}
