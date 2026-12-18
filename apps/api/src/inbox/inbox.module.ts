import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { ConversationChannel, ConversationStatus, MediaType } from '@prisma/client';
import { IsArray, IsBoolean, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { decryptSecret } from '@botdeck/configuration';
import { PrismaService } from '../prisma/prisma.service';
import { TelegramApiService } from '../telegram/telegram.module';
import { CurrentUser, RequestUser } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { AuthModule } from '../auth/auth.module';

const WS_ALLOWED_ORIGINS = (process.env.CORS_ORIGINS || 'https://botdeck.emperorsmartsolutions.com')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

@WebSocketGateway({
  cors: {
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin || WS_ALLOWED_ORIGINS.includes(origin) || WS_ALLOWED_ORIGINS.includes('*')) {
        callback(null, true);
      } else {
        callback(new Error('Origin not permitted by BotDeck WebSocket CORS policy'));
      }
    },
    credentials: true,
  },
  path: '/socket.io',
})
export class InboxGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(InboxGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ||
        (client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '');

      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<{
        sub: string;
        sid: string;
        orgId: string;
      }>(token, { secret: process.env.JWT_ACCESS_SECRET });

      const session = await this.prisma.userSession.findUnique({
        where: { id: payload.sid },
        include: { user: { include: { organization: true } } },
      });

      const org = session?.user?.organization;
      if (
        !session ||
        session.revokedAt ||
        session.expiresAt <= new Date() ||
        session.userId !== payload.sub ||
        !session.user.isActive ||
        !org ||
        org.isSuspended ||
        (!session.user.isSuperAdmin && org.planExpiresAt !== null && org.planExpiresAt <= new Date())
      ) {
        client.disconnect(true);
        return;
      }

      const orgRoom = `org:${session.user.organizationId}`;
      await client.join(orgRoom);
      client.data.organizationId = session.user.organizationId;
      client.data.userId = session.user.id;
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: Socket) {
    // Cleanup handled automatically by Socket.IO rooms
  }

  emitNewMessage(organizationId: string, payload: Record<string, unknown>) {
    if (!this.server) return;
    this.server.to(`org:${organizationId}`).emit('inbox:message', payload);
  }

  emitConversationUpdate(organizationId: string, payload: Record<string, unknown>) {
    if (!this.server) return;
    this.server.to(`org:${organizationId}`).emit('inbox:conversation_updated', payload);
  }
}

class SendReplyDto {
  @IsOptional()
  @IsString()
  text?: string;

  @IsOptional()
  @IsString()
  mediaUrl?: string;

  @IsOptional()
  @IsEnum(MediaType)
  mediaType?: MediaType;
}

class ToggleAiDto {
  @IsBoolean()
  aiPaused: boolean;
}

class UpdateStatusDto {
  @IsEnum(ConversationStatus)
  status: ConversationStatus;
}

class UpdateTagsDto {
  @IsArray()
  tags: string[];
}

class AddNoteDto {
  @IsString()
  @MinLength(1)
  content: string;
}

