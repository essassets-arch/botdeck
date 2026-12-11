import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

interface WindowEntry {
  timestamps: number[];
}

@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly store = new Map<string, WindowEntry>();
  private readonly windowMs = 60_000;
  private lastCleanup = Date.now();

  use(req: Request, res: Response, next: NextFunction) {
    const now = Date.now();
    // Periodic cleanup to keep memory bounded
    if (now - this.lastCleanup > 120_000) {
      for (const [k, entry] of this.store.entries()) {
        if (entry.timestamps.length === 0 || entry.timestamps[entry.timestamps.length - 1] < now - this.windowMs) {
          this.store.delete(k);
        }
      }
      this.lastCleanup = now;
    }

    const path = req.originalUrl || req.url;
    // Telegram webhooks can burst legitimately; apply higher cap per IP
    const isWebhook = path.includes('/webhooks/telegram/');
    const isAuth = path.includes('/auth/login') || path.includes('/auth/register');
    const maxRequests = isWebhook ? 1200 : isAuth ? 30 : 240;

    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const bucketKey = `${isAuth ? 'auth' : isWebhook ? 'wh' : 'api'}:${ip}`;

    const entry = this.store.get(bucketKey) ?? { timestamps: [] };
    const cutoff = now - this.windowMs;
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

    if (entry.timestamps.length >= maxRequests) {
      const oldest = entry.timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        statusCode: 429,
        message: 'Too many requests. Please slow down and try again shortly.',
      });
      return;
    }

    entry.timestamps.push(now);
    this.store.set(bucketKey, entry);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - entry.timestamps.length)));
    next();
  }
}
