import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';
import { CurrentUser, RequestUser, Roles } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { BotsService } from './bots.service';

class ConnectBotDto {
  @IsString()
  @MinLength(20)
  botToken: string;
}

class RegisterChatDto {
  @IsString()
  botId: string;

  @IsString()
  chatIdentifier: string;
}

@ApiTags('Bots & Channels')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@Controller('bots')
export class BotsController {
  constructor(private readonly botsService: BotsService) {}

  @Get()
  list(@CurrentUser() user: RequestUser) {
    return this.botsService.listBots(user.organizationId);
  }

  @Roles('OWNER', 'ADMIN')
  @Post('connect')
  connect(@CurrentUser() user: RequestUser, @Body() dto: ConnectBotDto) {
    return this.botsService.connectBot(user, dto.botToken);
  }

  @Roles('OWNER', 'ADMIN')
  @Post(':botId/resync-webhook')
  resync(@CurrentUser() user: RequestUser, @Param('botId') botId: string) {
    return this.botsService.resyncWebhook(user, botId);
  }

  @Roles('OWNER', 'ADMIN')
  @Delete(':botId')
  disconnect(@CurrentUser() user: RequestUser, @Param('botId') botId: string) {
    return this.botsService.disconnectBot(user, botId);
  }

  @Get('chats')
  listChats(@CurrentUser() user: RequestUser, @Query('botId') botId?: string) {
    return this.botsService.listChats(user.organizationId, botId);
  }

  @Roles('OWNER', 'ADMIN')
  @Post('chats/verify')
  verifyChat(@CurrentUser() user: RequestUser, @Body() dto: RegisterChatDto) {
    return this.botsService.verifyAndRegisterChat(user, dto);
  }

  @Roles('OWNER', 'ADMIN')
  @Post('chats/:chatId/refresh')
  refreshChat(@CurrentUser() user: RequestUser, @Param('chatId') chatId: string) {
    return this.botsService.refreshChatPermissions(user, chatId);
  }
}
