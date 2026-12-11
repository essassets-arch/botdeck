# 01 — BotDeck Scope, Use Cases & SOP

## 1. Locked Product Scope
BotDeck is a multi-tenant B2B & Creator Telegram Automation and Monetization SaaS built strictly on the **Official Telegram Bot API & Telegram Business API**:
1. **1-Click Bot & Channel Sync:** Validate `@BotFather` token live, encrypt at rest, auto-register webhook with cryptographic secret, auto-track admin Channels & Supergroups + verify `canInviteUsers` / `canRestrictMembers` / `canDeleteMessages`.
2. **Paid VIP Channel & Group Subscriptions:** Hosted Razorpay checkout (`/vip/[planSlug]`) + in-Telegram `/subscribe` menu, HMAC-SHA256 `timingSafeEqual` payment verification, 1-person 48h Telegram invite minting, 3d/24h renewal DMs, and automatic `banChatMember` + `unbanChatMember` expiry kicks.
3. **Request-to-Join Lead Capture & Auto-DM Funnels:** Handle `chat_join_request` in `AUTO_APPROVE`, `BUTTON_APPROVE`, or `MANUAL` mode with welcome text/media, tag assignment, and Inbox lead capture.
4. **No-Code Flows, Deep Links & Group Shield:** Multi-button inline menus (`URL` + `CALLBACK` + multi-step `flow_step`), `/start <payload>` attribution tracking, and Supergroup anti-spam link deletion + 1-tap human verification.
5. **24/7 AI Sales & Support Assistant + Telegram Business Mode:** OpenAI-compatible provider connector (verified live with Google Gemini `gemini-3.5-flash-lite`), `typing` chat actions, conversation history + VIP profile context, handoff keywords that auto-pause AI and notify team.
6. **Real-Time 3-Column Shared Team Inbox:** Live WebSocket thread, human takeover auto-pausing AI, subscriber tags, VIP status, and internal team notes.
7. **₹0 Broadcast Campaigns:** Immediate & scheduled segmented broadcasts (`ALL`, `TAGS`, `VIP_ACTIVE`, `VIP_EXPIRED`) with `{{first_name}}` personalization, 25 msgs/sec token-bucket pacing, `429 retry_after`, `403` block cleanup, and tracked button click attribution (including chained callback flows).
8. **8-Module Super Admin Control Plane (`/admin`):** Live revenue/GMV/payout ledger, tenant management, session revocation, global bots monitor, plan/Razorpay config, system telemetry/outbox recovery, contact inquiries, and immutable audit logs.

## 2. Explicit Non-Goals
- No unofficial MTProto userbot scraping, unsolicited cold-spamming, or bypassing Telegram rate limits.
- No fake/mock Razorpay payment bypasses — real Razorpay keys must be configured in Super Admin (`SystemSetting`) or Organization Settings (`useOwnRazorpay`) before live INR checkout completes.
- No separate per-customer deployments; strictly multi-tenant isolated via `organizationId`.

## 3. Verified Flagship Scenario — Coach / Paid Community (`@botdeck_live_emp_bot`)
Configured live on production (`https://botdeck.emperorsmartsolutions.com`):
- **VIP Cohort Plan:** `Pro Builders 6-Week VIP Cohort` (`₹999/mo`, `/vip/pro-builders-cohort`) + `VIP Inner Circle` (`₹999/mo`, `/vip/vip-inner-circle`).
- **Join Funnel:** `Coach VIP Channel Join Funnel` (`BUTTON_APPROVE`, tags `join_lead, coach_community`).
- **Deep Link:** `https://t.me/botdeck_live_emp_bot?start=coach_reel` (`ig_reel, coach_lead`).
- **Interactive Flows:** `/menu` (3-button menu) → `coach_syllabus` → `coach_fees` + keyword `syllabus`.
- **AI Enrollment Advisor:** Google Gemini `gemini-3.5-flash-lite` trained on 6-week schedule, recordings, ₹999 pricing, and handoff words (`human, agent, counselor, call, refund`).
- **Broadcast:** `Coach Live Cohort Kickoff Reminder` with personalized `{{first_name}}` + `📚 Open Syllabus` tracked button chaining directly into `coach_syllabus`.
