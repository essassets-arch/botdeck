import { Prisma, PrismaClient } from '@prisma/client';
import { decryptSecret } from '@botdeck/configuration';
import { BroadcastPayload, InlineButtonDef } from '@botdeck/shared-types';

const prisma = new PrismaClient();

/**
 * Per-bot Token Bucket rate limiter capped at 25 msgs/sec
 * (safely under Telegram's 30 msgs/sec global bot limit).
 */
class TokenBucket {
  private tokens: number;
  private lastRefillMs: number;

  constructor(
    private readonly capacity = 25,
    private readonly refillPerSec = 25,
  ) {
    this.tokens = capacity;
    this.lastRefillMs = Date.now();
  }

  async acquire(): Promise<void> {
    while (true) {
      const now = Date.now();
      const elapsedSec = (now - this.lastRefillMs) / 1000;
      this.tokens = Math.min(this.capacity, this.tokens + elapsedSec * this.refillPerSec);
      this.lastRefillMs = now;

      if (this.tokens >= 1) {
        this.tokens -= 1;
        return;
      }

      const waitMs = Math.max(40, Math.ceil(((1 - this.tokens) / this.refillPerSec) * 1000));
      await sleep(waitMs);
    }
  }

  backoff(seconds: number): void {
    this.tokens = 0;
    this.lastRefillMs = Date.now() + seconds * 1000;
  }
}

const botBuckets = new Map<string, TokenBucket>();
function getBotBucket(botId: string): TokenBucket {
  let bucket = botBuckets.get(botId);
  if (!bucket) {
    bucket = new TokenBucket(25, 25);
    botBuckets.set(botId, bucket);
  }
  return bucket;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildMarkup(buttons: unknown, campaignId?: string | null) {
  if (!Array.isArray(buttons) || buttons.length === 0) return undefined;
  const rows: Array<Array<{ text: string; url?: string; callback_data?: string }>> = [];
  let idx = 0;

  for (const row of buttons) {
    const items = Array.isArray(row) ? (row as InlineButtonDef[]) : [row as InlineButtonDef];
    const mapped = items
      .filter((b) => b && b.text && b.value)
      .map((b) => {
        idx += 1;
        if (b.type === 'URL') {
          return { text: b.text, url: b.value };
        }
        const safeKey = String(b.value)
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 24);
        const cb = campaignId
          ? `bc_click:${campaignId}:${safeKey || idx}`
          : b.value.slice(0, 64);
        return { text: b.text, callback_data: cb.slice(0, 64) };
      });
    if (mapped.length > 0) rows.push(mapped);
  }
  return rows.length > 0 ? { inline_keyboard: rows } : undefined;
}

async function sendTelegramPayload(
  botToken: string,
  chatId: string,
  payload: BroadcastPayload,
  campaignId?: string | null,
): Promise<{ ok: true } | { ok: false; errorCode: number; description: string; retryAfter?: number }> {
  const replyMarkup = buildMarkup(payload.buttons, campaignId);
  let method = 'sendMessage';
  let body: Record<string, unknown> = {
    chat_id: chatId,
    text: payload.text,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  };

  if (payload.mediaUrl && payload.mediaType === 'PHOTO') {
    method = 'sendPhoto';
    body = {
      chat_id: chatId,
      photo: payload.mediaUrl,
      caption: payload.text,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    };
  } else if (payload.mediaUrl && payload.mediaType === 'DOCUMENT') {
    method = 'sendDocument';
    body = {
      chat_id: chatId,
      document: payload.mediaUrl,
      caption: payload.text,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error_code?: number;
      description?: string;
      parameters?: { retry_after?: number };
    };

    if (data.ok) {
      return { ok: true };
    }

    return {
      ok: false,
      errorCode: data.error_code ?? res.status,
      description: data.description ?? `HTTP ${res.status}`,
      retryAfter: data.parameters?.retry_after,
    };
  } catch (err) {
    return {
      ok: false,
      errorCode: 503,
      description: err instanceof Error ? err.message : 'Network error',
    };
  }
}

