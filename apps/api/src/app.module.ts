import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './common/audit.module';
import { TelegramModule } from './telegram/telegram.module';
import { RazorpayModule } from './billing/razorpay.module';
import { RateLimitMiddleware } from './common/middleware/rate-limit.middleware';
import { AuthModule } from './auth/auth.module';
import { BotsModule } from './bots/bots.module';
import { VipModule } from './vip/vip.module';
import { JoinFunnelsModule } from './join-funnels/join-funnels.module';
import { AutomationsModule } from './automations/automations.module';
import { AiAgentModule } from './ai-agent/ai-agent.module';
import { InboxModule } from './inbox/inbox.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { BillingModule } from './billing/billing.module';
import { SettingsModule } from './settings/settings.module';
import { PublicModule } from './public/public.module';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    TelegramModule,
    RazorpayModule,
    AuthModule,
    BotsModule,
    VipModule,
    JoinFunnelsModule,
    AutomationsModule,
    AiAgentModule,
    InboxModule,
    WebhooksModule,
    CampaignsModule,
    BillingModule,
    SettingsModule,
    PublicModule,
    AdminModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RateLimitMiddleware).forRoutes('*');
  }
}
