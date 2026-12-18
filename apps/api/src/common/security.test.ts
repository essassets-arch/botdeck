import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ForbiddenException } from '@nestjs/common';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { TenantGuard } from './guards/tenant.guard';

describe('RateLimitMiddleware Security', () => {
  it('blocks query-string bypass on /api/v1/auth/login?/webhooks/telegram/', () => {
    const mw = new RateLimitMiddleware();
    let statusCode = 200;
    let limitHeader = '';

    const makeReq = () =>
      ({
        originalUrl: '/api/v1/auth/login?/webhooks/telegram/fake',
        url: '/api/v1/auth/login?/webhooks/telegram/fake',
        headers: { 'x-real-ip': '203.0.113.10', 'x-forwarded-for': '1.2.3.4, 203.0.113.10' },
        socket: { remoteAddress: '127.0.0.1' },
      }) as any;

    const makeRes = () =>
      ({
        setHeader(k: string, v: string) {
          if (k === 'X-RateLimit-Limit') limitHeader = v;
        },
        status(code: number) {
          statusCode = code;
          return { json: () => {} };
        },
      }) as any;

    // 31 requests from same X-Real-IP while spoofing leftmost X-Forwarded-For must trigger 429
    for (let i = 0; i < 31; i++) {
      const req = makeReq();
      req.headers['x-forwarded-for'] = `198.51.100.${i}, 203.0.113.10`;
      mw.use(req, makeRes(), () => {});
    }

    assert.equal(limitHeader, '30', 'Auth endpoint must stay capped at 30 req/min');
    assert.equal(statusCode, 429, 'Spoofed leftmost X-Forwarded-For must not bypass rate limit');
  });
});

describe('TenantGuard Cross-Tenant IDOR Protection', () => {
  it('rejects requests attempting cross-tenant organizationId access', async () => {
    const mockPrisma = {
      organization: {
        findUnique: async () => ({
          id: 'org_a',
          isSuspended: false,
          suspendedReason: null,
          planExpiresAt: null,
        }),
      },
    } as any;

    const guard = new TenantGuard(mockPrisma);
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({
          user: { organizationId: 'org_a', isSuperAdmin: false },
          params: { organizationId: 'org_b' },
          query: {},
          body: {},
          originalUrl: '/api/v1/bots',
        }),
      }),
    } as any;

    await assert.rejects(() => guard.canActivate(ctx), ForbiddenException);
  });
});
