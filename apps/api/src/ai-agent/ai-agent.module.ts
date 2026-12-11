import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { decryptSecret, encryptSecret } from '@botdeck/configuration';
import { isSafeHttpUrl } from '@botdeck/validation';
import { PrismaService } from '../prisma/prisma.service';
import { CurrentUser, RequestUser, Roles } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { AuthModule } from '../auth/auth.module';

class UpsertAiConfigDto {
  @IsString()
  botId: string;

  @IsBoolean()
  isEnabled: boolean;

  @IsBoolean()
  enableBotDm: boolean;

  @IsBoolean()
  enableBusinessMode: boolean;

  @IsString()
  endpointUrl: string;

  @IsOptional()
  @IsString()
  apiKey?: string;

  @IsString()
  modelName: string;

  @IsString()
  systemPrompt: string;

  @IsOptional()
  @IsString()
  knowledgeBaseText?: string;

  @IsNumber()
  @Min(0)
  @Max(2)
  temperature: number;

  @IsInt()
  @Min(64)
  @Max(4096)
  maxTokens: number;

  @IsOptional()
  @IsArray()
  handoffKeywords?: string[];

  @IsOptional()
  @IsString()
  handoffMessage?: string;
}

class TestAiDto {
  @IsString()
  botId: string;

  @IsString()
  prompt: string;
}

@Injectable()
export class AiAgentService {
  private readonly logger = new Logger(AiAgentService.name);

  constructor(private readonly prisma: PrismaService) {}

  async listConfigs(organizationId: string) {
    const configs = await this.prisma.aiAgentConfig.findMany({
      where: { organizationId },
      include: { bot: { select: { id: true, username: true, firstName: true } } },
    });

    return configs.map((c) => ({
      ...c,
      apiKeyEnc: undefined,
      hasApiKey: Boolean(c.apiKeyEnc),
    }));
  }

  async listBusinessConnections(organizationId: string) {
    return this.prisma.telegramBusinessConnection.findMany({
      where: { organizationId },
      include: { bot: { select: { id: true, username: true, firstName: true } } },
      orderBy: { connectedAt: 'desc' },
    });
  }