async function dispatchScheduledCampaigns(): Promise<void> {
  const due = await prisma.broadcastCampaign.findMany({
    where: {
      status: 'SCHEDULED',
      scheduledAt: { lte: new Date() },
    },
    include: {
      organization: { select: { isSuspended: true, planExpiresAt: true } },
      bot: { select: { isActive: true } },
    },
    take: 10,
  });

  for (const camp of due) {
    const planExpired =
      camp.organization.planExpiresAt !== null && camp.organization.planExpiresAt <= new Date();
    if (camp.organization.isSuspended || !camp.bot.isActive || planExpired) {
      await prisma.broadcastCampaign.update({
        where: { id: camp.id },
        data: { status: 'CANCELLED' },
      });
      continue;
    }

    const where: Prisma.TelegramSubscriberWhereInput = {
      organizationId: camp.organizationId,
      botId: camp.botId,
      isBlocked: false,
    };
    if (camp.audienceType === 'TAGS' && camp.audienceTags.length > 0) {
      where.tags = { hasSome: camp.audienceTags };
    } else if (camp.audienceType === 'VIP_ACTIVE') {
      where.vipSubscriptions = { some: { status: 'ACTIVE' } };
    } else if (camp.audienceType === 'VIP_EXPIRED') {
      where.vipSubscriptions = { some: { status: 'EXPIRED' } };
    }

    const recipients = await prisma.telegramSubscriber.findMany({
      where,
      select: { id: true, telegramUserId: true, firstName: true, username: true },
    });

    await prisma.$transaction(async (tx) => {
      if (recipients.length === 0) {
        await tx.broadcastCampaign.update({
          where: { id: camp.id },
          data: { status: 'COMPLETED', totalRecipients: 0, completedAt: new Date() },
        });
        return;
      }

      await tx.broadcastCampaign.update({
        where: { id: camp.id },
        data: {
          status: 'QUEUED',
          totalRecipients: recipients.length,
          startedAt: new Date(),
        },
      });

      await tx.outboxMessage.createMany({
        data: recipients.map((r) => {
          const personalizedText = camp.messageText
            .replace(/\{\{first_name\}\}/gi, r.firstName || 'there')
            .replace(/\{\{username\}\}/gi, r.username ? `@${r.username}` : r.firstName || 'there');
          return {
            organizationId: camp.organizationId,
            botId: camp.botId,
            campaignId: camp.id,
            subscriberId: r.id,
            telegramChatId: r.telegramUserId,
            payload: {
              text: personalizedText,
              mediaUrl: camp.mediaUrl,
              mediaType: camp.mediaType,
              buttons: camp.buttons,
              campaignId: camp.id,
            } as Prisma.InputJsonValue,
            status: 'PENDING',
          };
        }),
      });
    });

    console.log(`[broadcast-worker] Enqueued scheduled campaign ${camp.id} (${recipients.length} recipients)`);
  }
}

async function claimOutboxBatch(limit = 25): Promise<Array<{ id: string }>> {
  return prisma.$queryRaw<Array<{ id: string }>>`
    WITH next_batch AS (
      SELECT id
      FROM "OutboxMessage"
      WHERE status = 'PENDING'
        AND "nextAttemptAt" <= NOW()
      ORDER BY "nextAttemptAt" ASC, "createdAt" ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${limit}
    )
    UPDATE "OutboxMessage" o
    SET status = 'PROCESSING', "lockedAt" = NOW()
    FROM next_batch
    WHERE o.id = next_batch.id
    RETURNING o.id;
  `;
}

