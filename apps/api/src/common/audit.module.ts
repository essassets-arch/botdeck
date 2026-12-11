import { Global, Injectable, Module } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: {
    organizationId?: string | null;
    actorUserId?: string | null;
    actorEmail?: string | null;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    ipAddress?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    try {
      await this.prisma.auditLog.create({
        data: {
          organizationId: params.organizationId ?? null,
          actorUserId: params.actorUserId ?? null,
          actorEmail: params.actorEmail ?? null,
          action: params.action,
          resourceType: params.resourceType,
          resourceId: params.resourceId ?? null,
          ipAddress: params.ipAddress ?? null,
          metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
        },
      });
    } catch {
      // Never crash business flow on audit write failure
    }
  }

  async notify(params: {
    organizationId: string;
    title: string;
    body: string;
    type?: NotificationType;
    link?: string;
  }) {
    try {
      await this.prisma.notification.create({
        data: {
          organizationId: params.organizationId,
          title: params.title,
          body: params.body,
          type: params.type ?? 'SYSTEM',
          link: params.link ?? null,
        },
      });
    } catch {
      // ignore
    }
  }
}

@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
