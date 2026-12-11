import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  decryptSecret,
  encryptSecret,
  generateTelegramWebhookSecret,
  getPublicBaseUrl,
} from '@botdeck/configuration';
import { PrismaService } from '../prisma/prisma.service';
import { TelegramApiError, TelegramApiService } from '../telegram/telegram.module';
import { AuditService } from '../common/audit.module';
import { RequestUser } from '../common/decorators/auth.decorators';

@Injectable()
export class BotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly telegram: TelegramApiService,
    private readonly audit: AuditService,
  ) {}

  async listBots(organizationId: string) {
    const bots = await this.prisma.telegramBot.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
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
        _count: {
          select: {
            subscribers: true,
            chats: true,
            vipPlans: true,
            businessConnections: true,
          },
        },
      },
    });
    return bots;
  }

  async connectBot(user: RequestUser, rawToken: string) {
    const botToken = rawToken.trim();
    if (!/^\d{6,15}:[A-Za-z0-9_-]{25,}$/.test(botToken)) {
      throw new BadRequestException(
        'Invalid @BotFather token format. Expected format: 123456789:AAH...',
      );
    }

    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.organizationId },
      include: { plan: true, _count: { select: { bots: true } } },
    });

    if (org._count.bots >= org.plan.maxBots) {
      throw new BadRequestException(
        `Your ${org.plan.name} plan supports up to ${org.plan.maxBots} bots. Upgrade in Billing to connect more.`,
      );
    }

    // 1. Live validation via Telegram getMe
    let me;
    try {
      me = await this.telegram.getMe(botToken);
    } catch (err) {
      const msg =
        err instanceof TelegramApiError
          ? err.description
          : 'Could not reach Telegram API to verify bot token.';
      throw new BadRequestException(`Telegram rejected this token: ${msg}`);
    }

    if (!me.is_bot || !me.username) {
      throw new BadRequestException('Provided token does not belong to a valid Telegram bot.');
    }

    const telegramBotId = String(me.id);
    const existing = await this.prisma.telegramBot.findUnique({ where: { telegramBotId } });
    if (existing && existing.organizationId !== user.organizationId) {
      throw new ConflictException('This Telegram bot is already connected to another workspace.');
    }

    const tokenEnc = encryptSecret(botToken);
    const webhookSecret = generateTelegramWebhookSecret();
    const webhookSecretEnc = encryptSecret(webhookSecret);
    const baseUrl = getPublicBaseUrl();

    // Upsert bot first so we have stable bot.id for webhook URL
    const bot = existing
      ? await this.prisma.telegramBot.update({
          where: { id: existing.id },
          data: {
            username: me.username,
            firstName: me.first_name,
            tokenEnc,
            webhookSecretEnc,
            isActive: true,
          },
        })
      : await this.prisma.telegramBot.create({
          data: {
            organizationId: user.organizationId,
            telegramBotId,
            username: me.username,
            firstName: me.first_name,
            tokenEnc,
            webhookSecretEnc,
            webhookUrl: '',
            webhookStatus: 'ACTIVE',
          },
        });

    const webhookUrl = `${baseUrl}/api/v1/webhooks/telegram/${bot.id}`;

    let webhookStatus: 'ACTIVE' | 'ERROR' = 'ACTIVE';
    let webhookLastError: string | null = null;

    try {
      await this.telegram.setWebhook(botToken, webhookUrl, webhookSecret);
    } catch (err) {
      webhookStatus = 'ERROR';
      webhookLastError = err instanceof Error ? err.message : 'Failed to register webhook';
    }

    const updated = await this.prisma.telegramBot.update({
      where: { id: bot.id },
      data: { webhookUrl, webhookStatus, webhookLastError },
      select: {
        id: true,
        telegramBotId: true,
        username: true,
        firstName: true,
        webhookUrl: true,
        webhookStatus: true,
        webhookLastError: true,
        isActive: true,
        createdAt: true,
      },
    });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'BOT_CONNECTED',
      resourceType: 'TelegramBot',
      resourceId: bot.id,
      metadata: { username: me.username, webhookStatus },
    });

    return updated;
  }

  async resyncWebhook(user: RequestUser, botId: string) {
    const bot = await this.prisma.telegramBot.findFirst({
      where: { id: botId, organizationId: user.organizationId },
    });
    if (!bot) {
      throw new NotFoundException('Bot not found.');
    }

    const token = decryptSecret(bot.tokenEnc);
    const secret = generateTelegramWebhookSecret();
    const webhookUrl = `${getPublicBaseUrl()}/api/v1/webhooks/telegram/${bot.id}`;

    try {
      await this.telegram.setWebhook(token, webhookUrl, secret);
      return this.prisma.telegramBot.update({
        where: { id: bot.id },
        data: {
          webhookSecretEnc: encryptSecret(secret),
          webhookUrl,
          webhookStatus: 'ACTIVE',
          webhookLastError: null,
        },
        select: {
          id: true,
          username: true,
          webhookUrl: true,
          webhookStatus: true,
          webhookLastError: true,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Webhook registration failed';
      await this.prisma.telegramBot.update({
        where: { id: bot.id },
        data: { webhookStatus: 'ERROR', webhookLastError: msg },
      });
      throw new BadRequestException(msg);
    }
  }

  async disconnectBot(user: RequestUser, botId: string) {
    const bot = await this.prisma.telegramBot.findFirst({
      where: { id: botId, organizationId: user.organizationId },
    });
    if (!bot) {
      throw new NotFoundException('Bot not found.');
    }

    try {
      const token = decryptSecret(bot.tokenEnc);
      await this.telegram.deleteWebhook(token);
    } catch {
      // Best-effort Telegram webhook removal
    }

    await this.prisma.telegramBot.delete({ where: { id: bot.id } });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'BOT_DISCONNECTED',
      resourceType: 'TelegramBot',
      resourceId: bot.id,
      metadata: { username: bot.username },
    });

    return { ok: true };
  }

  async listChats(organizationId: string, botId?: string) {
    return this.prisma.telegramChat.findMany({
      where: {
        organizationId,
        ...(botId ? { botId } : {}),
      },
      include: {
        bot: { select: { id: true, username: true, firstName: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async verifyAndRegisterChat(
    user: RequestUser,
    dto: { botId: string; chatIdentifier: string },
  ) {
    const bot = await this.prisma.telegramBot.findFirst({
      where: { id: dto.botId, organizationId: user.organizationId },
    });
    if (!bot) {
      throw new NotFoundException('Bot not found.');
    }

    const token = decryptSecret(bot.tokenEnc);
    let chatInfo: { id: number; title?: string; username?: string; type: string };
    try {
      chatInfo = await this.telegram.call(token, 'getChat', {
        chat_id: dto.chatIdentifier.trim(),
      });
    } catch (err) {
      const msg = err instanceof TelegramApiError ? err.description : 'Chat lookup failed';
      throw new BadRequestException(
        `Could not inspect chat "${dto.chatIdentifier}": ${msg}. Ensure the bot is added as Admin.`,
      );
    }

    const member = await this.telegram.getChatMember(token, chatInfo.id, bot.telegramBotId);
    let memberCount = 0;
    try {
      memberCount = await this.telegram.getChatMemberCount(token, chatInfo.id);
    } catch {
      memberCount = 0;
    }

    const chatType =
      chatInfo.type === 'channel'
        ? 'CHANNEL'
        : chatInfo.type === 'supergroup'
          ? 'SUPERGROUP'
          : 'GROUP';

    const status =
      member.status === 'administrator' || member.status === 'creator'
        ? 'ADMINISTRATOR'
        : member.status === 'member'
          ? 'MEMBER'
          : member.status === 'kicked'
            ? 'KICKED'
            : 'LEFT';

    return this.prisma.telegramChat.upsert({
      where: {
        botId_telegramChatId: {
          botId: bot.id,
          telegramChatId: String(chatInfo.id),
        },
      },
      create: {
        organizationId: user.organizationId,
        botId: bot.id,
        telegramChatId: String(chatInfo.id),
        title: chatInfo.title || chatInfo.username || String(chatInfo.id),
        username: chatInfo.username ?? null,
        type: chatType,
        botStatus: status,
        canInviteUsers: Boolean(member.can_invite_users || member.status === 'creator'),
        canRestrictMembers: Boolean(member.can_restrict_members || member.status === 'creator'),
        canDeleteMessages: Boolean(member.can_delete_messages || member.status === 'creator'),
        memberCount,
      },
      update: {
        title: chatInfo.title || chatInfo.username || String(chatInfo.id),
        username: chatInfo.username ?? null,
        type: chatType,
        botStatus: status,
        canInviteUsers: Boolean(member.can_invite_users || member.status === 'creator'),
        canRestrictMembers: Boolean(member.can_restrict_members || member.status === 'creator'),
        canDeleteMessages: Boolean(member.can_delete_messages || member.status === 'creator'),
        memberCount,
      },
    });
  }

  async refreshChatPermissions(user: RequestUser, chatId: string) {
    const chat = await this.prisma.telegramChat.findFirst({
      where: { id: chatId, organizationId: user.organizationId },
      include: { bot: true },
    });
    if (!chat) {
      throw new NotFoundException('Chat not found.');
    }
    return this.verifyAndRegisterChat(user, {
      botId: chat.botId,
      chatIdentifier: chat.telegramChatId,
    });
  }
}