async function finalizeCompletedCampaigns(campaignIds: Set<string>): Promise<void> {
  for (const cid of campaignIds) {
    const remaining = await prisma.outboxMessage.count({
      where: { campaignId: cid, status: { in: ['PENDING', 'PROCESSING'] } },
    });
    if (remaining === 0) {
      await prisma.broadcastCampaign.updateMany({
        where: { id: cid, status: { in: ['QUEUED', 'SENDING'] } },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
    }
  }
}

async function processBatch(): Promise<number> {
  const claimed = await claimOutboxBatch(25);
  if (claimed.length === 0) return 0;

  const ids = claimed.map((c) => c.id);
  const rows = await prisma.outboxMessage.findMany({
    where: { id: { in: ids } },
    include: {
      bot: true,
      organization: { select: { isSuspended: true, planExpiresAt: true } },
    },
  });

  const touchedCampaigns = new Set<string>();

  for (const row of rows) {
    if (row.campaignId) {
      touchedCampaigns.add(row.campaignId);
      await prisma.broadcastCampaign.updateMany({
        where: { id: row.campaignId, status: 'QUEUED' },
        data: { status: 'SENDING', startedAt: new Date() },
      });
    }

    // Strict tenant suspension, plan expiry & bot active check inside worker
    const planExpired =
      row.organization.planExpiresAt !== null && row.organization.planExpiresAt <= new Date();
    if (row.organization.isSuspended || !row.bot.isActive || planExpired) {
      await prisma.outboxMessage.update({
        where: { id: row.id },
        data: {
          status: 'DEAD',
          lastError: planExpired
            ? 'Workspace trial/subscription expired'
            : 'Workspace suspended or bot inactive',
        },
      });
      continue;
    }

    const bucket = getBotBucket(row.botId);
    await bucket.acquire();

    let botToken: string;
    try {
      botToken = decryptSecret(row.bot.tokenEnc);
    } catch {
      await prisma.outboxMessage.update({
        where: { id: row.id },
        data: { status: 'DEAD', lastError: 'Unable to decrypt bot token' },
      });
      continue;
    }

    const payload = row.payload as unknown as BroadcastPayload;
    const result = await sendTelegramPayload(botToken, row.telegramChatId, payload, row.campaignId);

    if (result.ok) {
      await prisma.outboxMessage.update({
        where: { id: row.id },
        data: { status: 'SENT', sentAt: new Date(), lastError: null },
      });
      if (row.campaignId) {
        await prisma.broadcastCampaign.update({
          where: { id: row.campaignId },
          data: { sentCount: { increment: 1 } },
        });
      }
      continue;
    }

    // Handle Telegram 429 Too Many Requests with exact retry_after
    if (result.errorCode === 429) {
      const retrySec = Math.max(1, (result.retryAfter ?? 5) + 1);
      bucket.backoff(retrySec);
      await prisma.outboxMessage.update({
        where: { id: row.id },
        data: {
          status: 'PENDING',
          nextAttemptAt: new Date(Date.now() + retrySec * 1000),
          lastError: `429 rate limited; retry_after=${retrySec}s`,
        },
      });
      continue;
    }

    // Handle Telegram 403 Forbidden (bot blocked by user / user deactivated)
    if (result.errorCode === 403) {
      await prisma.outboxMessage.update({
        where: { id: row.id },
        data: { status: 'FAILED', lastError: `403: ${result.description}` },
      });
      if (row.subscriberId) {
        await prisma.telegramSubscriber
          .update({
            where: { id: row.subscriberId },
            data: { isBlocked: true, blockedAt: new Date() },
          })
          .catch(() => {});
      }
      if (row.campaignId) {
        await prisma.broadcastCampaign.update({
          where: { id: row.campaignId },
          data: { blockedCount: { increment: 1 } },
        });
      }
      continue;
    }

    // Other errors -> retry with exponential backoff up to maxAttempts
    const nextAttempt = row.attempts + 1;
    if (nextAttempt < row.maxAttempts && result.errorCode >= 500) {
      const delaySec = Math.min(300, Math.pow(2, nextAttempt) * 5);
      await prisma.outboxMessage.update({
        where: { id: row.id },
        data: {
          status: 'PENDING',
          attempts: nextAttempt,
          nextAttemptAt: new Date(Date.now() + delaySec * 1000),
          lastError: `${result.errorCode}: ${result.description}`,
        },
      });
    } else {
      await prisma.outboxMessage.update({
        where: { id: row.id },
        data: {
          status: 'DEAD',
          attempts: nextAttempt,
          lastError: `${result.errorCode}: ${result.description}`,
        },
      });
      if (row.campaignId) {
        await prisma.broadcastCampaign.update({
          where: { id: row.campaignId },
          data: { failedCount: { increment: 1 } },
        });
      }
    }
  }

  await finalizeCompletedCampaigns(touchedCampaigns);
  return rows.length;
}

let running = true;
process.on('SIGTERM', () => {
  console.log('[broadcast-worker] SIGTERM received; finishing current batch...');
  running = false;
});
process.on('SIGINT', () => {
  running = false;
});

async function main() {
  console.log('[broadcast-worker] Started adaptive transactional outbox + 25 msg/s rate limiter.');
  let idleDelayMs = 250;
  let lastScheduleCheck = 0;

  while (running) {
    try {
      const now = Date.now();
      if (now - lastScheduleCheck >= 10_000) {
        await dispatchScheduledCampaigns();
        lastScheduleCheck = now;
      }

      const processed = await processBatch();
      if (processed > 0) {
        idleDelayMs = 150;
      } else {
        idleDelayMs = Math.min(2500, Math.round(idleDelayMs * 1.4));
      }
    } catch (err) {
      console.error('[broadcast-worker] Loop error:', err);
      idleDelayMs = 3000;
    }

    await sleep(idleDelayMs);
  }

  await prisma.$disconnect();
  console.log('[broadcast-worker] Shutdown complete.');
}

main();
