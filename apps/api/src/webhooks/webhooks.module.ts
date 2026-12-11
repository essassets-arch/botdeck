import {
  Controller,
  Headers,
  HttpCode,
  Injectable,
  Logger,
  Module,
  Param,
  Post,
  Body,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BotFlow, MediaType } from '@prisma/client';
import * as crypto from 'crypto';
import {
  decryptSecret,
  getPublicBaseUrl,
  sha256Hex,
  verifyTelegramWebhookSecret,
} from '@botdeck/configuration';
import { extractUrlsFromText, isAllowedLink } from '@botdeck/validation';
import { InlineButtonDef, FlowStepDef } from '@botdeck/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { TelegramApiService, TelegramInlineButton, TelegramReplyMarkup } from '../telegram/telegram.module';
import { AiAgentModule, AiAgentService } from '../ai-agent/ai-agent.module';
import { InboxGateway, InboxModule } from '../inbox/inbox.module';
import { AuditService } from '../common/audit.module';
import { Public } from '../common/decorators/auth.decorators';

interface TgUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

interface TgChat {
  id: number;
  type: 'private' | 'group' | 'supergroup' | 'channel';
  title?: string;
  username?: string;
}

interface TgContact {
  phone_number: string;
  first_name: string;
  last_name?: string;
  user_id?: number;
}

interface TgMessage {
  message_id: number;
  from?: TgUser;
  chat: TgChat;
  text?: string;
  caption?: string;
  contact?: TgContact;
  business_connection_id?: string;
  new_chat_members?: TgUser[];
  left_chat_member?: TgUser;
}

interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  edited_message?: TgMessage;
  business_message?: TgMessage;
  callback_query?: {
    id: string;
    from: TgUser;
    message?: TgMessage;
    data?: string;
  };
  chat_join_request?: {
    chat: TgChat;
    from: TgUser;
    user_chat_id: number;
    date: number;
  };
  my_chat_member?: {
    chat: TgChat;
    new_chat_member: {
      status: string;
      can_invite_users?: boolean;
      can_restrict_members?: boolean;
      can_delete_messages?: boolean;
    };
  };
  chat_member?: {
    chat: TgChat;
    new_chat_member: {
      user: TgUser;
      status: string;
    };
    invite_link?: { invite_link: string };
  };
  business_connection?: {
    id: string;
    user: TgUser;
    user_chat_id: number;
    can_reply: boolean;
    is_enabled: boolean;
  };
}

function personalizeTemplate(
  text: string,
  user?: { first_name?: string | null; firstName?: string | null; username?: string | null },
  channelTitle?: string,
): string {
  const firstName = user?.first_name || user?.firstName || 'there';
  const username = user?.username ? `@${user.username}` : firstName;
  let out = text
    .replace(/\{\{first_name\}\}/gi, firstName)
    .replace(/\{\{username\}\}/gi, username);
  if (channelTitle) {
    out = out.replace(/\{\{channel\}\}/gi, channelTitle);
  }
  return out;
}

function buildReplyMarkup(buttons: unknown): TelegramReplyMarkup | undefined {
  if (!Array.isArray(buttons) || buttons.length === 0) return undefined;
  const rows: TelegramInlineButton[][] = [];

  for (const row of buttons) {
    if (Array.isArray(row)) {
      const mapped = (row as InlineButtonDef[])
        .filter((b) => b && b.text && b.value)
        .map((b) =>
          b.type === 'URL'
            ? { text: b.text, url: b.value }
            : { text: b.text, callback_data: b.value.slice(0, 64) },
        );
      if (mapped.length > 0) rows.push(mapped);
    } else if (row && typeof row === 'object') {
      const b = row as InlineButtonDef;
      if (b.text && b.value) {
        rows.push([
          b.type === 'URL'
            ? { text: b.text, url: b.value }
            : { text: b.text, callback_data: b.value.slice(0, 64) },
        ]);
      }
    }
  }

  return rows.length > 0 ? { inline_keyboard: rows } : undefined;
}

@Injectable()
export class TelegramWebhookService {
  private readonly logger = new Logger(TelegramWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly telegram: TelegramApiService,
    private readonly aiAgent: AiAgentService,
    private readonly inboxGateway: InboxGateway,
    private readonly audit: AuditService,
  ) {}