  async upsertConfig(user: RequestUser, dto: UpsertAiConfigDto) {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.organizationId },
      include: { plan: true },
    });
    if (!user.isSuperAdmin && !org.plan.aiAgentEnabled) {
      throw new BadRequestException(
        '24/7 AI Sales Assistant & Telegram Business Mode are included in the Growth (₹2,499/mo) and Enterprise plans. Upgrade in Billing to unlock.',
      );
    }

    const bot = await this.prisma.telegramBot.findFirst({
      where: { id: dto.botId, organizationId: user.organizationId },
    });
    if (!bot) throw new NotFoundException('Bot not found.');

    if (!isSafeHttpUrl(dto.endpointUrl.trim())) {
      throw new BadRequestException('Endpoint URL must be a valid http(s) URL.');
    }

    const existing = await this.prisma.aiAgentConfig.findUnique({ where: { botId: bot.id } });
    const apiKeyEnc =
      dto.apiKey && dto.apiKey.trim().length > 0
        ? encryptSecret(dto.apiKey.trim())
        : existing?.apiKeyEnc ?? null;

    const handoffKeywords = (dto.handoffKeywords ?? ['human', 'agent', 'support', 'refund'])
      .map((k) => String(k).trim().toLowerCase())
      .filter(Boolean);

    const saved = await this.prisma.aiAgentConfig.upsert({
      where: { botId: bot.id },
      create: {
        organizationId: user.organizationId,
        botId: bot.id,
        isEnabled: dto.isEnabled,
        enableBotDm: dto.enableBotDm,
        enableBusinessMode: dto.enableBusinessMode,
        endpointUrl: dto.endpointUrl.trim(),
        apiKeyEnc,
        modelName: dto.modelName.trim(),
        systemPrompt: dto.systemPrompt.trim(),
        knowledgeBaseText: dto.knowledgeBaseText?.trim() ?? '',
        temperature: dto.temperature,
        maxTokens: dto.maxTokens,
        handoffKeywords,
        handoffMessage:
          dto.handoffMessage?.trim() ||
          'I have notified our team. A human specialist will assist you shortly.',
      },
      update: {
        isEnabled: dto.isEnabled,
        enableBotDm: dto.enableBotDm,
        enableBusinessMode: dto.enableBusinessMode,
        endpointUrl: dto.endpointUrl.trim(),
        apiKeyEnc,
        modelName: dto.modelName.trim(),
        systemPrompt: dto.systemPrompt.trim(),
        knowledgeBaseText: dto.knowledgeBaseText?.trim() ?? '',
        temperature: dto.temperature,
        maxTokens: dto.maxTokens,
        handoffKeywords,
        ...(dto.handoffMessage !== undefined ? { handoffMessage: dto.handoffMessage.trim() } : {}),
      },
    });

    return {
      ...saved,
      apiKeyEnc: undefined,
      hasApiKey: Boolean(saved.apiKeyEnc),
    };
  }

  async generateReply(params: {
    botId: string;
    subscriberContext: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    userMessage: string;
  }): Promise<{ reply: string | null; handoffTriggered: boolean; handoffMessage?: string }> {
    const config = await this.prisma.aiAgentConfig.findUnique({ where: { botId: params.botId } });
    if (!config || !config.isEnabled) {
      return { reply: null, handoffTriggered: false };
    }

    const lowerMsg = params.userMessage.toLowerCase();
    const matchedHandoff = config.handoffKeywords.some(
      (kw) => kw.length > 0 && lowerMsg.includes(kw.toLowerCase()),
    );
    if (matchedHandoff) {
      return {
        reply: config.handoffMessage,
        handoffTriggered: true,
        handoffMessage: config.handoffMessage,
      };
    }

    const reply = await this.invokeLlmEndpoint(config, params.subscriberContext, params.history, params.userMessage);
    return { reply, handoffTriggered: false };
  }

  async testAgent(user: RequestUser, dto: TestAiDto) {
    const config = await this.prisma.aiAgentConfig.findFirst({
      where: { botId: dto.botId, organizationId: user.organizationId },
    });
    if (!config) {
      throw new NotFoundException('Save an AI Agent configuration for this bot first.');
    }

    const start = Date.now();
    const reply = await this.invokeLlmEndpoint(
      config,
      `Tester: ${user.fullName} (${user.email})`,
      [],
      dto.prompt,
    );
    return {
      reply,
      latencyMs: Date.now() - start,
      modelName: config.modelName,
    };
  }

  private async invokeLlmEndpoint(
    config: {
      endpointUrl: string;
      apiKeyEnc: string | null;
      modelName: string;
      systemPrompt: string;
      knowledgeBaseText: string;
      temperature: number;
      maxTokens: number;
    },
    subscriberContext: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    userMessage: string,
  ): Promise<string> {
    const systemContent = [
      config.systemPrompt,
      'Formatting Rule: Write clean plain text without Markdown asterisks (**) or backticks (`) so Telegram messages read naturally.',
      config.knowledgeBaseText
        ? `\n\n--- KNOWLEDGE BASE ---\n${config.knowledgeBaseText}\n--- END KNOWLEDGE BASE ---`
        : '',
      subscriberContext ? `\n\nSubscriber Profile:\n${subscriberContext}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const messages = [
      { role: 'system', content: systemContent },
      ...history.slice(-10),
      { role: 'user', content: userMessage },
    ];

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (config.apiKeyEnc) {
      const apiKey = decryptSecret(config.apiKeyEnc);
      headers['Authorization'] = `Bearer ${apiKey}`;
    }

    let url = config.endpointUrl.trim().replace(/\/+$/, '');
    if (url.endsWith('/v1') || url.endsWith('/openai')) {
      url = `${url}/chat/completions`;
    }

    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.modelName,
        temperature: config.temperature,
        max_tokens: config.maxTokens,
        messages,
      }),
      signal: AbortSignal.timeout(25000),
    });

    const rawData = (await res.json().catch(() => ({}))) as
      | {
          choices?: Array<{ message?: { content?: string } }>;
          reply?: string;
          output?: string;
          error?: { message?: string };
        }
      | Array<{ error?: { message?: string } }>;

    if (!res.ok) {
      const errMsg =
        (Array.isArray(rawData) ? rawData[0]?.error?.message : rawData.error?.message) ||
        `AI provider returned HTTP ${res.status}`;
      this.logger.warn(`AI provider error: ${errMsg}`);
      throw new BadRequestException(errMsg);
    }

    const data = Array.isArray(rawData) ? {} : rawData;
    const rawText =
      data.choices?.[0]?.message?.content?.trim() ||
      data.reply?.trim() ||
      data.output?.trim() ||
      '';

    const text = rawText
      .replace(/`(\/[a-zA-Z0-9_]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .trim();

    if (!text) {
      throw new BadRequestException('AI provider returned an empty response.');
    }

    return text;
  }
}

@ApiTags('AI Agent & Business Mode')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@Controller('ai-agent')
export class AiAgentController {
  constructor(private readonly service: AiAgentService) {}

  @Get('configs')
  listConfigs(@CurrentUser() user: RequestUser) {
    return this.service.listConfigs(user.organizationId);
  }

  @Roles('OWNER', 'ADMIN')
  @Put('configs')
  upsertConfig(@CurrentUser() user: RequestUser, @Body() dto: UpsertAiConfigDto) {
    return this.service.upsertConfig(user, dto);
  }

  @Post('test')
  test(@CurrentUser() user: RequestUser, @Body() dto: TestAiDto) {
    return this.service.testAgent(user, dto);
  }

  @Get('business-connections')
  listBusinessConnections(@CurrentUser() user: RequestUser) {
    return this.service.listBusinessConnections(user.organizationId);
  }
}

@Module({
  imports: [AuthModule],
  controllers: [AiAgentController],
  providers: [AiAgentService],
  exports: [AiAgentService],
})
export class AiAgentModule {}
