# 02 — BotDeck Architecture, Data Flow & Workers

## 1. High-Level Request & Event Flow

```mermaid
flowchart LR
    TG["Telegram Bot & Business API"] -->|POST /api/v1/webhooks/telegram/:botId| NGX["botdeck-nginx (127.0.0.1:8092)"]
    USR["Browser / Creator / Buyer"] -->|HTTPS 443 Host Nginx| NGX
    NGX -->|/api/* & /socket.io/*| API["botdeck-api (NestJS :4000)"]
    NGX -->|/dashboard*| DASH["botdeck-dashboard (Next 14 :3001)"]
    NGX -->|/admin*| ADM["botdeck-admin (Next 14 :3002)"]
    NGX -->|/ & /vip/*| WEB["botdeck-website (Next 14 :3000)"]
    API --> PG[("botdeck-postgres (PG 16)")]
    API -.->|OpenAI-Compat HTTPS| LLM["External LLM (Gemini / OpenAI)"]
    API -.->|Orders & HMAC Verify| RZP["Razorpay API"]
    PG <-->|SKIP LOCKED Outbox| BW["botdeck-broadcast-worker"]
    PG <-->|60s VIP Expiry Sweep| MW["botdeck-membership-worker"]
    BW -->|25 msg/s Token Bucket| TG
    MW -->|Reminders + Kick/Unban| TG
```

## 2. Database Integrity & Indexing Summary (`prisma/schema.prisma`)
- **Multi-Tenant Isolation:** Every tenant entity (`TelegramBot`, `TelegramChat`, `TelegramSubscriber`, `DeepLink`, `VipPlan`, `VipSubscription`, `JoinFunnel`, `BotFlow`, `GroupShieldRule`, `AiAgentConfig`, `Conversation`, `Message`, `BroadcastCampaign`, `OutboxMessage`) stores an indexed `organizationId` foreign key enforced by `TenantGuard` and query-level `where: { organizationId }`.
- **Secrets at Rest:** `TelegramBot.tokenEnc`, `TelegramBot.webhookSecretEnc`, `Organization.razorpayKeySecretEnc`, `AiAgentConfig.apiKeyEnc`, and secret `SystemSetting` rows are encrypted via authenticated `AES-256-GCM` (`packages/configuration`).
- **Session & API Key Security:** Refresh tokens and `bdk_live_` API keys are stored strictly as SHA-256 hashes; access JWTs bind to `UserSession.id` (`sid`) so force-logout revokes sessions immediately.

## 3. Webhook & Worker Execution Guarantees
1. **Webhook Secret Check:** `TelegramWebhookService.handleUpdate` validates `x-telegram-bot-api-secret-token` using constant-time comparison and immediately rejects suspended orgs or inactive bots.
2. **Callback Query Attribution & Inbox Sync:** `handleCallbackQuery` handles `jf_approve:`, `shield_verify:` (unrestricts member + cleans prompt), `bc_click:<campaignId>:<key>` (increments campaign `clickedCount` AND fires matching `CALLBACK` BotFlow if present), `flow_step:`, and `CALLBACK` BotFlows — persisting outbound replies + tags + live Socket.IO events.
3. **Broadcast Outbox (`workers/broadcast-worker`):** Uses PostgreSQL `FOR UPDATE SKIP LOCKED` to claim batches of 25 rows without double-sending, enforces per-bot 25 msgs/sec token bucket, honors Telegram `429 retry_after`, auto-marks `403` users `isBlocked = true`, and personalizes `{{first_name}}` / `{{username}}`.
4. **VIP Lifecycle (`workers/membership-worker`):** Sends 3-day (`reminder3dSentAt`) and 24-hour (`reminder24hSentAt`) Telegram renewal links, kicks expired passes cleanly (`banChatMember` immediately followed by `unbanChatMember(only_if_banned: true)` so re-subscribing works anytime), and recovers stale `PROCESSING` outbox locks older than 5 minutes.
