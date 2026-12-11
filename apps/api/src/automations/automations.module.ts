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
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FlowTriggerType, MediaType, Prisma } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { sanitizeDeepLinkPayload } from '@botdeck/validation';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUser, RequestUser, Roles } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { AuthModule } from '../auth/auth.module';

class CreateFlowDto {
  @IsString()
  botId: string;

  @IsString()
  @MinLength(2)
  name: string;

  @IsEnum(FlowTriggerType)
  triggerType: FlowTriggerType;

  @IsString()
  @MinLength(1)
  triggerValue: string;

  @IsString()
  @MinLength(1)
  responseText: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsEnum(MediaType)
  mediaType?: MediaType;

  @IsOptional()
  @IsArray()
  buttons?: unknown[];

  @IsOptional()
  @IsObject()
  steps?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  assignTags?: string[];
}

class UpdateFlowDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  triggerValue?: string;

  @IsOptional()
  @IsString()
  responseText?: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsEnum(MediaType)
  mediaType?: MediaType;

  @IsOptional()
  @IsArray()
  buttons?: unknown[];

  @IsOptional()
  @IsObject()
  steps?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  assignTags?: string[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class CreateDeepLinkDto {
  @IsString()
  botId: string;

  @IsString()
  @MinLength(2)
  name: string;

  @IsString()
  @MinLength(2)
  payload: string;

  @IsOptional()
  @IsString()
  welcomeText?: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsArray()
  assignTags?: string[];
}

class UpsertShieldDto {
  @IsString()
  botId: string;

  @IsString()
  chatId: string;

  @IsBoolean()
  isEnabled: boolean;

  @IsBoolean()
  blockLinks: boolean;

  @IsOptional()
  @IsArray()
  allowedDomains?: string[];

  @IsBoolean()
  requireHumanVerify: boolean;

  @IsOptional()
  @IsString()
  verifyPromptText?: string;

  @IsOptional()
  @IsBoolean()
  deleteServiceMessages?: boolean;
}

@Injectable()
export class AutomationsService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- BOT FLOWS ----
  listFlows(organizationId: string) {
    return this.prisma.botFlow.findMany({
      where: { organizationId },
      include: { bot: { select: { id: true, username: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createFlow(user: RequestUser, dto: CreateFlowDto) {
    const bot = await this.prisma.telegramBot.findFirst({
      where: { id: dto.botId, organizationId: user.organizationId },
    });
    if (!bot) throw new NotFoundException('Bot not found.');

    return this.prisma.botFlow.create({
      data: {
        organizationId: user.organizationId,
        botId: bot.id,
        name: dto.name.trim(),
        triggerType: dto.triggerType,
        triggerValue: dto.triggerValue.trim(),
        responseText: dto.responseText.trim(),
        mediaUrl: dto.mediaUrl?.trim() || null,
        mediaType: dto.mediaType ?? (dto.mediaUrl ? 'PHOTO' : 'NONE'),
        buttons: (dto.buttons ?? []) as Prisma.InputJsonValue,
        steps: (dto.steps ?? {}) as Prisma.InputJsonValue,
        assignTags: (dto.assignTags ?? []).map((t) => String(t).trim()).filter(Boolean),
      },
      include: { bot: { select: { id: true, username: true } } },
    });
  }

  async updateFlow(user: RequestUser, flowId: string, dto: UpdateFlowDto) {
    const flow = await this.prisma.botFlow.findFirst({
      where: { id: flowId, organizationId: user.organizationId },
    });
    if (!flow) throw new NotFoundException('Flow not found.');

    return this.prisma.botFlow.update({
      where: { id: flow.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.triggerValue !== undefined ? { triggerValue: dto.triggerValue.trim() } : {}),
        ...(dto.responseText !== undefined ? { responseText: dto.responseText.trim() } : {}),
        ...(dto.mediaUrl !== undefined ? { mediaUrl: dto.mediaUrl?.trim() || null } : {}),
        ...(dto.mediaType !== undefined ? { mediaType: dto.mediaType } : {}),
        ...(dto.buttons !== undefined ? { buttons: dto.buttons as Prisma.InputJsonValue } : {}),
        ...(dto.steps !== undefined ? { steps: dto.steps as Prisma.InputJsonValue } : {}),
        ...(dto.assignTags !== undefined ? { assignTags: dto.assignTags } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async deleteFlow(user: RequestUser, flowId: string) {
    const flow = await this.prisma.botFlow.findFirst({
      where: { id: flowId, organizationId: user.organizationId },
    });
    if (!flow) throw new NotFoundException('Flow not found.');
    await this.prisma.botFlow.delete({ where: { id: flow.id } });
    return { ok: true };
  }

  // ---- DEEP LINKS ----
  listDeepLinks(organizationId: string) {
    return this.prisma.deepLink.findMany({
      where: { organizationId },
      include: {
        bot: { select: { id: true, username: true } },
        _count: { select: { attributions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createDeepLink(user: RequestUser, dto: CreateDeepLinkDto) {
    const bot = await this.prisma.telegramBot.findFirst({
      where: { id: dto.botId, organizationId: user.organizationId },
    });
    if (!bot) throw new NotFoundException('Bot not found.');

    const payload = sanitizeDeepLinkPayload(dto.payload);
    if (!payload) {
      throw new BadRequestException('Payload must contain alphanumeric characters, dashes, or underscores.');
    }

    return this.prisma.deepLink.create({
      data: {
        organizationId: user.organizationId,
        botId: bot.id,
        name: dto.name.trim(),
        payload,
        welcomeText: dto.welcomeText?.trim() || null,
        mediaUrl: dto.mediaUrl?.trim() || null,
        assignTags: (dto.assignTags ?? []).map((t) => String(t).trim()).filter(Boolean),
      },
      include: { bot: { select: { id: true, username: true } } },
    });
  }

  async deleteDeepLink(user: RequestUser, id: string) {
    const link = await this.prisma.deepLink.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!link) throw new NotFoundException('Deep link not found.');
    await this.prisma.deepLink.delete({ where: { id: link.id } });
    return { ok: true };
  }

  // ---- GROUP SHIELD ----
  listShieldRules(organizationId: string) {
    return this.prisma.groupShieldRule.findMany({
      where: { organizationId },
      include: {
        bot: { select: { id: true, username: true } },
        chat: { select: { id: true, title: true, type: true, canDeleteMessages: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async upsertShieldRule(user: RequestUser, dto: UpsertShieldDto) {
    const chat = await this.prisma.telegramChat.findFirst({
      where: { id: dto.chatId, botId: dto.botId, organizationId: user.organizationId },
    });
    if (!chat) throw new NotFoundException('Group/Supergroup not found.');

    const domains = (dto.allowedDomains ?? []).map((d) => String(d).trim()).filter(Boolean);

    return this.prisma.groupShieldRule.upsert({
      where: { chatId: chat.id },
      create: {
        organizationId: user.organizationId,
        botId: dto.botId,
        chatId: chat.id,
        isEnabled: dto.isEnabled,
        blockLinks: dto.blockLinks,
        allowedDomains: domains,
        requireHumanVerify: dto.requireHumanVerify,
        verifyPromptText:
          dto.verifyPromptText?.trim() || 'Welcome! Tap the button below to verify you are human.',
        deleteServiceMessages: Boolean(dto.deleteServiceMessages),
      },
      update: {
        isEnabled: dto.isEnabled,
        blockLinks: dto.blockLinks,
        allowedDomains: domains,
        requireHumanVerify: dto.requireHumanVerify,
        ...(dto.verifyPromptText !== undefined
          ? { verifyPromptText: dto.verifyPromptText.trim() }
          : {}),
        ...(dto.deleteServiceMessages !== undefined
          ? { deleteServiceMessages: dto.deleteServiceMessages }
          : {}),
      },
      include: {
        bot: { select: { id: true, username: true } },
        chat: { select: { id: true, title: true, type: true } },
      },
    });
  }

  async deleteShieldRule(user: RequestUser, id: string) {
    const rule = await this.prisma.groupShieldRule.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!rule) throw new NotFoundException('Group Shield rule not found.');
    await this.prisma.groupShieldRule.delete({ where: { id: rule.id } });
    return { ok: true };
  }
}

@ApiTags('Automations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@Controller('automations')
export class AutomationsController {
  constructor(private readonly service: AutomationsService) {}

  @Get('flows')
  listFlows(@CurrentUser() user: RequestUser) {
    return this.service.listFlows(user.organizationId);
  }

  @Roles('OWNER', 'ADMIN')
  @Post('flows')
  createFlow(@CurrentUser() user: RequestUser, @Body() dto: CreateFlowDto) {
    return this.service.createFlow(user, dto);
  }

  @Roles('OWNER', 'ADMIN')
  @Patch('flows/:id')
  updateFlow(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateFlowDto,
  ) {
    return this.service.updateFlow(user, id, dto);
  }

  @Roles('OWNER', 'ADMIN')
  @Delete('flows/:id')
  deleteFlow(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.deleteFlow(user, id);
  }

  @Get('deep-links')
  listDeepLinks(@CurrentUser() user: RequestUser) {
    return this.service.listDeepLinks(user.organizationId);
  }

  @Roles('OWNER', 'ADMIN')
  @Post('deep-links')
  createDeepLink(@CurrentUser() user: RequestUser, @Body() dto: CreateDeepLinkDto) {
    return this.service.createDeepLink(user, dto);
  }

  @Roles('OWNER', 'ADMIN')
  @Delete('deep-links/:id')
  deleteDeepLink(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.deleteDeepLink(user, id);
  }

  @Get('shield')
  listShield(@CurrentUser() user: RequestUser) {
    return this.service.listShieldRules(user.organizationId);
  }

  @Roles('OWNER', 'ADMIN')
  @Post('shield')
  upsertShield(@CurrentUser() user: RequestUser, @Body() dto: UpsertShieldDto) {
    return this.service.upsertShieldRule(user, dto);
  }

  @Roles('OWNER', 'ADMIN')
  @Delete('shield/:id')
  deleteShield(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.deleteShieldRule(user, id);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [AutomationsController],
  providers: [AutomationsService],
})
export class AutomationsModule {}
