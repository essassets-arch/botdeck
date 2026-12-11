import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { VipBillingCycle } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from 'class-validator';
import { CurrentUser, Public, RequestUser, Roles } from '../common/decorators/auth.decorators';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { VipService } from './vip.service';

class CreateVipPlanDto {
  @IsString()
  botId: string;

  @IsString()
  chatId: string;

  @IsString()
  @MinLength(2)
  name: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsArray()
  benefits?: string[];

  @IsEnum(VipBillingCycle)
  billingCycle: VipBillingCycle;

  @IsInt()
  @Min(1)
  priceInr: number;
}

class UpdateVipPlanDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  benefits?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  priceInr?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class RequestPayoutDto {
  @IsInt()
  @Min(500)
  amountInr: number;

  @IsString()
  @MinLength(2)
  accountHolder: string;

  @IsOptional()
  @IsString()
  upiId?: string;

  @IsOptional()
  @IsString()
  accountNumber?: string;

  @IsOptional()
  @IsString()
  ifsc?: string;
}

class PublicCheckoutOrderDto {
  @IsString()
  @MinLength(2)
  buyerName: string;

  @IsEmail()
  buyerEmail: string;

  @IsOptional()
  @IsString()
  buyerPhone?: string;

  @IsOptional()
  @IsString()
  telegramUserId?: string;

  @IsOptional()
  @IsString()
  telegramUsername?: string;
}

class VerifyVipPaymentDto {
  @IsString()
  subscriptionId: string;

  @IsString()
  razorpayOrderId: string;

  @IsString()
  razorpayPaymentId: string;

  @IsString()
  razorpaySignature: string;
}

class ManualGrantVipDto {
  @IsString()
  vipPlanId: string;

  @IsString()
  @MinLength(2)
  buyerName: string;

  @IsEmail()
  buyerEmail: string;

  @IsOptional()
  @IsString()
  buyerPhone?: string;

  @IsOptional()
  @IsString()
  telegramUserId?: string;

  @IsOptional()
  @IsString()
  telegramUsername?: string;

  @IsOptional()
  @IsString()
  paymentReference?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  customDurationDays?: number;
}

@ApiTags('VIP Monetization')
@Controller('vip')
export class VipController {
  constructor(private readonly vipService: VipService) {}

  // Tenant routes
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Get('plans')
  listPlans(@CurrentUser() user: RequestUser) {
    return this.vipService.listPlans(user.organizationId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('plans')
  createPlan(@CurrentUser() user: RequestUser, @Body() dto: CreateVipPlanDto) {
    return this.vipService.createPlan(user, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Patch('plans/:planId')
  updatePlan(
    @CurrentUser() user: RequestUser,
    @Param('planId') planId: string,
    @Body() dto: UpdateVipPlanDto,
  ) {
    return this.vipService.updatePlan(user, planId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Delete('plans/:planId')
  deletePlan(@CurrentUser() user: RequestUser, @Param('planId') planId: string) {
    return this.vipService.deletePlan(user, planId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Get('subscriptions')
  listSubscriptions(@CurrentUser() user: RequestUser, @Query('status') status?: string) {
    return this.vipService.listSubscriptions(user.organizationId, status);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('subscriptions/manual')
  grantManual(@CurrentUser() user: RequestUser, @Body() dto: ManualGrantVipDto) {
    return this.vipService.grantManualSubscription(user, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('subscriptions/:id/revoke')
  revokeSubscription(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.vipService.revokeSubscription(user, id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('subscriptions/:id/resend-invite')
  resendInvite(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.vipService.regenerateInviteLink(user, id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Get('payouts')
  getPayouts(@CurrentUser() user: RequestUser) {
    return this.vipService.getPayoutLedger(user.organizationId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('payouts')
  requestPayout(@CurrentUser() user: RequestUser, @Body() dto: RequestPayoutDto) {
    return this.vipService.requestPayout(user, dto);
  }

  // Public hosted VIP Checkout routes
  @Public()
  @Get('public/:slug')
  getPublicPlan(@Param('slug') slug: string) {
    return this.vipService.getPublicPlanBySlug(slug);
  }

  @Public()
  @Post('public/:slug/order')
  createPublicOrder(@Param('slug') slug: string, @Body() dto: PublicCheckoutOrderDto) {
    return this.vipService.createPublicCheckoutOrder(slug, dto);
  }

  @Public()
  @Post('public/verify')
  verifyPublicPayment(@Body() dto: VerifyVipPaymentDto) {
    return this.vipService.verifyPublicCheckoutPayment(dto);
  }
}