@Injectable()
export class InboxService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telegram: TelegramApiService,
    private readonly gateway: InboxGateway,
  ) {}

  async listConversations(
    organizationId: string,
    query: {
      botId?: string;
      channelType?: ConversationChannel;
      status?: ConversationStatus;
      search?: string;
    },
  ) {
    const search = query.search?.trim();
    return this.prisma.conversation.findMany({
      where: {
        organizationId,
        ...(query.botId ? { botId: query.botId } : {}),
        ...(query.channelType ? { channelType: query.channelType } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(search
          ? {
              subscriber: {
                OR: [
                  { firstName: { contains: search, mode: 'insensitive' } },
                  { lastName: { contains: search, mode: 'insensitive' } },
                  { username: { contains: search, mode: 'insensitive' } },
                  { telegramUserId: { contains: search } },
                ],
              },
            }
          : {}),
      },
      include: {
        bot: { select: { id: true, username: true, firstName: true } },
        subscriber: {
          include: {
            vipSubscriptions: {
              where: { status: 'ACTIVE' },
              select: { id: true, expiresAt: true, vipPlan: { select: { name: true } } },
              take: 3,
            },
          },
        },
      },
      orderBy: { lastMessageAt: 'desc' },
      take: 100,
    });
  }

  async getConversationDetail(organizationId: string, conversationId: string) {
    const conv = await this.prisma.conversation.findFirst({
      where: { id: conversationId, organizationId },
      include: {
        bot: { select: { id: true, username: true, firstName: true } },
        subscriber: {
          include: {
            vipSubscriptions: {
              include: { vipPlan: { select: { name: true, priceInr: true } } },
              orderBy: { createdAt: 'desc' },
              take: 10,
            },
            notes: {
              include: { author: { select: { id: true, fullName: true, email: true } } },
              orderBy: { createdAt: 'desc' },
              take: 30,
            },
          },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 150,
        },
      },
    });

    if (!conv) throw new NotFoundException('Conversation not found.');

    if (conv.unreadCount > 0) {
      await this.prisma.conversation.update({
        where: { id: conv.id },
        data: { unreadCount: 0 },
      });
      conv.unreadCount = 0;
    }

    return conv;
  }

  async sendReply(user: RequestUser, conversationId: string, dto: SendReplyDto) {
    const conv = await this.prisma.conversation.findFirst({
      where: { id: conversationId, organizationId: user.organizationId },
      include: { bot: true, subscriber: true },
    });
    if (!conv) throw new NotFoundException('Conversation not found.');

    const text = dto.text?.trim() || '';
    const mediaUrl = dto.mediaUrl?.trim() || null;
    const mediaType: MediaType = dto.mediaType ?? (mediaUrl ? 'PHOTO' : 'NONE');

    if (!text && !mediaUrl) {
      throw new BadRequestException('Provide a message text or media URL.');
    }

    const token = decryptSecret(conv.bot.tokenEnc);
    const bizId = conv.businessConnectionId ?? undefined;

    let tgResp: { message_id: number };
    if (mediaUrl && mediaType === 'PHOTO') {
      tgResp = await this.telegram.sendPhoto(token, {
        chat_id: conv.subscriber.telegramUserId,
        photo: mediaUrl,
        caption: text || undefined,
        business_connection_id: bizId,
      });
    } else if (mediaUrl && mediaType === 'DOCUMENT') {
      tgResp = await this.telegram.sendDocument(token, {
        chat_id: conv.subscriber.telegramUserId,
        document: mediaUrl,
        caption: text || undefined,
        business_connection_id: bizId,
      });
    } else {
      tgResp = await this.telegram.sendMessage(token, {
        chat_id: conv.subscriber.telegramUserId,
        text,
        business_connection_id: bizId,
      });
    }

    const message = await this.prisma.message.create({
      data: {
        organizationId: user.organizationId,
        conversationId: conv.id,
        direction: 'OUTBOUND',
        senderType: 'AGENT',
        senderUserId: user.id,
        telegramMessageId: String(tgResp.message_id),
        text: text || null,
        mediaUrl,
        mediaType,
      },
    });

    // Human agent takeover automatically pauses AI on this thread
    const updatedConv = await this.prisma.conversation.update({
      where: { id: conv.id },
      data: {
        aiPaused: true,
        unreadCount: 0,
        lastMessagePreview: (text || `[${mediaType}]`).slice(0, 140),
        lastMessageAt: new Date(),
      },
    });

    this.gateway.emitNewMessage(user.organizationId, {
      conversationId: conv.id,
      organizationId: user.organizationId,
      message,
      conversation: {
        id: updatedConv.id,
        unreadCount: updatedConv.unreadCount,
        lastMessagePreview: updatedConv.lastMessagePreview,
        lastMessageAt: updatedConv.lastMessageAt,
        aiPaused: updatedConv.aiPaused,
        channelType: updatedConv.channelType,
      },
    });

    return message;
  }

  async toggleAiPause(user: RequestUser, conversationId: string, aiPaused: boolean) {
    const conv = await this.prisma.conversation.findFirst({
      where: { id: conversationId, organizationId: user.organizationId },
    });
    if (!conv) throw new NotFoundException('Conversation not found.');

    const updated = await this.prisma.conversation.update({
      where: { id: conv.id },
      data: { aiPaused },
    });

    this.gateway.emitConversationUpdate(user.organizationId, {
      conversationId: conv.id,
      aiPaused: updated.aiPaused,
      status: updated.status,
    });
    return updated;
  }

  async updateStatus(user: RequestUser, conversationId: string, status: ConversationStatus) {
    const conv = await this.prisma.conversation.findFirst({
      where: { id: conversationId, organizationId: user.organizationId },
    });
    if (!conv) throw new NotFoundException('Conversation not found.');
    return this.prisma.conversation.update({ where: { id: conv.id }, data: { status } });
  }

  async updateSubscriberTags(user: RequestUser, subscriberId: string, tags: string[]) {
    const sub = await this.prisma.telegramSubscriber.findFirst({
      where: { id: subscriberId, organizationId: user.organizationId },
    });
    if (!sub) throw new NotFoundException('Subscriber not found.');

    const cleaned = Array.from(
      new Set(tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)),
    );
    return this.prisma.telegramSubscriber.update({
      where: { id: sub.id },
      data: { tags: cleaned },
    });
  }

  async addSubscriberNote(user: RequestUser, subscriberId: string, content: string) {
    const sub = await this.prisma.telegramSubscriber.findFirst({
      where: { id: subscriberId, organizationId: user.organizationId },
    });
    if (!sub) throw new NotFoundException('Subscriber not found.');

    return this.prisma.subscriberNote.create({
      data: {
        organizationId: user.organizationId,
        subscriberId: sub.id,
        authorId: user.id,
        content: content.trim(),
      },
      include: { author: { select: { id: true, fullName: true, email: true } } },
    });
  }

  async listSubscribers(
    organizationId: string,
    query: { botId?: string; tag?: string; search?: string },
  ) {
    const search = query.search?.trim();
    return this.prisma.telegramSubscriber.findMany({
      where: {
        organizationId,
        ...(query.botId ? { botId: query.botId } : {}),
        ...(query.tag ? { tags: { has: query.tag } } : {}),
        ...(search
          ? {
              OR: [
                { firstName: { contains: search, mode: 'insensitive' } },
                { username: { contains: search, mode: 'insensitive' } },
                { telegramUserId: { contains: search } },
              ],
            }
          : {}),
      },
      include: { bot: { select: { id: true, username: true } } },
      orderBy: { lastInteractionAt: 'desc' },
      take: 200,
    });
  }
}

