import { PrismaClient } from '@prisma/client';
import { decryptSecret, getPublicBaseUrl } from '@botdeck/configuration';

const prisma = new PrismaClient();

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function tgCall(
  botToken: string,
  method: string,
  body: Record<string, unknown>,
): Promise<boolean> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean };
    return Boolean(data.ok);
  } catch {
    return false;
  }
}

async function sendRenewalReminders(): Promise<void> {
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 3600 * 1000);
  const in72h = new Date(now.getTime() + 72 * 3600 * 1000);
  const baseUrl = getPublicBaseUrl();

  // 1. 3-day reminders (between 24h and 72h from expiry)
  const due3d = await prisma.vipSubscription.findMany({
    where: {
      status: 'ACTIVE',
      expiresAt: { gt: in24h, lte: in72h },
      reminder3dSentAt: null,
      telegramUserId: { not: null },
      organization: { isSuspended: false },
      vipPlan: { bot: { isActive: true } },
    },
    include: {
      vipPlan: { include: { bot: true, chat: true } },
    },
    take: 50,
  });

  for (const sub of due3d) {
    try {
      const token = decryptSecret(sub.vipPlan.bot.tokenEnc);
      const renewUrl = `${baseUrl}/vip/${sub.vipPlan.slug}?tg_user_id=${encodeURIComponent(
        sub.telegramUserId!,
      )}`;
      await tgCall(token, 'sendMessage', {
        chat_id: sub.telegramUserId,
        text:
          `⏰ <b>VIP Membership Renewal Reminder</b>\n\n` +
          `Your access to <b>${sub.vipPlan.chat.title}</b> (${sub.vipPlan.name}) expires in 3 days on <b>${sub.expiresAt?.toDateString()}</b>.\n\n` +
          `Renew early to keep uninterrupted VIP access:`,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [[{ text: `Renew ${sub.vipPlan.name} (₹${sub.vipPlan.priceInr})`, url: renewUrl }]],
        },
      });
      await prisma.vipSubscription.update({
        where: { id: sub.id },
        data: { reminder3dSentAt: new Date() },
      });
    } catch (err) {
      console.error(`[membership-worker] 3d reminder failed for ${sub.id}:`, err);
    }
  }

  // 2. 24-hour urgent reminders
  const due24h = await prisma.vipSubscription.findMany({
    where: {
      status: 'ACTIVE',
      expiresAt: { gt: now, lte: in24h },
      reminder24hSentAt: null,
      telegramUserId: { not: null },
      organization: { isSuspended: false },
      vipPlan: { bot: { isActive: true } },
    },
    include: {
      vipPlan: { include: { bot: true, chat: true } },
    },
    take: 50,
  });

  for (const sub of due24h) {
    try {
      const token = decryptSecret(sub.vipPlan.bot.tokenEnc);
      const renewUrl = `${baseUrl}/vip/${sub.vipPlan.slug}?tg_user_id=${encodeURIComponent(
        sub.telegramUserId!,
      )}`;
      await tgCall(token, 'sendMessage', {
        chat_id: sub.telegramUserId,
        text:
          `⚠️ <b>Final 24-Hour VIP Renewal Notice</b>\n\n` +
          `Your VIP pass for <b>${sub.vipPlan.chat.title}</b> expires within 24 hours. Renew now to avoid automatic removal:`,
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [[{ text: `Renew Now — ₹${sub.vipPlan.priceInr}`, url: renewUrl }]],
        },
      });
      await prisma.vipSubscription.update({
        where: { id: sub.id },
        data: { reminder24hSentAt: new Date() },
      });
    } catch (err) {
      console.error(`[membership-worker] 24h reminder failed for ${sub.id}:`, err);
    }
  }
}

async function processExpiredSubscriptions(): Promise<void> {
  const now = new Date();
  const baseUrl = getPublicBaseUrl();

  const expired = await prisma.vipSubscription.findMany({
    where: {
      status: 'ACTIVE',
      expiresAt: { lte: now },
      organization: { isSuspended: false },
      vipPlan: { bot: { isActive: true } },
    },
    include: {
      vipPlan: { include: { bot: true, chat: true } },
    },
    take: 50,
  });

  for (const sub of expired) {
    try {
      const token = decryptSecret(sub.vipPlan.bot.tokenEnc);

      if (sub.telegramUserId) {
        // Clean kick: banChatMember followed immediately by unbanChatMember so user can re-subscribe anytime
        await tgCall(token, 'banChatMember', {
          chat_id: sub.vipPlan.chat.telegramChatId,
          user_id: Number(sub.telegramUserId),
        });
        await tgCall(token, 'unbanChatMember', {
          chat_id: sub.vipPlan.chat.telegramChatId,
          user_id: Number(sub.telegramUserId),
          only_if_banned: true,
        });

        const renewUrl = `${baseUrl}/vip/${sub.vipPlan.slug}?tg_user_id=${encodeURIComponent(
          sub.telegramUserId,
        )}`;
        await tgCall(token, 'sendMessage', {
          chat_id: sub.telegramUserId,
          text:
            `Your VIP membership for <b>${sub.vipPlan.chat.title}</b> has expired and access has been removed.\n\n` +
            `You can rejoin anytime by renewing below:`,
          parse_mode: 'HTML',
          reply_markup: {
            inline_keyboard: [[{ text: `Rejoin ${sub.vipPlan.name}`, url: renewUrl }]],
          },
        });
      }

      await prisma.vipSubscription.update({
        where: { id: sub.id },
        data: { status: 'EXPIRED', removedAt: new Date() },
      });

      console.log(`[membership-worker] Expired & cleanly removed VIP sub ${sub.id}`);
    } catch (err) {
      console.error(`[membership-worker] Expiry kick failed for ${sub.id}:`, err);
    }
  }
}

async function recoverStaleOutboxLocks(): Promise<void> {
  const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000);
  await prisma.outboxMessage.updateMany({
    where: {
      status: 'PROCESSING',
      lockedAt: { lt: fiveMinsAgo },
    },
    data: { status: 'PENDING', lockedAt: null },
  });
}

let running = true;
process.on('SIGTERM', () => {
  console.log('[membership-worker] SIGTERM received; shutting down cleanly...');
  running = false;
});
process.on('SIGINT', () => {
  running = false;
});

async function main() {
  console.log('[membership-worker] Started VIP lifecycle scheduler (3d/24h reminders + clean expiry kick/unban).');
  await sleep(5000);

  while (running) {
    try {
      await sendRenewalReminders();
      await processExpiredSubscriptions();
      await recoverStaleOutboxLocks();
    } catch (err) {
      console.error('[membership-worker] Sweep error:', err);
    }
    await sleep(60_000);
  }

  await prisma.$disconnect();
  console.log('[membership-worker] Shutdown complete.');
}

main();
