import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, VipBillingCycle } from '@prisma/client';
import * as crypto from 'crypto';
import { decryptSecret } from '@botdeck/configuration';
import { sanitizeSlug } from '@botdeck/validation';
import { PrismaService } from '../prisma/prisma.service';
import { RazorpayService } from '../billing/razorpay.module';
import { TelegramApiService } from '../telegram/telegram.module';
import { AuditService } from '../common/audit.module';
import { RequestUser } from '../common/decorators/auth.decorators';

function resolveDurationDays(cycle: VipBillingCycle): number | null {
  switch (cycle) {
    case 'MONTHLY':
      return 30;
    case 'QUARTERLY':
      return 90;
    case 'YEARLY':
      return 365;
    case 'ONE_TIME':
      return null;
  }
}

@Injectable()
export class VipService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly razorpay: RazorpayService,
    private readonly telegram: TelegramApiService,
    private readonly audit: AuditService,
  ) {}

  async listPlans(organizationId: string) {
    return this.prisma.vipPlan.findMany({
      where: { organizationId },
      include: {
        bot: { select: { id: true, username: true, firstName: true } },
        chat: {
          select: {
            id: true,
            title: true,
            type: true,
            canInviteUsers: true,
            canRestrictMembers: true,
          },
        },
        _count: { select: { subscriptions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPlan(
    user: RequestUser,
    dto: {
      botId: string;
      chatId: string;
      name: string;
      slug?: string;
      description: string;
      benefits?: string[];
      billingCycle: VipBillingCycle;
      priceInr: number;
    },
  ) {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.organizationId },
      include: { plan: true, _count: { select: { vipPlans: true } } },
    });

    if (org._count.vipPlans >= org.plan.maxVipPlans) {
      throw new BadRequestException(
        `Your ${org.plan.name} plan allows up to ${org.plan.maxVipPlans} VIP plans.`,
      );
    }

    const chat = await this.prisma.telegramChat.findFirst({
      where: { id: dto.chatId, botId: dto.botId, organizationId: user.organizationId },
    });
    if (!chat) {
      throw new NotFoundException('Target Channel/Group not found for this bot.');
    }

    const baseSlug = sanitizeSlug(dto.slug || dto.name) || 'vip-access';
    const existingSlug = await this.prisma.vipPlan.findUnique({ where: { slug: baseSlug } });
    const slug = existingSlug ? `${baseSlug}-${crypto.randomBytes(2).toString('hex')}` : baseSlug;

    const plan = await this.prisma.vipPlan.create({
      data: {
        organizationId: user.organizationId,
        botId: dto.botId,
        chatId: dto.chatId,
        name: dto.name.trim(),
        slug,
        description: dto.description.trim(),
        benefits: (dto.benefits ?? []).filter((b) => b.trim().length > 0),
        billingCycle: dto.billingCycle,
        durationDays: resolveDurationDays(dto.billingCycle),
        priceInr: Math.round(dto.priceInr),
        isActive: true,
      },
      include: {
        bot: { select: { id: true, username: true } },
        chat: { select: { id: true, title: true, type: true } },
      },
    });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'VIP_PLAN_CREATED',
      resourceType: 'VipPlan',
      resourceId: plan.id,
      metadata: { slug: plan.slug, priceInr: plan.priceInr },
    });

    return plan;
  }

  async updatePlan(
    user: RequestUser,
    planId: string,
    dto: {
      name?: string;
      description?: string;
      benefits?: string[];
      priceInr?: number;
      isActive?: boolean;
    },
  ) {
    const plan = await this.prisma.vipPlan.findFirst({
      where: { id: planId, organizationId: user.organizationId },
    });
    if (!plan) {
      throw new NotFoundException('VIP plan not found.');
    }

    return this.prisma.vipPlan.update({
      where: { id: plan.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.benefits !== undefined ? { benefits: dto.benefits } : {}),
        ...(dto.priceInr !== undefined ? { priceInr: Math.round(dto.priceInr) } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async deletePlan(user: RequestUser, planId: string) {
    const plan = await this.prisma.vipPlan.findFirst({
      where: { id: planId, organizationId: user.organizationId },
    });
    if (!plan) {
      throw new NotFoundException('VIP plan not found.');
    }
    await this.prisma.vipPlan.delete({ where: { id: plan.id } });
    return { ok: true };
  }

  async listSubscriptions(organizationId: string, status?: string) {
    return this.prisma.vipSubscription.findMany({
      where: {
        organizationId,
        ...(status ? { status: status as Prisma.EnumVipSubscriptionStatusFilter } : {}),
      },
      include: {
        vipPlan: {
          select: {
            id: true,
            name: true,
            slug: true,
            billingCycle: true,
            chat: { select: { title: true, type: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async revokeSubscription(user: RequestUser, subscriptionId: string) {
    const sub = await this.prisma.vipSubscription.findFirst({
      where: { id: subscriptionId, organizationId: user.organizationId },
      include: { vipPlan: { include: { bot: true, chat: true } } },
    });
    if (!sub) {
      throw new NotFoundException('VIP subscription not found.');
    }

    const token = decryptSecret(sub.vipPlan.bot.tokenEnc);
    if (sub.telegramUserId) {
      try {
        await this.telegram.banChatMember(token, sub.vipPlan.chat.telegramChatId, sub.telegramUserId);
        await this.telegram.unbanChatMember(
          token,
          sub.vipPlan.chat.telegramChatId,
          sub.telegramUserId,
        );
      } catch {
        // User may have already left chat
      }
    }

    return this.prisma.vipSubscription.update({
      where: { id: sub.id },
      data: { status: 'REVOKED', removedAt: new Date() },
    });
  }

  async regenerateInviteLink(user: RequestUser, subscriptionId: string) {
    const sub = await this.prisma.vipSubscription.findFirst({
      where: { id: subscriptionId, organizationId: user.organizationId, status: 'ACTIVE' },
      include: { vipPlan: { include: { bot: true, chat: true } } },
    });
    if (!sub) {
      throw new NotFoundException('Active VIP subscription not found.');
    }

    const token = decryptSecret(sub.vipPlan.bot.tokenEnc);
    const expireDateUnix = Math.floor(Date.now() / 1000) + 48 * 3600;
    const invite = await this.telegram.createChatInviteLink(token, {
      chat_id: sub.vipPlan.chat.telegramChatId,
      name: `VIP ${sub.buyerName.slice(0, 20)}`,
      member_limit: 1,
      expire_date: expireDateUnix,
    });

    const updated = await this.prisma.vipSubscription.update({
      where: { id: sub.id },
      data: {
        inviteLink: invite.invite_link,
        inviteLinkExpiresAt: new Date(expireDateUnix * 1000),
      },
    });

    if (sub.telegramUserId) {
      try {
        await this.telegram.sendMessage(token, {
          chat_id: sub.telegramUserId,
          text: `Here is your refreshed 1-person VIP invite link for <b>${sub.vipPlan.chat.title}</b> (expires in 48 hours):\n${invite.invite_link}`,
          parse_mode: 'HTML',
        });
      } catch {
        // Subscriber may not have started bot DM yet
      }
    }

    return updated;
  }

  async grantManualSubscription(
    user: RequestUser,
    dto: {
      vipPlanId: string;
      buyerName: string;
      buyerEmail: string;
      buyerPhone?: string;
      telegramUserId?: string;
      telegramUsername?: string;
      paymentReference?: string;
      customDurationDays?: number;
    },
  ) {
    const plan = await this.prisma.vipPlan.findFirst({
      where: { id: dto.vipPlanId, organizationId: user.organizationId },
      include: { bot: true, chat: true },
    });
    if (!plan) {
      throw new NotFoundException('VIP plan not found.');
    }

    const botToken = decryptSecret(plan.bot.tokenEnc);
    const expireDateUnix = Math.floor(Date.now() / 1000) + 48 * 3600;
    const invite = await this.telegram.createChatInviteLink(botToken, {
      chat_id: plan.chat.telegramChatId,
      name: `Manual ${dto.buyerName.trim().slice(0, 20)}`,
      member_limit: 1,
      expire_date: expireDateUnix,
    });

    const durationDays =
      dto.customDurationDays !== undefined && dto.customDurationDays > 0
        ? Math.round(dto.customDurationDays)
        : plan.durationDays;

    const now = new Date();
    const expiresAt = durationDays
      ? new Date(now.getTime() + durationDays * 86400 * 1000)
      : null;

    let subscriberId: string | null = null;
    const cleanTgId = dto.telegramUserId?.trim() || null;
    if (cleanTgId) {
      const sub = await this.prisma.telegramSubscriber.findUnique({
        where: { botId_telegramUserId: { botId: plan.botId, telegramUserId: cleanTgId } },
      });
      subscriberId = sub?.id ?? null;
    }

    const refSuffix = dto.paymentReference?.trim()
      ? `manual_${dto.paymentReference.trim().slice(0, 24)}_${crypto.randomBytes(2).toString('hex')}`
      : `manual_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

    const created = await this.prisma.vipSubscription.create({
      data: {
        organizationId: user.organizationId,
        vipPlanId: plan.id,
        subscriberId,
        telegramUserId: cleanTgId,
        telegramUsername: dto.telegramUsername?.replace(/^@/, '').trim() || null,
        buyerName: dto.buyerName.trim(),
        buyerEmail: dto.buyerEmail.trim().toLowerCase(),
        buyerPhone: dto.buyerPhone?.trim() || null,
        status: 'ACTIVE',
        paymentMode: 'TENANT_DIRECT',
        razorpayPaymentId: refSuffix,
        grossAmountInr: plan.priceInr,
        platformFeePercent: 0,
        platformFeeInr: 0,
        creatorNetInr: plan.priceInr,
        inviteLink: invite.invite_link,
        inviteLinkExpiresAt: new Date(expireDateUnix * 1000),
        startsAt: now,
        expiresAt,
      },
      include: { vipPlan: { select: { name: true, chat: { select: { title: true } } } } },
    });

    if (cleanTgId) {
      await this.telegram
        .sendMessage(botToken, {
          chat_id: cleanTgId,
          text:
            `✅ <b>VIP Access Unlocked — Welcome to ${plan.name}!</b>\n\n` +
            `Tap your private 1-person invite link below to join <b>${plan.chat.title}</b> (valid for 48 hours):\n` +
            `${invite.invite_link}` +
            (expiresAt ? `\n\nAccess valid until: <b>${expiresAt.toDateString()}</b>` : ''),
          parse_mode: 'HTML',
        })
        .catch(() => {});
    }

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'VIP_MANUAL_PASS_GRANTED',
      resourceType: 'VipSubscription',
      resourceId: created.id,
      metadata: {
        planName: plan.name,
        buyerName: created.buyerName,
        paymentReference: dto.paymentReference || null,
      },
    });

    return created;
  }

  async getPayoutLedger(organizationId: string) {
    const [platformSales, payouts] = await Promise.all([
      this.prisma.vipSubscription.aggregate({
        where: {
          organizationId,
          paymentMode: 'PLATFORM',
          status: { in: ['ACTIVE', 'EXPIRED', 'REVOKED'] },
          razorpayPaymentId: { not: null },
        },
        _sum: { grossAmountInr: true, platformFeeInr: true, creatorNetInr: true },
        _count: true,
      }),
      this.prisma.creatorPayout.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const totalEarnedNetInr = platformSales._sum.creatorNetInr ?? 0;
    const totalGrossInr = platformSales._sum.grossAmountInr ?? 0;
    const totalPlatformFeeInr = platformSales._sum.platformFeeInr ?? 0;

    const reservedOrPaid = payouts
      .filter((p) => p.status !== 'REJECTED')
      .reduce((acc, p) => acc + p.amountInr, 0);

    const paidTotal = payouts
      .filter((p) => p.status === 'PAID')
      .reduce((acc, p) => acc + p.amountInr, 0);

    const availableBalanceInr = Math.max(0, totalEarnedNetInr - reservedOrPaid);

    return {
      totalGrossInr,
      totalPlatformFeeInr,
      totalEarnedNetInr,
      paidTotalInr: paidTotal,
      availableBalanceInr,
      salesCount: platformSales._count,
      payouts,
    };
  }

  async requestPayout(
    user: RequestUser,
    dto: {
      amountInr: number;
      accountHolder: string;
      upiId?: string;
      accountNumber?: string;
      ifsc?: string;
    },
  ) {
    const ledger = await this.getPayoutLedger(user.organizationId);
    const amount = Math.round(dto.amountInr);

    if (amount < 500) {
      throw new BadRequestException('Minimum payout withdrawal amount is ₹500.');
    }
    if (amount > ledger.availableBalanceInr) {
      throw new BadRequestException(
        `Requested amount exceeds available creator balance (₹${ledger.availableBalanceInr}).`,
      );
    }

    const payout = await this.prisma.creatorPayout.create({
      data: {
        organizationId: user.organizationId,
        amountInr: amount,
        status: 'REQUESTED',
        bankDetails: {
          accountHolder: dto.accountHolder.trim(),
          upiId: dto.upiId?.trim() || null,
          accountNumber: dto.accountNumber?.trim() || null,
          ifsc: dto.ifsc?.trim().toUpperCase() || null,
        },
      },
    });

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'CREATOR_PAYOUT_REQUESTED',
      resourceType: 'CreatorPayout',
      resourceId: payout.id,
      metadata: { amountInr: amount },
    });

    return payout;
  }

  // ---------------- PUBLIC HOSTED VIP CHECKOUT ----------------

  async getPublicPlanBySlug(slug: string) {
    const plan = await this.prisma.vipPlan.findUnique({
      where: { slug },
      include: {
        organization: { select: { name: true, isSuspended: true } },
        bot: { select: { username: true, firstName: true, isActive: true } },
        chat: { select: { title: true, type: true, memberCount: true } },
      },
    });

    if (!plan || !plan.isActive || plan.organization.isSuspended || !plan.bot.isActive) {
      throw new NotFoundException('This VIP membership plan is unavailable.');
    }

    return {
      id: plan.id,
      slug: plan.slug,
      name: plan.name,
      description: plan.description,
      benefits: Array.isArray(plan.benefits) ? plan.benefits : [],
      billingCycle: plan.billingCycle,
      durationDays: plan.durationDays,
      priceInr: plan.priceInr,
      currency: plan.currency,
      creatorName: plan.organization.name,
      botUsername: plan.bot.username,
      chatTitle: plan.chat.title,
      chatType: plan.chat.type,
      memberCount: plan.chat.memberCount,
    };
  }

  async createPublicCheckoutOrder(
    slug: string,
    dto: {
      buyerName: string;
      buyerEmail: string;
      buyerPhone?: string;
      telegramUserId?: string;
      telegramUsername?: string;
    },
  ) {
    const plan = await this.prisma.vipPlan.findUnique({
      where: { slug },
      include: {
        organization: { include: { plan: true } },
        bot: true,
        chat: true,
      },
    });

    if (!plan || !plan.isActive || plan.organization.isSuspended || !plan.bot.isActive) {
      throw new NotFoundException('This VIP membership plan is unavailable.');
    }

    const credentials = await this.razorpay.getCredentialsForVipOrg(plan.organizationId);

    // Determine commission %
    let feePercent = 0;
    if (credentials.mode === 'PLATFORM') {
      const defaultSetting = await this.prisma.systemSetting.findUnique({
        where: { key: 'platform.default_vip_commission_percent' },
      });
      const fallbackFee = defaultSetting ? parseFloat(defaultSetting.value) || 5.0 : 5.0;
      feePercent =
        plan.organization.commissionOverridePercent ??
        plan.organization.plan.platformFeePercent ??
        fallbackFee;
    }

    const gross = plan.priceInr;
    const platformFeeInr = Math.round((gross * feePercent) / 100);
    const creatorNetInr = Math.max(0, gross - platformFeeInr);

    // Match subscriber if telegramUserId provided
    let subscriberId: string | null = null;
    if (dto.telegramUserId) {
      const sub = await this.prisma.telegramSubscriber.findUnique({
        where: {
          botId_telegramUserId: {
            botId: plan.botId,
            telegramUserId: dto.telegramUserId.trim(),
          },
        },
      });
      subscriberId = sub?.id ?? null;
    }

    const receipt = `vip_${plan.id.slice(-8)}_${Date.now().toString(36)}`;
    const order = await this.razorpay.createOrder({
      amountInr: gross,
      receipt,
      notes: {
        type: 'VIP_SUBSCRIPTION',
        vipPlanId: plan.id,
        organizationId: plan.organizationId,
      },
      credentials,
    });

    const subscription = await this.prisma.vipSubscription.create({
      data: {
        organizationId: plan.organizationId,
        vipPlanId: plan.id,
        subscriberId,
        telegramUserId: dto.telegramUserId?.trim() || null,
        telegramUsername: dto.telegramUsername?.replace(/^@/, '').trim() || null,
        buyerName: dto.buyerName.trim(),
        buyerEmail: dto.buyerEmail.trim().toLowerCase(),
        buyerPhone: dto.buyerPhone?.trim() || null,
        status: 'PENDING',
        paymentMode: credentials.mode,
        razorpayOrderId: order.id,
        grossAmountInr: gross,
        platformFeePercent: feePercent,
        platformFeeInr,
        creatorNetInr,
      },
    });

    return {
      subscriptionId: subscription.id,
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      razorpayKeyId: credentials.keyId,
      planName: plan.name,
      creatorName: plan.organization.name,
    };
  }

  async verifyPublicCheckoutPayment(dto: {
    subscriptionId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) {
    const sub = await this.prisma.vipSubscription.findUnique({
      where: { id: dto.subscriptionId },
      include: {
        vipPlan: { include: { bot: true, chat: true } },
        organization: true,
      },
    });

    if (!sub || sub.razorpayOrderId !== dto.razorpayOrderId) {
      throw new NotFoundException('Payment order record not found.');
    }

    if (sub.status === 'ACTIVE' && sub.inviteLink) {
      return {
        status: 'ACTIVE',
        inviteLink: sub.inviteLink,
        expiresAt: sub.expiresAt,
        chatTitle: sub.vipPlan.chat.title,
      };
    }

    const credentials =
      sub.paymentMode === 'TENANT_DIRECT'
        ? await this.razorpay.getCredentialsForVipOrg(sub.organizationId)
        : await this.razorpay.getPlatformCredentials();

    const valid = this.razorpay.verifyPayment(
      dto.razorpayOrderId,
      dto.razorpayPaymentId,
      dto.razorpaySignature,
      credentials.keySecret,
    );

    if (!valid) {
      await this.prisma.vipSubscription.update({
        where: { id: sub.id },
        data: { status: 'FAILED' },
      });
      throw new BadRequestException('Razorpay payment signature verification failed.');
    }

    // Payment verified via HMAC-SHA256 timingSafeEqual -> create 1-person 48h Telegram invite link
    const botToken = decryptSecret(sub.vipPlan.bot.tokenEnc);
    const expireDateUnix = Math.floor(Date.now() / 1000) + 48 * 3600;
    const invite = await this.telegram.createChatInviteLink(botToken, {
      chat_id: sub.vipPlan.chat.telegramChatId,
      name: `VIP ${sub.buyerName.slice(0, 22)}`,
      member_limit: 1,
      expire_date: expireDateUnix,
    });

    const now = new Date();
    const expiresAt = sub.vipPlan.durationDays
      ? new Date(now.getTime() + sub.vipPlan.durationDays * 86400 * 1000)
      : null;

    const activated = await this.prisma.vipSubscription.update({
      where: { id: sub.id },
      data: {
        status: 'ACTIVE',
        razorpayPaymentId: dto.razorpayPaymentId,
        inviteLink: invite.invite_link,
        inviteLinkExpiresAt: new Date(expireDateUnix * 1000),
        startsAt: now,
        expiresAt,
      },
    });

    // Deliver unique invite link via Telegram DM if we know telegramUserId
    if (activated.telegramUserId) {
      try {
        await this.telegram.sendMessage(botToken, {
          chat_id: activated.telegramUserId,
          text:
            `✅ <b>Payment Confirmed — Welcome to ${sub.vipPlan.name}!</b>\n\n` +
            `Tap your private 1-person invite link below to join <b>${sub.vipPlan.chat.title}</b> (valid for 48 hours):\n` +
            `${invite.invite_link}` +
            (expiresAt ? `\n\nAccess valid until: <b>${expiresAt.toDateString()}</b>` : ''),
          parse_mode: 'HTML',
        });
      } catch {
        // User will still see link immediately on checkout confirmation screen
      }
    }

    await this.audit.notify({
      organizationId: sub.organizationId,
      title: 'New VIP Subscription Sale',
      body: `${sub.buyerName} purchased ${sub.vipPlan.name} (₹${sub.grossAmountInr}).`,
      type: 'VIP_SALE',
      link: '/vip',
    });

    return {
      status: 'ACTIVE',
      inviteLink: activated.inviteLink,
      inviteLinkExpiresAt: activated.inviteLinkExpiresAt,
      expiresAt: activated.expiresAt,
      chatTitle: sub.vipPlan.chat.title,
      planName: sub.vipPlan.name,
      botUsername: sub.vipPlan.bot.username,
    };
  }
}
