# BotDeck — Project Local Agent Protocol (`AGENTS.md`)

**Product:** BotDeck (`https://botdeck.emperorsmartsolutions.com`) — Multi-Tenant Official Telegram Bot Automation, Paid VIP Channel/Group Monetization, Request-to-Join Lead Funnels, Custom AI Sales Agent & Shared Team Inbox SaaS Platform.
**Owner / Legal Entity:** Emperor Smart Solutions (India) · `support@emperorsmartsolutions.com` · `sales@emperorsmartsolutions.com`

---

## 1. Monorepo Tech Stack & Exact Commands
- **Monorepo:** npm workspaces (`packages/*`, `apps/*`, `workers/*`), TypeScript 5.6, Node.js 22.
- **Backend (`apps/api`):** NestJS + Prisma (`prisma/schema.prisma`) + PostgreSQL 16 + Socket.IO (`/socket.io`, global prefix `/api/v1`, Swagger `/api/docs`).
- **Workers:** `workers/broadcast-worker` (25 msgs/sec token-bucket transactional outbox + scheduled campaigns) & `workers/membership-worker` (VIP 3-day/24h renewal reminders + clean `banChatMember`+`unbanChatMember` expiry kicks).
- **Frontends (Next.js 14 App Router + Tailwind v3):**
  - `apps/website` (`/` + `/vip/[planSlug]` public hosted Razorpay checkout)
  - `apps/dashboard` (`basePath: /dashboard`, `assetPrefix: /dashboard-assets`)
  - `apps/admin` (`basePath: /admin`, `assetPrefix: /admin-assets`)
- **Shared Packages:** `@botdeck/shared-types`, `@botdeck/configuration` (`AES-256-GCM` encryption, HMAC-SHA256 verification), `@botdeck/validation`, `@botdeck/ui`.

### Verification Commands (Run Before Every Deploy)
```powershell
npm run prisma:generate
npm run typecheck
npm run test:crypto
```

---

## 2. Non-Negotiable Local Boundaries
1. **100% Zero Static / Fake / Mock Data Law:** Never hardcode fake tenants, fake subscribers, fake payments, or mock Razorpay verification fallbacks. Every widget queries/mutates real PostgreSQL data via `/api/v1/*`.
2. **Strict ValidationPipe Boundary:** Do **NOT** enable `enableImplicitConversion: true` on NestJS `ValidationPipe` (breaks nested JSON arrays/objects such as `buttons` and `steps`).
3. **Zero Engineering Jargon in UI Copy:** Keep `AES-256-GCM`, `RBAC`, `SHA-256`, `Socket.IO`, `getMe`, `chat_join_request`, `429/403`, and internal stack names strictly in code & developer `docs/`, NEVER in user-facing copy.
4. **Strict Contabo VPS Multi-Stack Isolation (`95.111.242.173`):**
   - BotDeck lives ONLY at `/home/ubuntu/botdeck` (`docker compose -p botdeck -f docker-compose.production.yml --env-file .env.production`, internal Nginx on `127.0.0.1:8092:80`).
   - **NEVER stop, restart, or alter** any other container, volume, DB, or Nginx vhost on the VPS (`convoza`, `admafia`, `talknex`, `aviatorguide`, `rockyblog`).
   - Always check `nginx/nginx.conf` dynamic Docker DNS (`resolver 127.0.0.11 valid=10s ipv6=off;`) and verify `nginx -t && nginx -s reload` after container rebuilds.
5. **Secret Hygiene:** Never write plaintext passwords, `@BotFather` tokens, `ENCRYPTION_KEY`, `DATABASE_URL` credentials, Razorpay secrets, or Gemini/OpenAI keys into Markdown docs, source files, or Git.

---

## 3. Mandatory Project Memory Map (Read First, Update Same Turn)
- [docs/00-MEMORY-MAP.md](docs/00-MEMORY-MAP.md) — 1-page master index of modules, routes, DB models, API/WS contracts & VPS runtime.
- [docs/01-SCOPE-AND-SOP.md](docs/01-SCOPE-AND-SOP.md) — Locked scope, non-goals, Coach / Paid Community flows & acceptance gates.
- [docs/02-ARCHITECTURE-AND-DATA.md](docs/02-ARCHITECTURE-AND-DATA.md) — Directory tree, Prisma schema overview, webhook/worker pipelines & Socket.IO events.
- [docs/03-DESIGN-AND-GEOMETRY.md](docs/03-DESIGN-AND-GEOMETRY.md) — Visual tokens, glassmorphic layout, sidebar IA, dark/light theme contract & accessibility rules.
- [docs/04-DECISIONS-AND-FIX-LOG.md](docs/04-DECISIONS-AND-FIX-LOG.md) — ADRs + Anti-Loophole Bug Ledger (every verified root cause & permanent fix).