@ApiTags('Shared Team Inbox')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('inbox')
export class InboxController {
  constructor(private readonly service: InboxService) {}

  @Get('conversations')
  listConversations(
    @CurrentUser() user: RequestUser,
    @Query('botId') botId?: string,
    @Query('channelType') channelType?: ConversationChannel,
    @Query('status') status?: ConversationStatus,
    @Query('search') search?: string,
  ) {
    return this.service.listConversations(user.organizationId, {
      botId,
      channelType,
      status,
      search,
    });
  }

  @Get('conversations/:id')
  getDetail(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.getConversationDetail(user.organizationId, id);
  }

  @Post('conversations/:id/messages')
  sendReply(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: SendReplyDto,
  ) {
    return this.service.sendReply(user, id, dto);
  }

  @Patch('conversations/:id/ai')
  toggleAi(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: ToggleAiDto,
  ) {
    return this.service.toggleAiPause(user, id, dto.aiPaused);
  }

  @Patch('conversations/:id/status')
  updateStatus(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
  ) {
    return this.service.updateStatus(user, id, dto.status);
  }

  @Patch('subscribers/:id/tags')
  updateTags(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateTagsDto,
  ) {
    return this.service.updateSubscriberTags(user, id, dto.tags);
  }

  @Post('subscribers/:id/notes')
  addNote(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: AddNoteDto,
  ) {
    return this.service.addSubscriberNote(user, id, dto.content);
  }

  @Get('subscribers')
  listSubscribers(
    @CurrentUser() user: RequestUser,
    @Query('botId') botId?: string,
    @Query('tag') tag?: string,
    @Query('search') search?: string,
  ) {
    return this.service.listSubscribers(user.organizationId, { botId, tag, search });
  }
}

@Module({
  imports: [AuthModule],
  controllers: [InboxController],
  providers: [InboxGateway, InboxService],
  exports: [InboxGateway, InboxService],
})
export class InboxModule {}
