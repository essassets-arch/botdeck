import { PrismaClient } from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

async function main() {
  // 1. Upsert the 3 core SaaS plans ONLY (zero fake tenant/demo data)
  const plans = [
    {
      code: 'starter',
      name: 'Starter',
      description: 'For coaches & creators launching paid Telegram VIP channels with 0% commission on your own Razorpay.',
      priceInr: 999,
      interval: 'MONTHLY',
      maxBots: 2,
      maxSubscribers: 10000,
      maxVipPlans: 5,
      maxTeamMembers: 3,
      maxBroadcastsPerMonth: 30,
      aiAgentEnabled: false,
      businessModeEnabled: false,
      apiAccessEnabled: false,
      platformFeePercent: 5.0,
      sortOrder: 1,
      features: [
        'Up to 2 Official Telegram Bots',
        '10,000 Active Subscribers',
        '5 Paid VIP Plans + Own Razorpay (0% Commission) & Manual UPI Pass',
        'Request-to-Join Lead Funnels & Auto-DM',
        'Multi-Button Interactive Menus & Group Shield',
        '30 Broadcasts / month (₹0 message fees)',
        '3 Shared Team Inbox Seats',
      ],
    },
    {
      code: 'growth',
      name: 'Growth',
      description: 'For scaling communities, coaching academies & signal groups needing 24/7 AI Sales Closer & Business Mode.',
      priceInr: 2499,
      interval: 'MONTHLY',
      maxBots: 10,
      maxSubscribers: 100000,
      maxVipPlans: 25,
      maxTeamMembers: 10,
      maxBroadcastsPerMonth: 200,
      aiAgentEnabled: true,
      businessModeEnabled: true,
      apiAccessEnabled: true,
      platformFeePercent: 3.0,
      sortOrder: 2,
      features: [
        'Up to 10 Official Telegram Bots',
        '100,000 Active Subscribers',
        '25 Paid VIP Plans + Own Razorpay (0% Fee) or 3% Platform Checkout',
        '24/7 AI Sales Assistant (Gemini / OpenAI) + Human Handoff',
        'Telegram Business Mode Auto-Replies in Founder DMs',
        '200 Broadcasts / month (₹0 message fees)',
        'Integration API Keys & 10 Team Seats',
      ],
    },
    {
      code: 'enterprise',
      name: 'Enterprise',
      description: 'For high-volume academies, media brands & agencies managing multiple paid communities at scale.',
      priceInr: 7999,
      interval: 'MONTHLY',
      maxBots: 50,
      maxSubscribers: 1000000,
      maxVipPlans: 250,
      maxTeamMembers: 50,
      maxBroadcastsPerMonth: 2000,
      aiAgentEnabled: true,
      businessModeEnabled: true,
      apiAccessEnabled: true,
      platformFeePercent: 1.5,
      sortOrder: 3,
      features: [
        'Up to 50 Official Telegram Bots',
        '1,000,000 Active Subscribers',
        '250 Paid VIP Plans + 0% Own Razorpay (or 1.5% Platform Fee)',
        'Priority 24/7 AI Closer & Telegram Business Mode',
        '2,000 Broadcasts / month with Dedicated Priority Delivery',
        'Full Integration API, Audit Trail & 50 Team Seats',
        'Priority Support & Printable GST Tax Invoicing',
      ],
    },
  ];

  for (const plan of plans) {
    await prisma.saasPlan.upsert({
      where: { code: plan.code },
      create: plan,
      update: {},
    });
  }

  // 2. Default SystemSetting rows with update: {} so live Admin edits persist across restarts
  const defaultSettings = [
    {
      key: 'platform.name',
      value: 'BotDeck',
      isSecret: false,
      description: 'Public platform name',
    },
    {
      key: 'platform.legal_entity',
      value: 'Emperor Smart Solutions',
      isSecret: false,
      description: 'Legal entity printed on GST tax invoices',
    },
    {
      key: 'platform.support_email',
      value: 'support@emperorsmartsolutions.com',
      isSecret: false,
      description: 'Customer support email',
    },
    {
      key: 'platform.sales_email',
      value: 'sales@emperorsmartsolutions.com',
      isSecret: false,
      description: 'Enterprise sales email',
    },
    {
      key: 'platform.gst_rate_percent',
      value: '18',
      isSecret: false,
      description: 'GST percentage applied on SaaS tax invoices',
    },
    {
      key: 'platform.default_vip_commission_percent',
      value: '5',
      isSecret: false,
      description: 'Default platform commission percentage on Platform Razorpay VIP sales',
    },
    {
      key: 'razorpay.key_id',
      value: process.env.RAZORPAY_KEY_ID || '',
      isSecret: false,
      description: 'Platform Razorpay Key ID (live or test)',
    },
    {
      key: 'razorpay.key_secret_enc',
      value: '',
      isSecret: true,
      description: 'AES-256-GCM encrypted Platform Razorpay Key Secret',
    },
    {
      key: 'razorpay.webhook_secret_enc',
      value: '',
      isSecret: true,
      description: 'AES-256-GCM encrypted Platform Razorpay Webhook Secret',
    },
  ];

  for (const setting of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      create: setting,
      update: {},
    });
  }

  // 3. Bootstrap initial Super Admin ONLY when count({ isSuperAdmin: true }) === 0
  const existingSuperAdmins = await prisma.user.count({
    where: { isSuperAdmin: true },
  });

  if (existingSuperAdmins === 0) {
    const enterprisePlan = await prisma.saasPlan.findUniqueOrThrow({
      where: { code: 'enterprise' },
    });

    const adminEmail = (process.env.SUPER_ADMIN_EMAIL || 'admin@emperorsmartsolutions.com')
      .trim()
      .toLowerCase();
    const adminPassword =
      process.env.SUPER_ADMIN_PASSWORD || crypto.randomBytes(18).toString('base64url');

    const rootOrg = await prisma.organization.upsert({
      where: { slug: 'emperor-smart-solutions' },
      create: {
        name: 'Emperor Smart Solutions',
        slug: 'emperor-smart-solutions',
        planId: enterprisePlan.id,
        billingEmail: adminEmail,
      },
      update: {},
    });

    await prisma.user.create({
      data: {
        organizationId: rootOrg.id,
        email: adminEmail,
        passwordHash: hashPasswordScrypt(adminPassword),
        fullName: 'Platform Super Admin',
        role: 'OWNER',
        isSuperAdmin: true,
        isActive: true,
      },
    });

    console.log(`[seed] Bootstrapped initial Super Admin: ${adminEmail}`);
  } else {
    console.log(`[seed] Super Admin already exists (${existingSuperAdmins}); skipping bootstrap.`);
  }

  console.log('[seed] BotDeck seed completed cleanly.');
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
