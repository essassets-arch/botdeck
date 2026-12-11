import {
  BadRequestException,
  Global,
  Injectable,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  decryptSecret,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '@botdeck/configuration';
import { PrismaService } from '../prisma/prisma.service';

export interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
  webhookSecret?: string;
  mode: 'PLATFORM' | 'TENANT_DIRECT';
}

export interface RazorpayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

@Injectable()
export class RazorpayService {
  constructor(private readonly prisma: PrismaService) {}

  async getPlatformCredentials(): Promise<RazorpayCredentials> {
    const rows = await this.prisma.systemSetting.findMany({
      where: {
        key: { in: ['razorpay.key_id', 'razorpay.key_secret_enc', 'razorpay.webhook_secret_enc'] },
      },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));

    const keyId = (map.get('razorpay.key_id') || process.env.RAZORPAY_KEY_ID || '').trim();
    const encSecret = map.get('razorpay.key_secret_enc') || '';
    const keySecret = encSecret
      ? decryptSecret(encSecret)
      : (process.env.RAZORPAY_KEY_SECRET || '').trim();

    const encWh = map.get('razorpay.webhook_secret_enc') || '';
    const webhookSecret = encWh
      ? decryptSecret(encWh)
      : (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim() || undefined;

    if (!keyId || !keySecret) {
      throw new ServiceUnavailableException(
        'Razorpay payment gateway is not configured yet. Configure live credentials in Super Admin Settings.',
      );
    }

    return { keyId, keySecret, webhookSecret, mode: 'PLATFORM' };
  }

  async getCredentialsForVipOrg(organizationId: string): Promise<RazorpayCredentials> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        useOwnRazorpay: true,
        razorpayKeyId: true,
        razorpayKeySecretEnc: true,
        razorpayWebhookSecretEnc: true,
      },
    });

    if (org?.useOwnRazorpay && org.razorpayKeyId && org.razorpayKeySecretEnc) {
      return {
        keyId: org.razorpayKeyId.trim(),
        keySecret: decryptSecret(org.razorpayKeySecretEnc),
        webhookSecret: org.razorpayWebhookSecretEnc
          ? decryptSecret(org.razorpayWebhookSecretEnc)
          : undefined,
        mode: 'TENANT_DIRECT',
      };
    }

    return this.getPlatformCredentials();
  }

  async createOrder(params: {
    amountInr: number;
    receipt: string;
    notes?: Record<string, string>;
    credentials: RazorpayCredentials;
  }): Promise<RazorpayOrderResult> {
    if (!Number.isInteger(params.amountInr) || params.amountInr < 1) {
      throw new BadRequestException('Order amount must be a positive whole INR value.');
    }

    const auth = Buffer.from(
      `${params.credentials.keyId}:${params.credentials.keySecret}`,
    ).toString('base64');

    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: params.amountInr * 100, // paise
        currency: 'INR',
        receipt: params.receipt.slice(0, 40),
        notes: params.notes ?? {},
      }),
      signal: AbortSignal.timeout(15000),
    });

    const data = (await response.json().catch(() => ({}))) as RazorpayOrderResult & {
      error?: { description?: string };
    };

    if (!response.ok || !data.id) {
      throw new BadRequestException(
        data.error?.description || 'Failed to create Razorpay payment order.',
      );
    }

    return data;
  }

  verifyPayment(
    orderId: string,
    paymentId: string,
    signature: string,
    keySecret: string,
  ): boolean {
    return verifyRazorpayPaymentSignature(orderId, paymentId, signature, keySecret);
  }

  verifyWebhook(rawBody: string | Buffer, signature: string | undefined, secret: string): boolean {
    return verifyRazorpayWebhookSignature(rawBody, signature, secret);
  }
}

@Global()
@Module({
  providers: [RazorpayService],
  exports: [RazorpayService],
})
export class RazorpayModule {}
