# BotDeck

Multi-tenant B2B & Creator **Telegram Bot Automation, Paid VIP Channel/Group Monetization, Request-to-Join Lead Funnels, 24/7 AI Sales Agent & Shared Team Inbox** SaaS platform by **Emperor Smart Solutions**.

Live Production: https://botdeck.emperorsmartsolutions.com

## Monorepo Structure

- `apps/api` — NestJS + Prisma + PostgreSQL 16 + Socket.IO REST & webhook API (`/api/v1`, `/api/docs`, `/socket.io`)
- `apps/website` — Next.js 14 marketing site, interactive walkthrough theater, Telegram OTP signup (`/register`), and hosted VIP checkout (`/vip/[planSlug]`)
- `apps/dashboard` — Next.js 14 multi-tenant workspace (`basePath: /dashboard`)
- `apps/admin` — Next.js 14 Super Admin Control Plane (`basePath: /admin`)
- `workers/broadcast-worker` — Adaptive outbox worker (25 msgs/sec token-bucket rate limiter + scheduled campaigns)
- `workers/membership-worker` — VIP expiry reminders (3-day & 24h) + automated `banChatMember`/`unbanChatMember` renewal enforcement
- `packages/shared-types`, `packages/configuration`, `packages/validation`, `packages/ui` — Shared TypeScript types, `AES-256-GCM` encryption & HMAC verification, DTO validators, and animated Brand UI components
- `prisma/` — PostgreSQL schema & idempotent seed script
- `nginx/` — Production reverse-proxy configuration
- `docs/` — Project memory map, architecture, design specs, fix ledger, and QA audits

## Verification Commands

```bash
npm install
npm run prisma:generate
npm run typecheck
npm run test:crypto
```

## Production Stack

Copy `.env.example` to `.env.production` with strong secrets and deploy with:

```bash
docker compose -p botdeck -f docker-compose.production.yml --env-file .env.production up -d --build
```
