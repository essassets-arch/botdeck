import { Global, Injectable, Logger, Module } from '@nestjs/common';

export class TelegramApiError extends Error {
  constructor(
    public readonly method: string,
    public readonly errorCode: number,
    public readonly description: string,
    public readonly retryAfter?: number,
  ) {
    super(`Telegram API ${method} failed (${errorCode}): ${description}`);
  }
}

export interface TelegramUserInfo {
  id: number;
  is_bot: boolean;
  first_name: string;
  username?: string;
  can_join_groups?: boolean;
  can_read_all_group_messages?: boolean;
  supports_inline_queries?: boolean;
  can_connect_to_business?: boolean;
}

export interface TelegramInlineButton {
  text: string;
  url?: string;
  callback_data?: string;
}

export interface TelegramKeyboardButton {
  text: string;
  request_contact?: boolean;
}

export type TelegramReplyMarkup =
  | { inline_keyboard: TelegramInlineButton[][] }
  | {
      keyboard: TelegramKeyboardButton[][];
      resize_keyboard?: boolean;
      one_time_keyboard?: boolean;
    }
  | { remove_keyboard: true };

@Injectable()
export class TelegramApiService {
  private readonly logger = new Logger(TelegramApiService.name);
  private readonly baseUrl = 'https://api.telegram.org';

  async call<T = unknown>(
    botToken: string,
    method: string,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const url = `${this.baseUrl}/bot${botToken}/${method}`;
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: T;
      error_code?: number;
      description?: string;
      parameters?: { retry_after?: number };
    };

    if (!data.ok) {
      const code = data.error_code ?? res.status;
      const desc = data.description ?? `HTTP ${res.status}`;
      const retryAfter = data.parameters?.retry_after;
      this.logger.warn(`Telegram ${method} error ${code}: ${desc}`);
      throw new TelegramApiError(method, code, desc, retryAfter);
    }

