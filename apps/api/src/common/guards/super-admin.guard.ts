import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestUser } from '../decorators/auth.decorators';

@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user as RequestUser | undefined;

    if (!user || user.isApiKey || !user.isSuperAdmin) {
      throw new ForbiddenException('Super Admin authorization required.');
    }

    // Re-verify live DB status so demoted super admins lose access instantly
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { isSuperAdmin: true, isActive: true },
    });

    if (!dbUser || !dbUser.isActive || !dbUser.isSuperAdmin) {
      throw new ForbiddenException('Super Admin authorization revoked.');
    }

    return true;
  }
}
