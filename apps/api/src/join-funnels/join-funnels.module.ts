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
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JoinFunnelMode, JoinRequestStatus } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { decryptSecret } from '@botdeck/configuration';
import { PrismaService } from '../prisma/prisma.service';
import { TelegramApiService } from '../telegram/telegram.module';
import { CurrentUser, RequestUser, Roles } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { AuthModule } from '../auth/auth.module';

class CreateJoinFunnelDto {
  @IsString()
  botId: string;

  @IsString()
  chatId: string;

  @IsString()
  @MinLength(2)
  name: string;

  @IsEnum(JoinFunnelMode)
  mode: JoinFunnelMode;

  @IsString()
  @MinLength(2)
  welcomeMessage: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsString()
  approveButtonText?: string;

  @IsOptional()
  @IsString()
  ctaButtonText?: string;

  @IsOptional()
  @IsString()
  ctaButtonUrl?: string;

  @IsOptional()
  @IsArray()
  assignTags?: string[];
}

class UpdateJoinFunnelDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEnum(JoinFunnelMode)
  mode?: JoinFunnelMode;

  @IsOptional()
  @IsString()
  welcomeMessage?: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsString()
  approveButtonText?: string;

  @IsOptional()
  @IsString()
  ctaButtonText?: string;

  @IsOptional()
  @IsString()
  ctaButtonUrl?: string;

  @IsOptional()
  @IsArray()
  assignTags?: string[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Injectable()
export class JoinFunnelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telegram: TelegramApiService,
  ) {}

  listFunnels(organizationId: string) {
    return this.prisma.joinFunnel.findMany({
      where: { organizationId },
      include: {
        bot: { select: { id: true, username: true } },
        chat: { select: { id: true, title: true, type: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createFunnel(user: RequestUser, dto: CreateJoinFunnelDto) {
    const chat = await this.prisma.telegramChat.findFirst({
      where: { id: dto.chatId, botId: dto.botId, organizationId: user.organizationId },
    });
    if (!chat) {
      throw new NotFoundException('Target channel/group not found.');
    }

    return this.prisma.joinFunnel.upsert({
      where: { botId_chatId: { botId: dto.botId, chatId: dto.chatId } },
      create: {
        organizationId: user.organizationId,
        botId: dto.botId,
        chatId: dto.chatId,
        name: dto.name.trim(),
        mode: dto.mode,
        welcomeMessage: dto.welcomeMessage.trim(),
        mediaUrl: dto.mediaUrl?.trim() || null,
        approveButtonText: dto.approveButtonText?.trim() || 'Verify & Join Channel',
        ctaButtonText: dto.ctaButtonText?.trim() || null,
        ctaButtonUrl: dto.ctaButtonUrl?.trim() || null,
        assignTags: (dto.assignTags ?? []).map((t) => t.trim()).filter(Boolean),
        isActive: true,
      },
      update: {
        name: dto.name.trim(),
        mode: dto.mode,
        welcomeMessage: dto.welcomeMessage.trim(),
        mediaUrl: dto.mediaUrl?.trim() || null,
        approveButtonText: dto.approveButtonText?.trim() || 'Verify & Join Channel',
        ctaButtonText: dto.ctaButtonText?.trim() || null,
        ctaButtonUrl: dto.ctaButtonUrl?.trim() || null,
        assignTags: (dto.assignTags ?? []).map((t) => t.trim()).filter(Boolean),
        isActive: true,
      },
      include: {
        bot: { select: { id: true, username: true } },
        chat: { select: { id: true, title: true, type: true } },
      },
    });
  }

  async updateFunnel(user: RequestUser, funnelId: string, dto: UpdateJoinFunnelDto) {
    const existing = await this.prisma.joinFunnel.findFirst({
      where: { id: funnelId, organizationId: user.organizationId },
    });
    if (!existing) throw new NotFoundException('Join funnel not found.');

    return this.prisma.joinFunnel.update({
      where: { id: existing.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.mode !== undefined ? { mode: dto.mode } : {}),
        ...(dto.welcomeMessage !== undefined ? { welcomeMessage: dto.welcomeMessage.trim() } : {}),
        ...(dto.mediaUrl !== undefined ? { mediaUrl: dto.mediaUrl?.trim() || null } : {}),
        ...(dto.approveButtonText !== undefined
          ? { approveButtonText: dto.approveButtonText.trim() }
          : {}),
        ...(dto.ctaButtonText !== undefined
          ? { ctaButtonText: dto.ctaButtonText?.trim() || null }
          : {}),
        ...(dto.ctaButtonUrl !== undefined
          ? { ctaButtonUrl: dto.ctaButtonUrl?.trim() || null }
          : {}),
        ...(dto.assignTags !== undefined ? { assignTags: dto.assignTags } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async deleteFunnel(user: RequestUser, funnelId: string) {
    const existing = await this.prisma.joinFunnel.findFirst({
      where: { id: funnelId, organizationId: user.organizationId },
    });
    if (!existing) throw new NotFoundException('Join funnel not found.');
    await this.prisma.joinFunnel.delete({ where: { id: existing.id } });
    return { ok: true };
  }

  listRequests(organizationId: string, status?: JoinRequestStatus) {
    return this.prisma.joinRequestLog.findMany({
      where: {
        organizationId,
        ...(status ? { status } : {}),
      },
      include: {
        chat: { select: { title: true, type: true } },
        bot: { select: { username: true } },
        funnel: { select: { name: true, mode: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
  }

  async resolveRequest(user: RequestUser, requestId: string, action: 'APPROVE' | 'DECLINE') {
    const reqLog = await this.prisma.joinRequestLog.findFirst({
      where: { id: requestId, organizationId: user.organizationId },
      include: { bot: true, chat: true },
    });
    if (!reqLog) throw new NotFoundException('Join request not found.');
    if (reqLog.status !== 'PENDING') {
      throw new BadRequestException('Join request has already been processed.');
    }

    const token = decryptSecret(reqLog.bot.tokenEnc);
    if (action === 'APPROVE') {
      await this.telegram.approveChatJoinRequest(
        token,
        reqLog.chat.telegramChatId,
        reqLog.telegramUserId,
      );
      if (reqLog.funnelId) {
        await this.prisma.joinFunnel.update({
          where: { id: reqLog.funnelId },
          data: { totalApproved: { increment: 1 } },
        });
      }
    } else {
      await this.telegram.declineChatJoinRequest(
        token,
        reqLog.chat.telegramChatId,
        reqLog.telegramUserId,
      );
    }

    return this.prisma.joinRequestLog.update({
      where: { id: reqLog.id },
      data: {
        status: action === 'APPROVE' ? 'APPROVED' : 'DECLINED',
        resolvedAt: new Date(),
      },
    });
  }
}

@ApiTags('Join Funnels')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@Controller('join-funnels')
export class JoinFunnelsController {
  constructor(private readonly service: JoinFunnelsService) {}

  @Get()
  list(@CurrentUser() user: RequestUser) {
    return this.service.listFunnels(user.organizationId);
  }

  @Roles('OWNER', 'ADMIN')
  @Post()
  create(@CurrentUser() user: RequestUser, @Body() dto: CreateJoinFunnelDto) {
    return this.service.createFunnel(user, dto);
  }

  @Roles('OWNER', 'ADMIN')
  @Patch(':id')
  update(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateJoinFunnelDto,
  ) {
    return this.service.updateFunnel(user, id, dto);
  }

  @Roles('OWNER', 'ADMIN')
  @Delete(':id')
  remove(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.deleteFunnel(user, id);
  }

  @Get('requests')
  listRequests(
    @CurrentUser() user: RequestUser,
    @Query('status') status?: JoinRequestStatus,
  ) {
    return this.service.listRequests(user.organizationId, status);
  }

  @Post('requests/:id/approve')
  approve(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.resolveRequest(user, id, 'APPROVE');
  }

  @Post('requests/:id/decline')
  decline(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.resolveRequest(user, id, 'DECLINE');
  }
}

@Module({
  imports: [AuthModule],
  controllers: [JoinFunnelsController],
  providers: [JoinFunnelsService],
})
export class JoinFunnelsModule {}
