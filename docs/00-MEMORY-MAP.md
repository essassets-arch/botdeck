# 00 — BotDeck Master Memory Map

**Production URL:** `https://botdeck.emperorsmartsolutions.com`
**VPS Host:** Contabo Ubuntu VPS (`95.111.242.173`) · Dir: `/home/ubuntu/botdeck` · Project: `-p botdeck` · Internal Nginx: `127.0.0.1:8092 -> 80`
**Live Connected Demo Bot:** `@botdeck_live_emp_bot` (`BotDeck Live Assistant`, ID `9106261879`)
**Live Connected Channel:** `BotDeck VIP Demo Club` (`-1003304441088`, `CHANNEL`)

---

## 1. Repository Ownership Index

| Path | Role & Key Exports |
| :--- | :--- |
| `prisma/schema.prisma` | PostgreSQL 16 schema (26 models: `SaasPlan`, `Organization`, `User` [with unique verified `phone` + `telegramUserId`], `TelegramAuthVerification`, `UserSession`, `ApiKey`, `TelegramBot`, `TelegramChat`, `TelegramBusinessConnection`, `TelegramSubscriber`, `DeepLink`, `DeepLinkAttribution`, `VipPlan`, `VipSubscription`, `CreatorPayout`, `JoinFunnel`, `JoinRequestLog`, `BotFlow`, `GroupShieldRule`, `AiAgentConfig`, `Conversation`, `Message`, `SubscriberNote`, `BroadcastCampaign`, `OutboxMessage`, `SaasInvoice`, `SystemSetting`, `ContactInquiry`, `AuditLog`, `Notification`) |
| `packages/configuration` | `encryptSecret` / `decryptSecret` (`AES-256-GCM`), `verifyTelegramWebhookSecret`, `generateTelegramWebhookSecret`, `getPublicBaseUrl`, Razorpay HMAC verification, scrypt password hashing (`11/11` unit tests in `src/crypto.test.ts`) |
| `packages/shared-types` | Shared TypeScript interfaces (`AuthUser` with `subscriptionState`/`daysRemaining`/`aiAgentEnabled`/`apiAccessEnabled`, `InlineButtonDef`, `FlowStepDef`, `BroadcastPayload`) |
| `packages/validation` | `formatInr`, `extractUrlsFromText`, `isAllowedLink`, `sanitizeDeepLinkPayload` |
| `packages/ui` | Original geometric `BrandLogo` / `BotDeckIcon` (GPU Style A levitating 3-layer deck cascade, diagonal glass sheen, signal radar pulse, `hover`/`loop` modes, `prefers-reduced-motion` safe), unified `<BotDeckLoader />` (light/dark Aurora Glass), and zero-flicker `ThemeToggle` (`localStorage: botdeck_theme`) |
| `apps/api/src/*` | NestJS REST + Socket.IO API (`auth`, `bots`, `vip`, `join-funnels`, `automations`, `ai-agent`, `inbox`, `campaigns`, `billing`, `settings`, `public`, `admin`, `webhooks`, `telegram`, `common`) |
| `workers/broadcast-worker` | Adaptive outbox worker (25 msgs/sec token bucket per bot, `429 retry_after`, `403` blocked marking, `{{first_name}}` personalization, `bc_click:<campaignId>:<key>` chained flow tracking) |
| `workers/membership-worker` | 60s lifecycle sweep: 3-day & 24-hour VIP renewal DMs, expired VIP clean kick (`banChatMember` + `unbanChatMember`), stale outbox lock recovery |
| `apps/website` | Public marketing pages (`/`, `/features`, `/vip-monetization`, `/pricing`, `/api-docs`, `/contact`, `/privacy`, `/terms`, `/login`, `/register`), Hosted VIP Checkout (`/vip/[planSlug]`), and Interactive Home Page Master Walkthrough Video Theater (`MasterWalkthroughTheater.tsx` @ `#how-it-works-video`, streaming `/videos/botdeck-master-walkthrough-hi.mp4` with 8 clickable jump chapters) |
| `apps/dashboard` | Authenticated Tenant Workspace (`/dashboard`, `/bots`, `/vip`, `/join-funnels`, `/automations`, `/ai-agent`, `/inbox`, `/campaigns`, `/billing`, `/settings`, `/login`) |
| `apps/admin` | 8-Module Super Admin Control Plane (`/admin`, `/admin/login`, locked by `isSuperAdmin === true`) |
| `marketing-videos-v3` | Flagship Hinglish launch ad studio (`BotDeckMasterLaunch` 9:16 + 3-Try `CaptionStyleLookbook` + acoustic island word-aligner + `-14 LUFS` master + 5-layer QA) |
| `marketing-videos-v4` | Production V4 video suite starring Option 5 (Rhea): 9:16 Marketing Reel (`botdeck-reel-rhea-hi.mp4`) + 16:9 Complete 3m56s Home Page Master Walkthrough (`botdeck-homepage-master-walkthrough-hi.mp4`), Rhea 3-Try Lookbook, `-14 LUFS` masters & 10/10 5-layer QA |
| `nginx/nginx.conf` | Dynamic Docker DNS (`resolver 127.0.0.11 valid=10s ipv6=off`) reverse proxy routing `/api/`, `/socket.io/`, `/dashboard`, `/dashboard-assets/`, `/admin`, `/admin-assets/`, `/favicon.ico`, and `/` |

