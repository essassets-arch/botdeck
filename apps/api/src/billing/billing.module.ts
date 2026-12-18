import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  RawBodyRequest,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString } from 'class-validator';
import { Request } from 'express';
import { decryptSecret } from '@botdeck/configuration';
import { PrismaService } from '../prisma/prisma.service';
import { RazorpayService } from './razorpay.module';
import { TelegramApiService } from '../telegram/telegram.module';
import { AuditService } from '../common/audit.module';
import { CurrentUser, Public, RequestUser, Roles } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { AuthModule } from '../auth/auth.module';

class CreateUpgradeOrderDto {
  @IsString()
  planCode: string;
}

class VerifyUpgradeDto {
  @IsString()
  invoiceId: string;

  @IsString()
  razorpayOrderId: string;

  @IsString()
  razorpayPaymentId: string;

  @IsString()
  razorpaySignature: string;
}

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly razorpay: RazorpayService,
    private readonly telegram: TelegramApiService,
    private readonly audit: AuditService,
  ) {}

  async getOverview(organizationId: string) {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [org, plans, invoices, broadcastsThisMonth] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({
        where: { id: organizationId },
        include: {
          plan: true,
          _count: {
            select: {
              bots: true,
              subscribers: true,
              vipPlans: true,
              users: true,
            },
          },
        },
      }),
      this.prisma.saasPlan.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.saasInvoice.findMany({
        where: { organizationId },
        include: { plan: { select: { name: true, code: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.broadcastCampaign.count({
        where: {
          organizationId,
          createdAt: { gte: startOfMonth },
          status: { not: 'CANCELLED' },
        },
      }),
    ]);

    const paidInvoicesCount = invoices.filter((i) => i.status === 'PAID').length;
    const now = new Date();
    const expiresAt = org.planExpiresAt;
    let subscriptionState: 'ACTIVE' | 'TRIAL_PENDING' | 'EXPIRED' = 'ACTIVE';
    let daysRemaining: number | null = null;
    if (expiresAt !== null) {
      if (expiresAt > now) {
        subscriptionState = 'ACTIVE';
        daysRemaining = Math.max(1, Math.ceil((expiresAt.getTime() - now.getTime()) / 86400_000));
      } else {
        subscriptionState = paidInvoicesCount === 0 ? 'TRIAL_PENDING' : 'EXPIRED';
        daysRemaining = 0;
      }
    }
    const trialEligible = paidInvoicesCount === 0 && expiresAt !== null && expiresAt <= now;
    const isTrialActive =
      paidInvoicesCount === 1 &&
      invoices.some((i) => i.status === 'PAID' && i.totalInr === 99) &&
      expiresAt !== null &&
      expiresAt > now;

    return {
      organization: {
        id: org.id,
        name: org.name,
        gstin: org.gstin,
        billingAddress: org.billingAddress,
        billingEmail: org.billingEmail,
        planExpiresAt: org.planExpiresAt,
        plan: org.plan,
      },
      subscriptionState,
      daysRemaining,
      trialEligible,
      isTrialActive,
      usage: {
        bots: org._count.bots,
        subscribers: org._count.subscribers,
        vipPlans: org._count.vipPlans,
        teamMembers: org._count.users,
        broadcastsThisMonth,
      },
      plans,
      invoices,
    };
  }

  async createTrialOrder(user: RequestUser) {
    const paidCount = await this.prisma.saasInvoice.count({
      where: { organizationId: user.organizationId, status: 'PAID' },
    });
    if (paidCount > 0) {
      throw new BadRequestException(
        'The ₹99 7-Day Launch Trial is only available once per workspace. Choose a monthly plan below to continue.',
      );
    }

    const growthPlan =
      (await this.prisma.saasPlan.findUnique({ where: { code: 'growth' } })) ||
      (await this.prisma.saasPlan.findFirst({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }));
    if (!growthPlan) {
      throw new NotFoundException('SaaS plans are not initialized.');
    }

    // ₹99 total inclusive of 18% GST (₹84 base + ₹15 GST = ₹99 clean UPI checkout)
    const totalInr = 99;
    const subtotalInr = 84;
    const gstAmountInr = 15;
    const gstRate = 18;

    const credentials = await this.razorpay.getPlatformCredentials();
    const count = await this.prisma.saasInvoice.count();
    const year = new Date().getFullYear();
    const invoiceNumber = `BDK-${year}-${String(count + 1).padStart(5, '0')}`;

    const order = await this.razorpay.createOrder({
      amountInr: totalInr,
      receipt: invoiceNumber,
      notes: {
        type: 'TRIAL_99',
        organizationId: user.organizationId,
        planCode: growthPlan.code,
        invoiceNumber,
      },
      credentials,
    });

    const periodStart = new Date();
    const periodEnd = new Date(periodStart.getTime() + 7 * 86400 * 1000);

    const invoice = await this.prisma.saasInvoice.create({
      data: {
        organizationId: user.organizationId,
        planId: growthPlan.id,
        invoiceNumber,
        subtotalInr,
        gstRatePercent: gstRate,
        gstAmountInr,
        totalInr,
        status: 'PENDING',
        razorpayOrderId: order.id,
        periodStart,
        periodEnd,
      },
    });

    return {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      razorpayKeyId: credentials.keyId,
      planName: '7-Day Full-Access Trial (Growth Features)',
      subtotalInr,
      gstAmountInr,
      totalInr,
    };
  }

  async createUpgradeOrder(user: RequestUser, planCode: string) {
    const plan = await this.prisma.saasPlan.findUnique({
      where: { code: planCode.trim().toLowerCase() },
    });
    if (!plan || !plan.isActive) {
      throw new NotFoundException('Requested SaaS plan not found.');
    }

    const gstSetting = await this.prisma.systemSetting.findUnique({
      where: { key: 'platform.gst_rate_percent' },
    });
    const gstRate = gstSetting ? parseFloat(gstSetting.value) || 18 : 18;
    const subtotalInr = plan.priceInr;
    const gstAmountInr = Math.round((subtotalInr * gstRate) / 100);
    const totalInr = subtotalInr + gstAmountInr;

    const credentials = await this.razorpay.getPlatformCredentials();
    const count = await this.prisma.saasInvoice.count();
    const year = new Date().getFullYear();
    const invoiceNumber = `BDK-${year}-${String(count + 1).padStart(5, '0')}`;

    const order = await this.razorpay.createOrder({
      amountInr: totalInr,
      receipt: invoiceNumber,
      notes: {
        type: 'SAAS_UPGRADE',
        organizationId: user.organizationId,
        planCode: plan.code,
        invoiceNumber,
      },
      credentials,
    });

    const periodStart = new Date();
    const periodEnd = new Date(periodStart.getTime() + 30 * 86400 * 1000);

    const invoice = await this.prisma.saasInvoice.create({
      data: {
        organizationId: user.organizationId,
        planId: plan.id,
        invoiceNumber,
        subtotalInr,
        gstRatePercent: gstRate,
        gstAmountInr,
        totalInr,
        status: 'PENDING',
        razorpayOrderId: order.id,
        periodStart,
        periodEnd,
      },
    });

    return {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      razorpayKeyId: credentials.keyId,
      planName: plan.name,
      subtotalInr,
      gstAmountInr,
      totalInr,
    };
  }

  async verifyUpgradePayment(user: RequestUser, dto: VerifyUpgradeDto) {
    const invoice = await this.prisma.saasInvoice.findFirst({
      where: {
        id: dto.invoiceId,
        organizationId: user.organizationId,
        razorpayOrderId: dto.razorpayOrderId,
      },
      include: { plan: true },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice order not found.');
    }

    if (invoice.status === 'PAID') {
      return { status: 'PAID', invoice };
    }

    const credentials = await this.razorpay.getPlatformCredentials();
    const valid = this.razorpay.verifyPayment(
      dto.razorpayOrderId,
      dto.razorpayPaymentId,
      dto.razorpaySignature,
      credentials.keySecret,
    );

    if (!valid) {
      await this.prisma.saasInvoice.update({
        where: { id: invoice.id },
        data: { status: 'FAILED' },
      });
      throw new BadRequestException('Razorpay payment signature verification failed.');
    }

    const [updatedInvoice] = await this.prisma.$transaction([
      this.prisma.saasInvoice.update({
        where: { id: invoice.id },
        data: {
          status: 'PAID',
          razorpayPaymentId: dto.razorpayPaymentId,
          paidAt: new Date(),
        },
        include: { plan: true },
      }),
      this.prisma.organization.update({
        where: { id: user.organizationId },
        data: {
          planId: invoice.planId,
          planExpiresAt: invoice.periodEnd,
        },
      }),
    ]);

    await this.audit.log({
      organizationId: user.organizationId,
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'SAAS_PLAN_UPGRADED',
      resourceType: 'SaasInvoice',
      resourceId: invoice.id,
      metadata: { plan: invoice.plan.code, totalInr: invoice.totalInr },
    });

    await this.audit.notify({
      organizationId: user.organizationId,
      title: `Upgraded to ${invoice.plan.name}`,
      body: `Tax Invoice ${invoice.invoiceNumber} (₹${invoice.totalInr}) paid via Razorpay.`,
      type: 'BILLING',
      link: '/billing',
    });

    return { status: 'PAID', invoice: updatedInvoice };
  }

  async getPrintableInvoice(organizationId: string, invoiceId: string) {
    const invoice = await this.prisma.saasInvoice.findFirst({
      where: { id: invoiceId, organizationId },
      include: {
        plan: true,
        organization: {
          select: { name: true, gstin: true, billingAddress: true, billingEmail: true },
        },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found.');

    return {
      ...invoice,
      seller: {
        legalEntity: 'Emperor Smart Solutions',
        product: 'BotDeck SaaS Platform',
        country: 'India',
        sacCode: '998314',
        supportEmail: 'support@emperorsmartsolutions.com',
      },
    };
  }

  async handleRazorpayWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
    const credentials = await this.razorpay.getPlatformCredentials();
    if (!credentials.webhookSecret || !rawBody) {
      throw new BadRequestException('Webhook secret or raw payload unavailable.');
    }
    const ok = this.razorpay.verifyWebhook(rawBody, signature, credentials.webhookSecret);
    if (!ok) {
      throw new BadRequestException('Invalid Razorpay webhook signature.');
    }

    const event = JSON.parse(rawBody.toString('utf8')) as {
      event?: string;
      payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
    };

    if (event.event === 'payment.captured') {
      const entity = event.payload?.payment?.entity;
      if (entity?.order_id && entity?.id) {
        // 1. Finalize SaaS Upgrade / ₹99 7-Day Trial invoice
        const inv = await this.prisma.saasInvoice.findUnique({
          where: { razorpayOrderId: entity.order_id },
        });
        if (inv && inv.status !== 'PAID') {
          await this.prisma.$transaction([
            this.prisma.saasInvoice.update({
              where: { id: inv.id },
              data: { status: 'PAID', razorpayPaymentId: entity.id, paidAt: new Date() },
            }),
            this.prisma.organization.update({
              where: { id: inv.organizationId },
              data: { planId: inv.planId, planExpiresAt: inv.periodEnd },
            }),
          ]);
        }

        // 2. Fallback finalization for VIP Subscriptions if buyer closed browser mid-UPI
        const vipSub = await this.prisma.vipSubscription.findUnique({
          where: { razorpayOrderId: entity.order_id },
          include: { vipPlan: { include: { bot: true, chat: true } } },
        });
        if (vipSub && vipSub.status !== 'ACTIVE') {
          try {
            const botToken = decryptSecret(vipSub.vipPlan.bot.tokenEnc);
            const expireDateUnix = Math.floor(Date.now() / 1000) + 48 * 3600;
            const invite = await this.telegram.createChatInviteLink(botToken, {
              chat_id: vipSub.vipPlan.chat.telegramChatId,
              name: `VIP ${vipSub.buyerName.slice(0, 22)}`,
              member_limit: 1,
              expire_date: expireDateUnix,
            });
            const now = new Date();
            const expiresAt = vipSub.vipPlan.durationDays
              ? new Date(now.getTime() + vipSub.vipPlan.durationDays * 86400 * 1000)
              : null;

            await this.prisma.vipSubscription.update({
              where: { id: vipSub.id },
              data: {
                status: 'ACTIVE',
                razorpayPaymentId: entity.id,
                inviteLink: invite.invite_link,
                inviteLinkExpiresAt: new Date(expireDateUnix * 1000),
                startsAt: now,
                expiresAt,
              },
            });

            if (vipSub.telegramUserId) {
              const escHtml = (s: string) =>
                s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
              await this.telegram
                .sendMessage(botToken, {
                  chat_id: vipSub.telegramUserId,
                  text:
                    `✅ <b>Payment Confirmed — Welcome to ${escHtml(vipSub.vipPlan.name)}!</b>\n\n` +
                    `Tap your private 1-person invite link below to join <b>${escHtml(vipSub.vipPlan.chat.title)}</b> (valid for 48 hours):\n` +
                    `${invite.invite_link}` +
                    (expiresAt ? `\n\nAccess valid until: <b>${expiresAt.toDateString()}</b>` : ''),
                  parse_mode: 'HTML',
                })
                .catch(() => {});
            }

            await this.audit.notify({
              organizationId: vipSub.organizationId,
              title: 'New VIP Subscription Sale',
              body: `${vipSub.buyerName} purchased ${vipSub.vipPlan.name} (₹${vipSub.grossAmountInr}).`,
              type: 'VIP_SALE',
              link: '/vip',
            });
          } catch {
            // Best-effort invite minting via webhook; creator can resend invite from /dashboard/vip
          }
        }
      }
    }

    return { received: true };
  }
}

@ApiTags('Billing & GST Invoices')
@Controller('billing')
export class BillingController {
  constructor(private readonly service: BillingService) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard)
  @Get('overview')
  overview(@CurrentUser() user: RequestUser) {
    return this.service.getOverview(user.organizationId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('trial/order')
  createTrialOrder(@CurrentUser() user: RequestUser) {
    return this.service.createTrialOrder(user);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('upgrade/order')
  createOrder(@CurrentUser() user: RequestUser, @Body() dto: CreateUpgradeOrderDto) {
    return this.service.createUpgradeOrder(user, dto.planCode);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('upgrade/verify')
  verify(@CurrentUser() user: RequestUser, @Body() dto: VerifyUpgradeDto) {
    return this.service.verifyUpgradePayment(user, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard)
  @Get('invoices/:id')
  invoice(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.service.getPrintableInvoice(user.organizationId, id);
  }

  @Public()
  @Post('webhooks/razorpay')
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') sig: string | undefined,
  ) {
    return this.service.handleRazorpayWebhook(req.rawBody, sig);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [BillingController],
  providers: [BillingService],
})
export class BillingModule {}
