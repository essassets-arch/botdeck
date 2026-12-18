import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { sha256Hex } from '@botdeck/configuration';
import { PrismaService } from '../../prisma/prisma.service';
import { IS_PUBLIC_KEY, RequestUser } from '../decorators/auth.decorators';

interface JwtAccessPayload {
  sub: string;
  sid: string;
  orgId: string;
  email: string;
  role: 'OWNER' | 'ADMIN' | 'AGENT';
  isSuperAdmin: boolean;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const apiKeyHeader = request.headers['x-api-key'] as string | undefined;
    const authHeader = request.headers['authorization'] as string | undefined;

    if (apiKeyHeader && apiKeyHeader.startsWith('bdk_live_')) {
      const keyHash = sha256Hex(apiKeyHeader.trim());
      const apiKey = await this.prisma.apiKey.findUnique({
        where: { keyHash },
        include: {
          createdBy: true,
          organization: { include: { plan: true } },
        },
      });

      if (!apiKey || apiKey.revokedAt || !apiKey.createdBy.isActive) {
        throw new UnauthorizedException('Invalid or revoked API key.');
      }

      if (!apiKey.organization?.plan?.apiAccessEnabled) {
        throw new ForbiddenException('Developer API access is not enabled on your current plan.');
      }

      // Async lastUsedAt update
      void this.prisma.apiKey
        .update({ where: { id: apiKey.id }, data: { lastUsedAt: new Date() } })
        .catch(() => {});

      const reqUser: RequestUser = {
        id: apiKey.createdBy.id,
        email: apiKey.createdBy.email,
        fullName: apiKey.createdBy.fullName,
        role: apiKey.createdBy.role,
        isSuperAdmin: false, // API keys never elevate to SuperAdmin
        organizationId: apiKey.organizationId,
        isApiKey: true,
        apiKeyId: apiKey.id,
      };
      request.user = reqUser;
      return true;
    }

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication required.');
    }

    const token = authHeader.slice(7).trim();
    let payload: JwtAccessPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: process.env.JWT_ACCESS_SECRET,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired access token.');
    }

    if (!payload.sid || !payload.sub) {
      throw new UnauthorizedException('Malformed session token.');
    }

    // Instant session revocation check via sid
    const session = await this.prisma.userSession.findUnique({
      where: { id: payload.sid },
      include: { user: true },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date() ||
      session.userId !== payload.sub ||
      !session.user.isActive
    ) {
      throw new UnauthorizedException('Session has been revoked or expired.');
    }

    const reqUser: RequestUser = {
      id: session.user.id,
      email: session.user.email,
      fullName: session.user.fullName,
      role: session.user.role,
      isSuperAdmin: session.user.isSuperAdmin,
      organizationId: session.user.organizationId,
      sid: session.id,
      isApiKey: false,
    };
    request.user = reqUser;
    return true;
  }
}
