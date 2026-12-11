# 04 — Architecture Decisions (ADRs) & Anti-Loophole Fix Log

## Architecture Decisions
- **ADR-001 (Single Monorepo + Isolated Docker Stack):** Deploy all 8 BotDeck services under `-p botdeck` on internal port `127.0.0.1:8092` so zero ports, volumes, or networks collide with sibling production stacks on Contabo VPS (`95.111.242.173`).
- **ADR-002 (PostgreSQL Transactional Outbox vs. Separate Queue Broker):** Use `OutboxMessage` with `FOR UPDATE SKIP LOCKED` + per-bot in-process token bucket (`25 msgs/sec`) to guarantee zero message loss and strict `429 retry_after` compliance with minimal RAM footprint (`384m`).
- **ADR-003 (OpenAI-Compatible AI Connector):** Support any OpenAI-compatible chat completions endpoint (including Google Gemini `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions` with `gemini-3.5-flash-lite`) so tenants can bring their own preferred model without code redeploys.
- **ADR-004 (Day-1 ₹99 7-Day Paid Trial + Hard Paywall + 3-Mode VIP Monetization):** New signups start in `TRIAL_PENDING` (`planExpiresAt < NOW()`) and unlock 7 full Growth days via a single-use `₹99` (incl. 18% GST) Razorpay pass (`POST /api/v1/billing/trial/order`), eliminating fake free-tier abuse while keeping Day-1 cash positive. Creators can monetize via Own Razorpay (`0%` commission even on Starter `₹999/mo`), 1-Click Manual Personal UPI/QR VIP Pass (`POST /api/v1/vip/subscriptions/manual`), or Platform Razorpay (`5%/3%/1.5%`).
- **ADR-005 (₹0 Official BotDeck Telegram Bot Verification + Native Phone Share OTP):** Rather than paying per-OTP fees or allowing unverified throwaway signups on `/register`, every new owner verifies via `@botdeck_live_emp_bot?start=verify_<token>` using Telegram's cryptographically verified `request_contact` share button (`contact.user_id === from.id`) + `SHA-256` hashed 6-digit OTP. This prevents duplicate `₹99` trial abuse (`unique phone` & `unique telegramUserId`) while automatically subscribing new signups as `signup_lead` for `₹0` onboarding follow-ups.

---

## Anti-Loophole Fix Log (Verified Root Causes & Permanent Fixes)

### FIX-001 (2026-12-10) — Nginx 502 Bad Gateway After Partial Container Rebuilds
- **Symptom:** Rebuilding `api` and `dashboard` while leaving `botdeck-nginx` running caused `502 Bad Gateway` on `/dashboard` and `/dashboard/login`.
- **Root Cause:** Static `upstream dashboard_upstream { server dashboard:3001; }` blocks in `nginx/nginx.conf` resolve Docker container IPs once at Nginx startup and never refresh when Docker assigns a new bridge IP to a recreated container.
- **Permanent Fix:** Replaced static `upstream` blocks in `nginx/nginx.conf` with Docker embedded DNS `resolver 127.0.0.11 valid=10s ipv6=off;` + variable-based `proxy_pass` (`$api_upstream`, `$dashboard_upstream`, `$admin_upstream`, `$website_upstream`) AND added `location = /favicon.ico { return 301 /icon.svg; }` eliminating `404` console noise.

### FIX-002 (2026-12-10) — Callback Button Flows Skipped Inbox Logging, Tags & Chained Broadcasts
- **Symptom:** Tapping interactive inline buttons (`CALLBACK` BotFlow, `flow_step`, or `bc_click:` broadcast CTAs) replied in Telegram without saving to Shared Team Inbox or assigning subscriber tags; broadcast click buttons could not chain into follow-up BotFlows.
- **Root Cause:** `TelegramWebhookService.handleCallbackQuery` called `deliverFlowPayload` directly without upserting conversation/tags or invoking `saveOutboundRecord`.
- **Permanent Fix:** Updated `webhooks.module.ts` + `workers/broadcast-worker/src/index.ts` so callback taps upsert subscriber + `assignTags`, personalize `{{first_name}}`, persist outbound replies into Inbox with live Socket.IO events, and allow `bc_click:<campaignId>:<callbackKey>` to BOTH increment `clickedCount` AND trigger any matching active `CALLBACK` BotFlow.