  async handleUpdate(botId: string, secretHeader: string | undefined, update: TgUpdate) {
    const bot = await this.prisma.telegramBot.findUnique({
      where: { id: botId },
      include: { organization: true },
    });

    if (!bot) {
      throw new UnauthorizedException('Unknown bot webhook target.');
    }

    const expectedSecret = decryptSecret(bot.webhookSecretEnc);
    if (!verifyTelegramWebhookSecret(secretHeader, expectedSecret)) {
      throw new UnauthorizedException('Invalid Telegram webhook secret token.');
    }

    // Strict tenant suspension, active plan expiry & active bot gate
    const planExpired =
      bot.organization.planExpiresAt !== null && bot.organization.planExpiresAt <= new Date();
    if (!bot.isActive || bot.organization.isSuspended || planExpired) {
      return { ok: true, skipped: planExpired ? 'subscription_expired' : 'suspended_or_inactive' };
    }

    const botToken = decryptSecret(bot.tokenEnc);

    await this.prisma.telegramBot
      .update({ where: { id: bot.id }, data: { lastUpdateAt: new Date() } })
      .catch(() => {});

    try {
      if (update.my_chat_member) {
        await this.handleMyChatMember(bot, botToken, update.my_chat_member);
      } else if (update.chat_member) {
        await this.handleChatMember(bot, update.chat_member);
      } else if (update.chat_join_request) {
        await this.handleJoinRequest(bot, botToken, update.chat_join_request);
      } else if (update.business_connection) {
        await this.handleBusinessConnection(bot, update.business_connection);
      } else if (update.callback_query) {
        await this.handleCallbackQuery(bot, botToken, update.callback_query);
      } else if (update.business_message) {
        await this.handlePrivateOrBusinessMessage(bot, botToken, update.business_message, true);
      } else if (update.message || update.edited_message) {
        const msg = (update.message || update.edited_message)!;
        if (msg.chat.type === 'private') {
          await this.handlePrivateOrBusinessMessage(bot, botToken, msg, false);
        } else if (msg.chat.type === 'group' || msg.chat.type === 'supergroup') {
          await this.handleGroupMessage(bot, botToken, msg);
        }
      }
    } catch (err) {
      this.logger.error(
        `Webhook processing error for bot ${bot.username}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }

    return { ok: true };
  }

  private async handleMyChatMember(
    bot: { id: string; organizationId: string },
    botToken: string,
    payload: NonNullable<TgUpdate['my_chat_member']>,
  ) {
    if (payload.chat.type === 'private') return;

    const chatType =
      payload.chat.type === 'channel'
        ? 'CHANNEL'
        : payload.chat.type === 'supergroup'
          ? 'SUPERGROUP'
          : 'GROUP';

    const rawStatus = payload.new_chat_member.status;
    const status =
      rawStatus === 'administrator' || rawStatus === 'creator'
        ? 'ADMINISTRATOR'
        : rawStatus === 'member'
          ? 'MEMBER'
          : rawStatus === 'kicked'
            ? 'KICKED'
            : 'LEFT';

    let memberCount = 0;
    if (status === 'ADMINISTRATOR' || status === 'MEMBER') {
      try {
        memberCount = await this.telegram.getChatMemberCount(botToken, payload.chat.id);
      } catch {
        memberCount = 0;
      }
    }

    await this.prisma.telegramChat.upsert({
      where: {
        botId_telegramChatId: {
          botId: bot.id,
          telegramChatId: String(payload.chat.id),
        },
      },
      create: {
        organizationId: bot.organizationId,
        botId: bot.id,
        telegramChatId: String(payload.chat.id),
        title: payload.chat.title || payload.chat.username || String(payload.chat.id),
        username: payload.chat.username ?? null,
        type: chatType,
        botStatus: status,
        canInviteUsers: Boolean(payload.new_chat_member.can_invite_users || rawStatus === 'creator'),
        canRestrictMembers: Boolean(
          payload.new_chat_member.can_restrict_members || rawStatus === 'creator',
        ),
        canDeleteMessages: Boolean(
          payload.new_chat_member.can_delete_messages || rawStatus === 'creator',
        ),
        memberCount,
      },
      update: {
        title: payload.chat.title || payload.chat.username || String(payload.chat.id),
        username: payload.chat.username ?? null,
        type: chatType,
        botStatus: status,
        canInviteUsers: Boolean(payload.new_chat_member.can_invite_users || rawStatus === 'creator'),
        canRestrictMembers: Boolean(
          payload.new_chat_member.can_restrict_members || rawStatus === 'creator',
        ),
        canDeleteMessages: Boolean(
          payload.new_chat_member.can_delete_messages || rawStatus === 'creator',
        ),
        memberCount,
      },
    });
  }

  private async handleChatMember(
    bot: { id: string; organizationId: string },
    payload: NonNullable<TgUpdate['chat_member']>,
  ) {
    if (payload.new_chat_member.status !== 'member') return;
    const tgUserId = String(payload.new_chat_member.user.id);

    // Match VIP subscription by invite link or telegramUserId
    const inviteUrl = payload.invite_link?.invite_link;
    if (inviteUrl) {
      await this.prisma.vipSubscription.updateMany({
        where: {
          organizationId: bot.organizationId,
          inviteLink: inviteUrl,
          status: 'ACTIVE',
        },
        data: {
          telegramUserId: tgUserId,
          telegramUsername: payload.new_chat_member.user.username ?? undefined,
          joinedAt: new Date(),
        },
      });
    }
  }

  private async handleJoinRequest(
    bot: { id: string; organizationId: string },
    botToken: string,
    req: NonNullable<TgUpdate['chat_join_request']>,
  ) {
    const chat = await this.prisma.telegramChat.upsert({
      where: {
        botId_telegramChatId: {
          botId: bot.id,
          telegramChatId: String(req.chat.id),
        },
      },
      create: {
        organizationId: bot.organizationId,
        botId: bot.id,
        telegramChatId: String(req.chat.id),
        title: req.chat.title || String(req.chat.id),
        username: req.chat.username ?? null,
        type: req.chat.type === 'channel' ? 'CHANNEL' : 'SUPERGROUP',
        botStatus: 'ADMINISTRATOR',
      },
      update: {},
    });

    const funnel = await this.prisma.joinFunnel.findFirst({
      where: { botId: bot.id, chatId: chat.id, isActive: true },
    });

    const subscriber = await this.upsertSubscriber(bot, req.from, funnel?.assignTags);

    const logEntry = await this.prisma.joinRequestLog.create({
      data: {
        organizationId: bot.organizationId,
        funnelId: funnel?.id ?? null,
        botId: bot.id,
        chatId: chat.id,
        telegramUserId: String(req.from.id),
        username: req.from.username ?? null,
        firstName: req.from.first_name ?? null,
        status: 'PENDING',
      },
    });

    if (!funnel) {
      await this.audit.notify({
        organizationId: bot.organizationId,
        title: 'New Join Request',
        body: `${req.from.first_name || req.from.username || req.from.id} requested to join ${chat.title}.`,
        type: 'JOIN_REQUEST',
        link: '/join-funnels',
      });
      return;
    }

    await this.prisma.joinFunnel.update({
      where: { id: funnel.id },
      data: { totalRequests: { increment: 1 } },
    });

    const inlineRows: TelegramInlineButton[][] = [];
    if (funnel.mode === 'BUTTON_APPROVE') {
      inlineRows.push([
        {
          text: funnel.approveButtonText || 'Verify & Join Channel',
          callback_data: `jf_approve:${logEntry.id}`,
        },
      ]);
    }
    if (funnel.ctaButtonText && funnel.ctaButtonUrl) {
      inlineRows.push([{ text: funnel.ctaButtonText, url: funnel.ctaButtonUrl }]);
    }

    const markup = inlineRows.length > 0 ? { inline_keyboard: inlineRows } : undefined;
    const personalizedText = funnel.welcomeMessage
      .replace(/\{\{first_name\}\}/gi, req.from.first_name || 'there')
      .replace(/\{\{channel\}\}/gi, chat.title);

    let dmDelivered = false;
    try {
      if (funnel.mediaUrl) {
        await this.telegram.sendPhoto(botToken, {
          chat_id: req.user_chat_id || req.from.id,
          photo: funnel.mediaUrl,
          caption: personalizedText,
          reply_markup: markup,
        });
      } else {
        await this.telegram.sendMessage(botToken, {
          chat_id: req.user_chat_id || req.from.id,
          text: personalizedText,
          reply_markup: markup,
        });
      }
      dmDelivered = true;
    } catch {
      dmDelivered = false;
    }

    if (funnel.mode === 'AUTO_APPROVE') {
      try {
        await this.telegram.approveChatJoinRequest(botToken, req.chat.id, req.from.id);
        await this.prisma.joinRequestLog.update({
          where: { id: logEntry.id },
          data: { status: 'APPROVED', dmDelivered, resolvedAt: new Date() },
        });
        await this.prisma.joinFunnel.update({
          where: { id: funnel.id },
          data: { totalApproved: { increment: 1 } },
        });
      } catch {
        await this.prisma.joinRequestLog.update({
          where: { id: logEntry.id },
          data: { dmDelivered },
        });
      }
    } else {
      await this.prisma.joinRequestLog.update({
        where: { id: logEntry.id },
        data: { dmDelivered },
      });
    }

    // Also record in Inbox conversation so team sees lead captured in real time
    const conv = await this.upsertConversation(bot, subscriber.id, 'BOT_DM', null);
    const outText = `[Join Funnel: ${funnel.name}] ${personalizedText}`;
    await this.saveOutboundRecord(bot.organizationId, conv.id, 'BOT_FLOW', outText);
  }

  private async handleBusinessConnection(
    bot: { id: string; organizationId: string },
    conn: NonNullable<TgUpdate['business_connection']>,
  ) {
    await this.prisma.telegramBusinessConnection.upsert({
      where: { connectionId: conn.id },
      create: {
        organizationId: bot.organizationId,
        botId: bot.id,
        connectionId: conn.id,
        telegramUserId: String(conn.user.id),
        userChatId: String(conn.user_chat_id),
        username: conn.user.username ?? null,
        firstName: conn.user.first_name ?? null,
        canReply: conn.can_reply,
        isEnabled: conn.is_enabled,
      },
      update: {
        username: conn.user.username ?? null,
        firstName: conn.user.first_name ?? null,
        canReply: conn.can_reply,
        isEnabled: conn.is_enabled,
      },
    });
  }

  private async handleCallbackQuery(
    bot: { id: string; organizationId: string; username: string },
    botToken: string,
    cq: NonNullable<TgUpdate['callback_query']>,
  ) {
    const data = cq.data || '';

    // 1. Join Funnel Button Approve
    if (data.startsWith('jf_approve:')) {
      const logId = data.slice('jf_approve:'.length);
      const log = await this.prisma.joinRequestLog.findFirst({
        where: { id: logId, botId: bot.id },
        include: { chat: true },
      });
      if (!log || log.status !== 'PENDING') {
        await this.telegram.answerCallbackQuery(botToken, cq.id, 'Already processed.');
        return;
      }
      try {
        await this.telegram.approveChatJoinRequest(botToken, log.chat.telegramChatId, cq.from.id);
        await this.prisma.joinRequestLog.update({
          where: { id: log.id },
          data: { status: 'APPROVED', resolvedAt: new Date() },
        });
        if (log.funnelId) {
          await this.prisma.joinFunnel.update({
            where: { id: log.funnelId },
            data: { totalApproved: { increment: 1 } },
          });
        }
        await this.telegram.answerCallbackQuery(botToken, cq.id, `Approved for ${log.chat.title}!`);
        await this.telegram.sendMessage(botToken, {
          chat_id: cq.from.id,
          text: `✅ You have been verified and approved to join <b>${log.chat.title}</b>!`,
          parse_mode: 'HTML',
        });
      } catch {
        await this.telegram.answerCallbackQuery(botToken, cq.id, 'Could not approve request.', true);
      }
      return;
    }

    // 2. Group Shield Human Verification
    if (data.startsWith('shield_verify:')) {
      const [, chatId, expectedUserId] = data.split(':');
      if (String(cq.from.id) !== expectedUserId) {
        await this.telegram.answerCallbackQuery(
          botToken,
          cq.id,
          'This verification button is for the newly joined member.',
          true,
        );
        return;
      }
      await this.telegram.answerCallbackQuery(botToken, cq.id, 'Human verification passed!');
      await this.telegram.restrictChatMember(botToken, chatId, cq.from.id, true).catch(() => {});
      if (cq.message?.message_id) {
        await this.telegram.deleteMessage(botToken, chatId, cq.message.message_id).catch(() => {});
      }
      await this.prisma.groupShieldRule
        .updateMany({
          where: { botId: bot.id, chat: { telegramChatId: chatId } },
          data: { verifiedCount: { increment: 1 } },
        })
        .catch(() => {});
      return;
    }

    // 3. Broadcast Button Click Attribution (+ optional chained CALLBACK BotFlow!)
    if (data.startsWith('bc_click:')) {
      const parts = data.split(':');
      const campaignId = parts[1];
      const chainedKey = parts.slice(2).join(':').trim();
      if (campaignId) {
        await this.prisma.broadcastCampaign
          .updateMany({
            where: { id: campaignId, botId: bot.id },
            data: { clickedCount: { increment: 1 } },
          })
          .catch(() => {});
      }
      if (chainedKey) {
        const chainedFlow = await this.prisma.botFlow.findFirst({
          where: {
            botId: bot.id,
            isActive: true,
            triggerType: 'CALLBACK',
            triggerValue: chainedKey,
          },
        });
        if (chainedFlow) {
          const subscriber = await this.upsertSubscriber(bot, cq.from, chainedFlow.assignTags);
          const conv = await this.upsertConversation(bot, subscriber.id, 'BOT_DM', null);
          const replyText = personalizeTemplate(chainedFlow.responseText, cq.from);
          await this.telegram.answerCallbackQuery(botToken, cq.id);
          await this.prisma.botFlow.update({
            where: { id: chainedFlow.id },
            data: { triggerCount: { increment: 1 } },
          });
          await this.deliverFlowPayload(botToken, String(cq.from.id), {
            text: replyText,
            mediaUrl: chainedFlow.mediaUrl,
            mediaType: chainedFlow.mediaType,
            buttons: chainedFlow.buttons,
          });
          await this.saveOutboundRecord(
            bot.organizationId,
            conv.id,
            'BOT_FLOW',
            replyText,
            chainedFlow.mediaUrl,
            chainedFlow.mediaType,
          );
          return;
        }
      }
      await this.telegram.answerCallbackQuery(botToken, cq.id, 'Thanks! Response recorded.');
      return;
    }

    // 4. Multi-step BotFlow Step Navigation
    if (data.startsWith('flow_step:')) {
      const [, flowId, stepKey] = data.split(':');
      const flow = await this.prisma.botFlow.findFirst({
        where: { id: flowId, botId: bot.id, isActive: true },
      });
      if (flow && flow.steps && typeof flow.steps === 'object' && !Array.isArray(flow.steps)) {
        const step = (flow.steps as unknown as Record<string, FlowStepDef>)[stepKey];
        if (step) {
          const subscriber = await this.upsertSubscriber(bot, cq.from);
          const conv = await this.upsertConversation(bot, subscriber.id, 'BOT_DM', null);
          const stepText = personalizeTemplate(step.text, cq.from);
          await this.telegram.answerCallbackQuery(botToken, cq.id);
          await this.deliverFlowPayload(botToken, String(cq.from.id), {
            text: stepText,
            mediaUrl: step.mediaUrl ?? null,
            mediaType: step.mediaType ?? 'NONE',
            buttons: step.buttons ?? [],
          });
          await this.saveOutboundRecord(
            bot.organizationId,
            conv.id,
            'BOT_FLOW',
            stepText,
            step.mediaUrl ?? null,
            step.mediaType ?? 'NONE',
          );
          return;
        }
      }
    }

    // 5. BotFlow CALLBACK trigger match
    const cbFlow = await this.prisma.botFlow.findFirst({
      where: {
        botId: bot.id,
        isActive: true,
        triggerType: 'CALLBACK',
        triggerValue: data,
      },
    });
    if (cbFlow) {
      const subscriber = await this.upsertSubscriber(bot, cq.from, cbFlow.assignTags);
      const conv = await this.upsertConversation(bot, subscriber.id, 'BOT_DM', null);
      const replyText = personalizeTemplate(cbFlow.responseText, cq.from);
      await this.telegram.answerCallbackQuery(botToken, cq.id);
      await this.prisma.botFlow.update({
        where: { id: cbFlow.id },
        data: { triggerCount: { increment: 1 } },
      });
      await this.deliverFlowPayload(botToken, String(cq.from.id), {
        text: replyText,
        mediaUrl: cbFlow.mediaUrl,
        mediaType: cbFlow.mediaType,
        buttons: cbFlow.buttons,
      });
      await this.saveOutboundRecord(
        bot.organizationId,
        conv.id,
        'BOT_FLOW',
        replyText,
        cbFlow.mediaUrl,
        cbFlow.mediaType,
      );
      return;
    }

    await this.telegram.answerCallbackQuery(botToken, cq.id);
  }

  private async handleGroupMessage(
    bot: { id: string; organizationId: string },
    botToken: string,
    msg: TgMessage,
  ) {
    const chat = await this.prisma.telegramChat.findUnique({
      where: {
        botId_telegramChatId: {
          botId: bot.id,
          telegramChatId: String(msg.chat.id),
        },
      },
      include: { groupShieldRule: true },
    });

    const rule = chat?.groupShieldRule;
    if (!rule || !rule.isEnabled) return;

    // 1. Human Verification Challenge on New Member Join
    if (msg.new_chat_members && msg.new_chat_members.length > 0 && rule.requireHumanVerify) {
      for (const member of msg.new_chat_members) {
        if (member.is_bot) continue;
        if (chat?.canRestrictMembers) {
          await this.telegram.restrictChatMember(botToken, msg.chat.id, member.id, false).catch(() => {});
        }
        const prompt = rule.verifyPromptText.replace(
          /\{\{first_name\}\}/gi,
          member.first_name || 'Member',
        );
        await this.telegram
          .sendMessage(botToken, {
            chat_id: msg.chat.id,
            text: `👋 ${member.first_name || 'New member'} — ${prompt}`,
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: '✅ I am Human',
                    callback_data: `shield_verify:${msg.chat.id}:${member.id}`,
                  },
                ],
              ],
            },
          })
          .catch(() => {});
      }
    }

    // 2. Delete service join/leave messages if configured
    if ((msg.new_chat_members || msg.left_chat_member) && rule.deleteServiceMessages) {
      await this.telegram.deleteMessage(botToken, msg.chat.id, msg.message_id).catch(() => {});
    }

    // 3. Unauthorized Link Anti-Spam Deletion
    const content = msg.text || msg.caption || '';
    if (rule.blockLinks && content && msg.from && !msg.from.is_bot) {
      const urls = extractUrlsFromText(content);
      const unauthorized = urls.filter((u) => !isAllowedLink(u, rule.allowedDomains));
      if (unauthorized.length > 0) {
        // Skip admins
        try {
          const senderMember = await this.telegram.getChatMember(botToken, msg.chat.id, msg.from.id);
          if (senderMember.status === 'administrator' || senderMember.status === 'creator') {
            return;
          }
        } catch {
          // proceed with moderation
        }

        const deleted = await this.telegram
          .deleteMessage(botToken, msg.chat.id, msg.message_id)
          .then(() => true)
          .catch(() => false);
        if (deleted) {
          await this.prisma.groupShieldRule.update({
            where: { id: rule.id },
            data: { blockedCount: { increment: 1 } },
          });
        }
      }
    }
  }

  private normalizePhone(raw: string): string | null {
    const cleaned = raw.replace(/[^\d+]/g, '');
    const digitsOnly = cleaned.replace(/\D/g, '');
    if (digitsOnly.length < 10 || digitsOnly.length > 15) return null;
    return `+${digitsOnly}`;
  }

  private maskPhone(phone: string): string {
    const prefix = phone.slice(0, 3);
    const suffix = phone.slice(-3);
    return `${prefix} ••••• ••${suffix}`;
  }

  private async handleSignupVerificationFlow(
    bot: { id: string; organizationId: string; username: string },
    botToken: string,
    msg: TgMessage,
    text: string,
  ): Promise<boolean> {
    if (!msg.from || msg.from.is_bot) return false;
    const tgUserId = String(msg.from.id);

    // 1. Deep-link entry: /start verify_<token>
    const verifyMatch = text.match(/^\/start\s+verify_([a-f0-9]{16,40})$/i);
    if (verifyMatch) {
      const token = verifyMatch[1].toLowerCase();
      await this.upsertSubscriber(bot, msg.from, ['signup_lead']);

      const rec = await this.prisma.telegramAuthVerification.findUnique({
        where: { token },
      });
      if (!rec || rec.botId !== bot.id || rec.status === 'CONSUMED' || rec.expiresAt <= new Date()) {
        await this.telegram.sendMessage(botToken, {
          chat_id: msg.chat.id,
          text: '⏳ This verification link has expired or was already used.\n\nPlease go back to BotDeck and click "Verify on Telegram" again.',
          reply_markup: { remove_keyboard: true },
        });
        return true;
      }

      const existingUser = await this.prisma.user.findUnique({
        where: { telegramUserId: tgUserId },
      });
      if (existingUser) {
        await this.telegram.sendMessage(botToken, {
          chat_id: msg.chat.id,
          text: 'ℹ️ This Telegram account is already connected to a BotDeck workspace.\n\nPlease sign in directly at https://botdeck.emperorsmartsolutions.com/login',
          reply_markup: { remove_keyboard: true },
        });
        return true;
      }

      // If this exact Telegram user already shared their phone for this session, issue a fresh 6-digit OTP cleanly
      if (rec.status === 'VERIFIED' && rec.telegramUserId === tgUserId && rec.verifiedPhone) {
        const freshOtp = String(crypto.randomInt(100000, 1000000));
        await this.prisma.telegramAuthVerification.update({
          where: { id: rec.id },
          data: { otpHash: sha256Hex(freshOtp), otpAttempts: 0 },
        });
        await this.telegram.sendMessage(botToken, {
          chat_id: msg.chat.id,
          parse_mode: 'HTML',
          text: `✅ Phone already verified (${this.maskPhone(rec.verifiedPhone)})!\n\n🔐 Your fresh BotDeck OTP code is: <b>${freshOtp}</b>\n\nEnter this 6-digit code in your browser to finish creating your workspace.`,
          reply_markup: { remove_keyboard: true },
        });
        return true;
      }

      await this.prisma.telegramAuthVerification.update({
        where: { id: rec.id },
        data: {
          status: 'AWAITING_PHONE',
          telegramUserId: tgUserId,
          telegramUsername: msg.from.username ?? null,
        },
      });

      await this.telegram.sendMessage(botToken, {
        chat_id: msg.chat.id,
        text: `👋 Welcome to BotDeck, ${msg.from.first_name || 'Creator'}!\n\nTap the button below to verify your Telegram phone number and get your 6-digit signup code instantly (₹0, 1 tap):`,
        reply_markup: {
          keyboard: [[{ text: '📱 Share My Phone Number & Get OTP', request_contact: true }]],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      });
      return true;
    }

    // 2. Native Telegram Contact Share (cryptographically verified by Telegram!)
    if (msg.contact) {
      const pending = await this.prisma.telegramAuthVerification.findFirst({
        where: {
          botId: bot.id,
          telegramUserId: tgUserId,
          status: 'AWAITING_PHONE',
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (!pending) return false;

      // Strict anti-spoofing check: reject forwarded contact cards belonging to someone else
      if (!msg.contact.user_id || String(msg.contact.user_id) !== tgUserId) {
        await this.telegram.sendMessage(botToken, {
          chat_id: msg.chat.id,
          text: '⚠️ Please tap the "Share My Phone Number & Get OTP" button to verify your own number. Forwarded contacts cannot be accepted.',
          reply_markup: {
            keyboard: [[{ text: '📱 Share My Phone Number & Get OTP', request_contact: true }]],
            resize_keyboard: true,
            one_time_keyboard: true,
          },
        });
        return true;
      }

      const normalizedPhone = this.normalizePhone(msg.contact.phone_number);
      if (!normalizedPhone) {
        await this.telegram.sendMessage(botToken, {
          chat_id: msg.chat.id,
          text: '⚠️ Could not read a valid mobile number from Telegram. Please try sharing again.',
        });
        return true;
      }

      const existingPhoneUser = await this.prisma.user.findUnique({
        where: { phone: normalizedPhone },
      });
      if (existingPhoneUser) {
        await this.telegram.sendMessage(botToken, {
          chat_id: msg.chat.id,
          text: 'ℹ️ This phone number is already registered with an existing BotDeck workspace.\n\nPlease sign in at https://botdeck.emperorsmartsolutions.com/login',
          reply_markup: { remove_keyboard: true },
        });
        return true;
      }

      const otp = String(crypto.randomInt(100000, 1000000));
      await this.prisma.telegramAuthVerification.update({
        where: { id: pending.id },
        data: {
          verifiedPhone: normalizedPhone,
          otpHash: sha256Hex(otp),
          otpAttempts: 0,
          status: 'VERIFIED',
          verifiedAt: new Date(),
        },
      });
      await this.upsertSubscriber(bot, msg.from, ['signup_lead', 'phone_verified']);

      await this.telegram.sendMessage(botToken, {
        chat_id: msg.chat.id,
        parse_mode: 'HTML',
        text: `✅ Phone Verified (${this.maskPhone(normalizedPhone)})!\n\n🔐 Your BotDeck Signup OTP: <b>${otp}</b>\n\nSwitch back to your browser and enter this 6-digit code to activate your workspace. Valid for 10 minutes.`,
        reply_markup: { remove_keyboard: true },
      });
      return true;
    }

    return false;
  }

  private async handlePrivateOrBusinessMessage(
    bot: { id: string; organizationId: string; username: string },
    botToken: string,
    msg: TgMessage,
    isBusiness: boolean,
  ) {
    if (!msg.from || msg.from.is_bot) return;

    const text = (msg.text || msg.caption || '').trim();
    if (!isBusiness) {
      const handledAuth = await this.handleSignupVerificationFlow(bot, botToken, msg, text);
      if (handledAuth) return;
    }
    const channelType = isBusiness ? 'BUSINESS_DM' : 'BOT_DM';
    const businessConnectionId = isBusiness ? (msg.business_connection_id ?? null) : null;

    const subscriber = await this.upsertSubscriber(bot, msg.from);
    const conv = await this.upsertConversation(bot, subscriber.id, channelType, businessConnectionId);

    const inbound = await this.prisma.message.create({
      data: {
        organizationId: bot.organizationId,
        conversationId: conv.id,
        direction: 'INBOUND',
        senderType: 'SUBSCRIBER',
        telegramMessageId: String(msg.message_id),
        text: text || null,
        mediaType: 'NONE',
      },
    });

    const updatedConv = await this.prisma.conversation.update({
      where: { id: conv.id },
      data: {
        unreadCount: { increment: 1 },
        lastMessagePreview: (text || '[Media]').slice(0, 140),
        lastMessageAt: new Date(),
        ...(businessConnectionId ? { businessConnectionId } : {}),
      },
    });

    this.inboxGateway.emitNewMessage(bot.organizationId, {
      conversationId: conv.id,
      organizationId: bot.organizationId,
      message: inbound,
      conversation: {
        id: updatedConv.id,
        unreadCount: updatedConv.unreadCount,
        lastMessagePreview: updatedConv.lastMessagePreview,
        lastMessageAt: updatedConv.lastMessageAt,
        aiPaused: updatedConv.aiPaused,
        channelType: updatedConv.channelType,
      },
    });

    if (!text) return;

    // For Standard Bot DMs: check /start deep links, /subscribe VIP menu, and BotFlows first
    if (!isBusiness) {
      // 1. /start <ref_payload> Deep-Link Attribution
      if (text.startsWith('/start')) {
        const parts = text.split(/\s+/);
        const payload = parts[1]?.trim();
        if (payload) {
          const deepLink = await this.prisma.deepLink.findUnique({
            where: { botId_payload: { botId: bot.id, payload } },
          });
          if (deepLink && deepLink.isActive) {
            await this.prisma.deepLink.update({
              where: { id: deepLink.id },
              data: { clicks: { increment: 1 } },
            });

            const existingAttr = await this.prisma.deepLinkAttribution.findUnique({
              where: {
                deepLinkId_subscriberId: {
                  deepLinkId: deepLink.id,
                  subscriberId: subscriber.id,
                },
              },
            });
            if (!existingAttr) {
              await this.prisma.deepLinkAttribution.create({
                data: { deepLinkId: deepLink.id, subscriberId: subscriber.id },
              });
              await this.prisma.deepLink.update({
                where: { id: deepLink.id },
                data: { conversions: { increment: 1 } },
              });
            }

            if (deepLink.assignTags.length > 0 || !subscriber.sourceRef) {
              const mergedTags = Array.from(new Set([...subscriber.tags, ...deepLink.assignTags]));
              await this.prisma.telegramSubscriber.update({
                where: { id: subscriber.id },
                data: {
                  sourceRef: subscriber.sourceRef || payload,
                  tags: mergedTags,
                },
              });
            }

            if (deepLink.welcomeText) {
              const welcomeText = personalizeTemplate(deepLink.welcomeText, msg.from);
              await this.sendAndSaveBotMessage(
                bot,
                botToken,
                conv.id,
                subscriber.telegramUserId,
                'BOT_FLOW',
                welcomeText,
                deepLink.mediaUrl,
                deepLink.mediaUrl ? 'PHOTO' : 'NONE',
              );
              return;
            }
          }
        }
      }

      // 2. /subscribe or /vip -> Inline VIP Checkout Menu
      if (/^\/(subscribe|vip)(@\w+)?(\s|$)/i.test(text)) {
        const plans = await this.prisma.vipPlan.findMany({
          where: { botId: bot.id, isActive: true },
          include: { chat: { select: { title: true } } },
          orderBy: { priceInr: 'asc' },
          take: 8,
        });

        if (plans.length > 0) {
          const base = getPublicBaseUrl();
          const qs = `?tg_user_id=${encodeURIComponent(subscriber.telegramUserId)}${
            subscriber.username ? `&tg_username=${encodeURIComponent(subscriber.username)}` : ''
          }`;

          const lines = plans.map(
            (p) => `• <b>${p.name}</b> (${p.chat.title}) — ₹${p.priceInr} / ${p.billingCycle.toLowerCase()}`,
          );
          const replyMarkup: TelegramReplyMarkup = {
            inline_keyboard: plans.map((p) => [
              {
                text: `Join ${p.name} — ₹${p.priceInr}`,
                url: `${base}/vip/${p.slug}${qs}`,
              },
            ]),
          };

          const msgText = `🌟 <b>VIP Membership Plans</b>\n\n${lines.join('\n')}\n\nTap a plan below for instant Razorpay checkout and automatic invite link delivery:`;
          await this.telegram.sendMessage(botToken, {
            chat_id: subscriber.telegramUserId,
            text: msgText,
            parse_mode: 'HTML',
            reply_markup: replyMarkup,
          });
          await this.saveOutboundRecord(bot.organizationId, conv.id, 'BOT_FLOW', msgText);
          return;
        }
      }

      // 3. Bot Flows Matching
      const flows = await this.prisma.botFlow.findMany({
        where: { botId: bot.id, isActive: true },
      });
      const matched = this.matchFlow(flows, text);
      if (matched) {
        await this.prisma.botFlow.update({
          where: { id: matched.id },
          data: { triggerCount: { increment: 1 } },
        });
        if (matched.assignTags.length > 0) {
          const mergedTags = Array.from(new Set([...subscriber.tags, ...matched.assignTags]));
          await this.prisma.telegramSubscriber.update({
            where: { id: subscriber.id },
            data: { tags: mergedTags },
          });
        }
        const replyText = personalizeTemplate(matched.responseText, msg.from);
        await this.deliverFlowPayload(botToken, subscriber.telegramUserId, {
          text: replyText,
          mediaUrl: matched.mediaUrl,
          mediaType: matched.mediaType,
          buttons: matched.buttons,
        });
        await this.saveOutboundRecord(
          bot.organizationId,
          conv.id,
          'BOT_FLOW',
          replyText,
          matched.mediaUrl,
          matched.mediaType,
        );
        return;
      }
    }

    // 4. Custom In-House LLM AI Agent (supports both Bot DM & Telegram Business Mode!)
    if (conv.aiPaused) return;

    const aiConfig = await this.prisma.aiAgentConfig.findUnique({ where: { botId: bot.id } });
    if (!aiConfig || !aiConfig.isEnabled) return;
    if (isBusiness && !aiConfig.enableBusinessMode) return;
    if (!isBusiness && !aiConfig.enableBotDm) return;

    try {
      await this.telegram
        .sendChatAction(
          botToken,
          subscriber.telegramUserId,
          'typing',
          businessConnectionId ?? undefined,
        )
        .catch(() => {});

      const recentMsgs = await this.prisma.message.findMany({
        where: { conversationId: conv.id },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });

      const history = recentMsgs
        .reverse()
        .filter((m) => m.id !== inbound.id && m.text)
        .map((m) => ({
          role: m.direction === 'INBOUND' ? ('user' as const) : ('assistant' as const),
          content: m.text!,
        }));

      const activeVip = await this.prisma.vipSubscription.findFirst({
        where: { subscriberId: subscriber.id, status: 'ACTIVE' },
        include: { vipPlan: { select: { name: true } } },
      });

      const profileSummary = [
        `Name: ${[subscriber.firstName, subscriber.lastName].filter(Boolean).join(' ') || 'Unknown'}`,
        subscriber.username ? `Username: @${subscriber.username}` : null,
        subscriber.tags.length > 0 ? `Tags: ${subscriber.tags.join(', ')}` : null,
        activeVip ? `Active VIP Plan: ${activeVip.vipPlan.name}` : 'VIP Status: Standard Subscriber',
        isBusiness ? 'Channel: Telegram Business DM' : 'Channel: Official Bot DM',
      ]
        .filter(Boolean)
        .join('\n');

      const result = await this.aiAgent.generateReply({
        botId: bot.id,
        subscriberContext: profileSummary,
        history,
        userMessage: text,
      });

      if (!result.reply) return;

      if (result.handoffTriggered) {
        await this.prisma.conversation.update({
          where: { id: conv.id },
          data: { aiPaused: true },
        });
        await this.audit.notify({
          organizationId: bot.organizationId,
          title: 'AI Agent Handoff Requested',
          body: `${subscriber.firstName || subscriber.username || subscriber.telegramUserId} triggered human handoff.`,
          type: 'AI_HANDOFF',
          link: '/inbox',
        });
      }

      const sent = await this.telegram.sendMessage(botToken, {
        chat_id: subscriber.telegramUserId,
        text: result.reply,
        ...(businessConnectionId ? { business_connection_id: businessConnectionId } : {}),
      });

      const outMsg = await this.prisma.message.create({
        data: {
          organizationId: bot.organizationId,
          conversationId: conv.id,
          direction: 'OUTBOUND',
          senderType: 'AI_AGENT',
          telegramMessageId: String(sent.message_id),
          text: result.reply,
          mediaType: 'NONE',
        },
      });

      const finalConv = await this.prisma.conversation.update({
        where: { id: conv.id },
        data: {
          lastMessagePreview: result.reply.slice(0, 140),
          lastMessageAt: new Date(),
        },
      });

      this.inboxGateway.emitNewMessage(bot.organizationId, {
        conversationId: conv.id,
        organizationId: bot.organizationId,
        message: outMsg,
        conversation: {
          id: finalConv.id,
          unreadCount: finalConv.unreadCount,
          lastMessagePreview: finalConv.lastMessagePreview,
          lastMessageAt: finalConv.lastMessageAt,
          aiPaused: finalConv.aiPaused,
          channelType: finalConv.channelType,
        },
      });
      if (result.handoffTriggered) {
        this.inboxGateway.emitConversationUpdate(bot.organizationId, {
          conversationId: conv.id,
          aiPaused: true,
          status: finalConv.status,
        });
      }
    } catch (err) {
      this.logger.warn(
        `AI reply failed for bot ${bot.username}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  private matchFlow(flows: BotFlow[], rawText: string): BotFlow | null {
    const lower = rawText.trim().toLowerCase();
    const firstToken = lower.split(/\s+/)[0] || '';
    const cleanCommand = firstToken.split('@')[0];
    for (const f of flows) {
      const target = f.triggerValue.trim().toLowerCase();
      if (
        f.triggerType === 'COMMAND' &&
        (cleanCommand === target || lower === target || lower.startsWith(`${target} `))
      ) {
        return f;
      }
      if (f.triggerType === 'KEYWORD_EXACT' && lower === target) {
        return f;
      }
      if (f.triggerType === 'KEYWORD_CONTAINS' && lower.includes(target)) {
        return f;
      }
    }
    return null;
  }

  private async deliverFlowPayload(
    botToken: string,
    chatId: string,
    payload: { text: string; mediaUrl?: string | null; mediaType?: MediaType; buttons?: unknown },
  ) {
    const replyMarkup = buildReplyMarkup(payload.buttons);
    if (payload.mediaUrl && payload.mediaType === 'PHOTO') {
      await this.telegram.sendPhoto(botToken, {
        chat_id: chatId,
        photo: payload.mediaUrl,
        caption: payload.text,
        reply_markup: replyMarkup,
      });
    } else if (payload.mediaUrl && payload.mediaType === 'DOCUMENT') {
      await this.telegram.sendDocument(botToken, {
        chat_id: chatId,
        document: payload.mediaUrl,
        caption: payload.text,
        reply_markup: replyMarkup,
      });
    } else {
      await this.telegram.sendMessage(botToken, {
        chat_id: chatId,
        text: payload.text,
        reply_markup: replyMarkup,
      });
    }
  }

  private async sendAndSaveBotMessage(
    bot: { organizationId: string },
    botToken: string,
    conversationId: string,
    chatId: string,
    senderType: 'BOT_FLOW' | 'AI_AGENT',
    text: string,
    mediaUrl?: string | null,
    mediaType: MediaType = 'NONE',
  ) {
    await this.deliverFlowPayload(botToken, chatId, { text, mediaUrl, mediaType });
    await this.saveOutboundRecord(bot.organizationId, conversationId, senderType, text, mediaUrl, mediaType);
  }

  private async saveOutboundRecord(
    organizationId: string,
    conversationId: string,
    senderType: 'BOT_FLOW' | 'AI_AGENT',
    text: string,
    mediaUrl?: string | null,
    mediaType: MediaType = 'NONE',
  ) {
    const msg = await this.prisma.message.create({
      data: {
        organizationId,
        conversationId,
        direction: 'OUTBOUND',
        senderType,
        text,
        mediaUrl: mediaUrl ?? null,
        mediaType,
      },
    });
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessagePreview: text.slice(0, 140), lastMessageAt: new Date() },
    });
    this.inboxGateway.emitNewMessage(organizationId, {
      conversationId,
      organizationId,
      message: msg,
    });
  }