    return data.result as T;
  }

  getMe(botToken: string): Promise<TelegramUserInfo> {
    return this.call<TelegramUserInfo>(botToken, 'getMe');
  }

  setWebhook(botToken: string, webhookUrl: string, secretToken: string): Promise<boolean> {
    return this.call<boolean>(botToken, 'setWebhook', {
      url: webhookUrl,
      secret_token: secretToken,
      allowed_updates: [
        'message',
        'edited_message',
        'callback_query',
        'chat_join_request',
        'my_chat_member',
        'chat_member',
        'business_connection',
        'business_message',
      ],
      drop_pending_updates: false,
    });
  }

  deleteWebhook(botToken: string): Promise<boolean> {
    return this.call<boolean>(botToken, 'deleteWebhook', { drop_pending_updates: false });
  }

  getWebhookInfo(botToken: string): Promise<{
    url: string;
    pending_update_count: number;
    last_error_message?: string;
    last_error_date?: number;
  }> {
    return this.call(botToken, 'getWebhookInfo');
  }

  sendMessage(
    botToken: string,
    params: {
      chat_id: string | number;
      text: string;
      parse_mode?: 'HTML' | 'Markdown';
      reply_markup?: TelegramReplyMarkup;
      business_connection_id?: string;
      disable_web_page_preview?: boolean;
    },
  ): Promise<{ message_id: number }> {
    return this.call(botToken, 'sendMessage', params as Record<string, unknown>);
  }

  sendPhoto(
    botToken: string,
    params: {
      chat_id: string | number;
      photo: string;
      caption?: string;
      parse_mode?: 'HTML' | 'Markdown';
      reply_markup?: TelegramReplyMarkup;
      business_connection_id?: string;
    },
  ): Promise<{ message_id: number }> {
    return this.call(botToken, 'sendPhoto', params as Record<string, unknown>);
  }

  sendDocument(
    botToken: string,
    params: {
      chat_id: string | number;
      document: string;
      caption?: string;
      parse_mode?: 'HTML' | 'Markdown';
      reply_markup?: TelegramReplyMarkup;
      business_connection_id?: string;
    },
  ): Promise<{ message_id: number }> {
    return this.call(botToken, 'sendDocument', params as Record<string, unknown>);
  }

  sendChatAction(
    botToken: string,
    chatId: string | number,
    action: 'typing' | 'upload_photo' | 'upload_document' = 'typing',
    businessConnectionId?: string,
  ): Promise<boolean> {
    return this.call<boolean>(botToken, 'sendChatAction', {
      chat_id: chatId,
      action,
      ...(businessConnectionId ? { business_connection_id: businessConnectionId } : {}),
    });
  }

  createChatInviteLink(
    botToken: string,
    params: {
      chat_id: string | number;
      name?: string;
      expire_date?: number;
      member_limit?: number;
    },
  ): Promise<{ invite_link: string; expire_date?: number; member_limit?: number }> {
    return this.call(botToken, 'createChatInviteLink', params as Record<string, unknown>);
  }

  revokeChatInviteLink(
    botToken: string,
    chatId: string | number,
    inviteLink: string,
  ): Promise<unknown> {
    return this.call(botToken, 'revokeChatInviteLink', {
      chat_id: chatId,
      invite_link: inviteLink,
    });
  }

  approveChatJoinRequest(
    botToken: string,
    chatId: string | number,
    userId: string | number,
  ): Promise<boolean> {
    return this.call<boolean>(botToken, 'approveChatJoinRequest', {
      chat_id: chatId,
      user_id: Number(userId),
    });
  }

  declineChatJoinRequest(
    botToken: string,
    chatId: string | number,
    userId: string | number,
  ): Promise<boolean> {
    return this.call<boolean>(botToken, 'declineChatJoinRequest', {
      chat_id: chatId,
      user_id: Number(userId),
    });
  }

  banChatMember(
    botToken: string,
    chatId: string | number,
    userId: string | number,
  ): Promise<boolean> {
    return this.call<boolean>(botToken, 'banChatMember', {
      chat_id: chatId,
      user_id: Number(userId),
    });
  }

  unbanChatMember(
    botToken: string,
    chatId: string | number,
    userId: string | number,
  ): Promise<boolean> {
    return this.call<boolean>(botToken, 'unbanChatMember', {
      chat_id: chatId,
      user_id: Number(userId),
      only_if_banned: true,
    });
  }

  restrictChatMember(
    botToken: string,
    chatId: string | number,
    userId: string | number,
    canSendMessages: boolean,
  ): Promise<boolean> {
    return this.call<boolean>(botToken, 'restrictChatMember', {
      chat_id: chatId,
      user_id: Number(userId),
      permissions: {
        can_send_messages: canSendMessages,
        can_send_audios: canSendMessages,
        can_send_documents: canSendMessages,
        can_send_photos: canSendMessages,
        can_send_videos: canSendMessages,
        can_send_video_notes: canSendMessages,
        can_send_voice_notes: canSendMessages,
        can_send_polls: canSendMessages,
        can_send_other_messages: canSendMessages,
        can_add_web_page_previews: canSendMessages,
      },
    });
  }

  deleteMessage(
    botToken: string,
    chatId: string | number,
    messageId: number,
  ): Promise<boolean> {
    return this.call<boolean>(botToken, 'deleteMessage', {
      chat_id: chatId,
      message_id: messageId,
    });
  }

  answerCallbackQuery(
    botToken: string,
    callbackQueryId: string,
    text?: string,
    showAlert = false,
  ): Promise<boolean> {
    return this.call<boolean>(botToken, 'answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      ...(text ? { text } : {}),
      show_alert: showAlert,
    });
  }

  getChatMemberCount(botToken: string, chatId: string | number): Promise<number> {
    return this.call<number>(botToken, 'getChatMemberCount', { chat_id: chatId });
  }

  getChatMember(
    botToken: string,
    chatId: string | number,
    userId: string | number,
  ): Promise<{
    status: string;
    can_invite_users?: boolean;
    can_restrict_members?: boolean;
    can_delete_messages?: boolean;
  }> {
    return this.call(botToken, 'getChatMember', {
      chat_id: chatId,
      user_id: Number(userId),
    });
  }
}

@Global()
@Module({
  providers: [TelegramApiService],
  exports: [TelegramApiService],
})
export class TelegramModule {}