### FIX-003 (2026-12-10) — Real-Time Inbox `aiPaused` Lag After AI Handoff
- **Symptom:** When a user triggered a handoff keyword (`"human"` / `"counselor"`), DB updated `aiPaused: true` but the open Inbox UI stayed on `"Pause AI"` until refresh.
- **Root Cause:** `webhooks.module.ts` omitted `conversation` state in `emitNewMessage` and didn't emit `inbox:conversation_updated`, and `apps/dashboard/src/app/inbox/page.tsx` only listened to `inbox:message`.
- **Permanent Fix:** Emitted full `conversation` state + `inbox:conversation_updated` from `webhooks.module.ts` and handled both events cleanly in `apps/dashboard/src/app/inbox/page.tsx`.

### FIX-004 (2026-12-10) — Gemini OpenAI-Compatible Endpoint URL & Deprecated Model Default
- **Symptom:** `gemini-2.5-flash` returned HTTP `404` ("no longer available to new users, use `gemini-3.5-flash-lite`"), and pasting Gemini's base URL ending in `/openai` didn't auto-append `/chat/completions`, plus Gemini error arrays (`[{ error }]`) fell back to generic status messages and Markdown backticks rendered literally in Telegram.
- **Permanent Fix:** Updated `ai-agent.module.ts` to auto-append `/chat/completions` on `/openai`, parse array-format error bodies, strip literal Markdown `` `/command` `` / `**bold**` wrappers, and updated the Dashboard Google Gemini quick-setup preset to `gemini-3.5-flash-lite`.

### FIX-005 (2026-12-10) — Float32 `Creativity` Input Failing HTML5 `step="0.1"` Validation
- **Symptom:** Storing `0.35` in PostgreSQL Float column hydrated as `0.3499999940395355` in `/dashboard/ai-agent`, marking the Creativity `<input type="number" step="0.1">` invalid on form submit.
- **Permanent Fix:** Rounded `Number(Number(existing.temperature).toFixed(2))` during form hydration and set `step="0.05"` on `/dashboard/ai-agent`.

### FIX-006 (2026-12-10) — Dark Mode Native Scrollbars, Inbox HTML Tags & Form Accessibility
- **Root Cause:** Missing `color-scheme: dark;` on `html.dark`, unstripped Telegram `<b>` tags in Inbox message bubbles, inconsistent subscriber name display in Inbox sidebar vs. header, missing show/hide toggle on `/admin/login`, and unassociated `<label>` tags on `/vip/[planSlug]`.
- **Permanent Fix:** Added `html.dark { color-scheme: dark; }` to Dashboard & Admin globals, added `formatDisplayText` & `getSubscriberDisplayName` in Inbox, added eye toggle to `/admin/login`, added `aria-label`s & singular/plural fixes across Dashboard, and wired `htmlFor`/`id`/`name`/`autoComplete` on `/vip/[planSlug]`.

### FIX-007 (2026-12-10) — Remotion JPEG `yuvj420p` Pixel Format & Acoustic Caption Island Drift
- **Root Cause:** Default Remotion `renderMedia` JPEG intermediate frames encoded output as `yuvj420p` instead of strict `yuv420p`, and raw LLM audio word timestamps drifted `+0.30s` across silent pauses.
- **Permanent Fix:** Switched Remotion render to `imageFormat: "png"` (producing strict `yuv420p` with lossless `-c:v copy` broadcast mastering) and built `marketing-videos-v3/pipeline/asr-align.ts` + `build-timeline.ts` locking every spoken clause 1-to-1 inside its exact FFmpeg `silencedetect` speech island (`0ms` onset/offset drift).