  private async upsertSubscriber(
    bot: { id: string; organizationId: string },
    user: TgUser,
    extraTags?: string[],
  ) {
    const existing = await this.prisma.telegramSubscriber.findUnique({
      where: {
        botId_telegramUserId: {
          botId: bot.id,
          telegramUserId: String(user.id),
        },
      },
    });

    const mergedTags = extraTags?.length
      ? Array.from(new Set([...(existing?.tags ?? []), ...extraTags]))
      : existing?.tags ?? [];

    return this.prisma.telegramSubscriber.upsert({
      where: {
        botId_telegramUserId: {
          botId: bot.id,
          telegramUserId: String(user.id),
        },
      },
      create: {
        organizationId: bot.organizationId,
        botId: bot.id,
        telegramUserId: String(user.id),
        username: user.username ?? null,
        firstName: user.first_name ?? null,
        lastName: user.last_name ?? null,
        languageCode: user.language_code ?? null,
        tags: mergedTags,
        isBlocked: false,
      },
      update: {
        username: user.username ?? undefined,
        firstName: user.first_name ?? undefined,
        lastName: user.last_name ?? undefined,
        isBlocked: false,
        blockedAt: null,
        lastInteractionAt: new Date(),
        ...(extraTags?.length ? { tags: mergedTags } : {}),
      },
    });
  }