---

## 2. Core API & Realtime Contracts

- **Auth, Monetization & Tenant Security:**
  - `JwtAuthGuard` (supports `Bearer <jwt>` with `sid` instant revocation AND `x-api-key: bdk_live_...`), `TenantGuard` (strict `organizationId` scoping + `isSuspended` + strict Day-8 / `TRIAL_PENDING` HTTP `402 Payment Required` paywall enforcement, exempting `/api/v1/billing`, `/api/v1/settings`, `/api/v1/auth` and `isSuperAdmin`), `RolesGuard` (`OWNER`/`ADMIN`/`AGENT`), `SuperAdminGuard`.
  - **₹0 Telegram Bot Signup Verification & OTP:** `POST /api/v1/auth/telegram-verify/start` (PostgreSQL sliding-window rate limited `5 / 15m` per email) → deep-link `https://t.me/<platformBot>?start=verify_<token>` → native Telegram `request_contact` phone-share (anti-spoof `contact.user_id === from.id` verified) → `SHA-256` hashed 6-digit OTP (`max 5 tries`, `10m` TTL, atomic `CONSUMED` transaction) → `GET /api/v1/auth/telegram-verify/status` (masked phone only) → `POST /api/v1/auth/register` (enforces unique `phone` + `telegramUserId` to block duplicate `₹99` trial abuse).
  - **Day-1 Launch Monetization APIs:** `POST /api/v1/billing/trial/order` (`₹99` incl. 18% GST = `₹84 + ₹15`, single-use 7-day full Growth trial via Razorpay), `POST /api/v1/billing/upgrade/verify`, `POST /api/v1/billing/webhook/razorpay` (HMAC-verified fallback for BOTH SaaS/Trial AND `VIP_SUBSCRIPTION` invite minting), `POST /api/v1/vip/subscriptions/manual` (1-click Personal UPI/QR Grant VIP Pass minting real 1-person 48h private invite link).
  - **Launch Tiers (`SaasPlan`):** Starter `₹999/mo + GST` (`0%` Own Razorpay + Manual UPI Pass + 30 broadcasts), Growth `₹2,499/mo + GST` (24/7 AI Sales Agent + Business Mode + API Keys + 200 broadcasts), Enterprise `₹7,999/mo + GST`.
- **Telegram Webhook (`POST /api/v1/webhooks/telegram/:botId`):**
  - Verifies `x-telegram-bot-api-secret-token` via constant-time comparison.
  - Subscribed updates: `message`, `edited_message`, `callback_query`, `chat_join_request`, `my_chat_member`, `chat_member`, `business_connection`, `business_message`.
  - Inbound priority chain on `BOT_DM`: `/start <payload>` DeepLink → `/subscribe` / `/vip` → `BotFlow` (`COMMAND` / `KEYWORD_EXACT` / `KEYWORD_CONTAINS`) → `AiAgentConfig` (unless `conv.aiPaused`).
  - Callback chain on `callback_query`: `jf_approve:` → `shield_verify:` → `bc_click:<cid>:<key>` (increments clicks + optionally chains into matching `CALLBACK` BotFlow) → `flow_step:` → `CALLBACK` BotFlow.
- **Socket.IO (`/socket.io`, room `org:<organizationId>`):**
  - `inbox:message` (`{ conversationId, organizationId, message, conversation }`)
  - `inbox:conversation_updated` (`{ conversationId, aiPaused, status }`)

---

## 3. Production Container Roster (`docker-compose.production.yml`)

| Container | Service | Internal Port | Memory Cap |
| :--- | :--- | :--- | :--- |
| `botdeck-postgres` | `postgres:16-alpine` | `5432` (internal only) | `2g` |
| `botdeck-api` | NestJS API + Socket.IO | `4000` | `1g` |
| `botdeck-broadcast-worker` | Broadcast Outbox Worker | — | `384m` |
| `botdeck-membership-worker` | VIP Expiry & Reminder Worker | — | `384m` |
| `botdeck-website` | Next.js 14 Marketing + `/vip/[slug]` | `3000` | `512m` |
| `botdeck-dashboard` | Next.js 14 Tenant Workspace | `3001` | `512m` |
| `botdeck-admin` | Next.js 14 Super Admin | `3002` | `512m` |
| `botdeck-nginx` | `nginx:1.27-alpine` | `127.0.0.1:8092 -> 80` | `256m` |
