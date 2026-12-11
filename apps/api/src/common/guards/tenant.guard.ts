import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestUser } from '../decorators/auth.decorators';

const BILLING_EXEMPT_PREFIXES = ['/api/v1/billing', '/api/v1/settings', '/api/v1/auth'];

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user as RequestUser | undefined;
    if (!user?.organizationId) {
      throw new ForbiddenException('Tenant context is missing.');
    }

    // Strict cross-tenant IDOR prevention
    const candidateOrgIds = [
      request.params?.organizationId,
      request.query?.organizationId,
      request.body?.organizationId,
    ].filter((v): v is string => typeof v === 'string' && v.length > 0);

    for (const candidate of candidateOrgIds) {
      if (candidate !== user.organizationId) {
        throw new ForbiddenException('Cross-tenant resource access is forbidden.');
      }
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: user.organizationId },
      select: { id: true, isSuspended: true, suspendedReason: true, planExpiresAt: true },
    });

    if (!org) {
      throw new ForbiddenException('Organization not found.');
    }

    if (org.isSuspended) {
      throw new ForbiddenException(
        org.suspendedReason
          ? `Workspace suspended: ${org.suspendedReason}`
          : 'Workspace is suspended. Contact support@emperorsmartsolutions.com.',
      );
    }

    // Enforce active ₹99 trial or paid monthly plan on operational API routes
    // (keep billing, settings & auth open so creators can activate/upgrade anytime)
    const reqUrl = String(request.originalUrl || request.url || '');
    const isExempt = BILLING_EXEMPT_PREFIXES.some((prefix) => reqUrl.startsWith(prefix));
    if (
      !user.isSuperAdmin &&
      !isExempt &&
      org.planExpiresAt !== null &&
      org.planExpiresAt <= new Date()
    ) {
      throw new HttpException(
        {
          statusCode: HttpStatus.PAYMENT_REQUIRED,
          code: 'SUBSCRIPTION_REQUIRED',
          message:
            'Activate your ₹99 7-Day Full-Access Trial or pick a monthly plan in Billing to continue.',
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    return true;
  }
}