  private upsertConversation(
    bot: { id: string; organizationId: string },
    subscriberId: string,
    channelType: 'BOT_DM' | 'BUSINESS_DM',
    businessConnectionId: string | null,
  ) {
    return this.prisma.conversation.upsert({
      where: {
        botId_subscriberId_channelType: {
          botId: bot.id,
          subscriberId,
          channelType,
        },
      },
      create: {
        organizationId: bot.organizationId,
        botId: bot.id,
        subscriberId,
        channelType,
        businessConnectionId,
      },
      update: {
        ...(businessConnectionId ? { businessConnectionId } : {}),
      },
    });
  }
}

@ApiTags('Telegram Webhooks')
@Controller('webhooks')
export class TelegramWebhookController {
  constructor(private readonly service: TelegramWebhookService) {}

  @Public()
  @HttpCode(200)
  @Post('telegram/:botId')
  receive(
    @Param('botId') botId: string,
    @Headers('x-telegram-bot-api-secret-token') secretToken: string | undefined,
    @Body() update: TgUpdate,
  ) {
    return this.service.handleUpdate(botId, secretToken, update);
  }
}

@Module({
  imports: [AiAgentModule, InboxModule],
  controllers: [TelegramWebhookController],
  providers: [TelegramWebhookService],
})
export class WebhooksModule {}
