# 03 — BotDeck Design System, IA & Accessibility Spec

## 1. Visual Identity & Theme System
- **Brand Mark:** Original geometric SVG (`packages/ui/src/BrandLogo.tsx`, mirrored in `icon.svg` / `apple-icon.svg`) — zero Telegram trademarked paper-plane logo usage; non-affiliation disclaimer maintained in website footer.
- **Zero-Flicker Dark / Light Mode:**
  - `darkMode: 'class'` powered by synchronous `<head>` pre-paint script reading `localStorage.getItem('botdeck_theme')` + `ThemeToggle` in both Dashboard and Super Admin headers & login screens.
  - `html.dark { color-scheme: dark; }` enforced in `apps/dashboard/src/app/globals.css` and `apps/admin/src/app/globals.css` so native scrollbars and `<input type="datetime-local">` controls match dark mode seamlessly.
- **Surface Palette:**
  - Light mode: Frosted white glass (`bg-white/80 backdrop-blur-xl`) on soft ice-sky radial canvas (`#f6f8fc`).
  - Dark mode: Deep obsidian (`#07090f`) with subtle cyan/indigo aurora glow (`rgba(14,165,233,0.12)` / `rgba(99,102,241,0.12)`) and crisp `border-slate-800` glass cards (`bg-slate-900/80`).

## 2. Dashboard Sidebar Information Architecture (`DashboardShell.tsx`)
Fixed desktop sidebar (`lg:fixed lg:inset-y-0 lg:w-64`, `lg:pl-64` on main container — zero scroll jitter!) + accessible mobile drawer (`aria-label` on open/close buttons):
1. **Home** (`/dashboard`) — 6 clickable Command-Center KPI tiles + 14-day live DB bar charts + Recent VIP Sales & Broadcasts.
2. **Telegram Bots** (`/dashboard/bots`) — 1-Click `@BotFather` connect (with show/hide token toggle) + tracked admin Channels/Supergroups with live permission health badges and amber `Ban Users` reminder when missing.
3. **Paid VIP Passes** (`/dashboard/vip`) — Plans, Active Subscribers (Resend Invite / Kick), and Creator Payout Ledger.
4. **Join Funnels** (`/dashboard/join-funnels`) — Request-to-Join lead capture rules + live pending review queue.
5. **Flows & Shield** (`/dashboard/automations`) — Multi-button interactive Bot Flow builder with 1-click Coach presets, `/start` Deep Links, and Supergroup Anti-Spam Shield.
6. **AI Sales Agent** (`/dashboard/ai-agent`) — 1-click Google Gemini (`gemini-3.5-flash-lite`) / OpenAI setup + Coach Enrollment Advisor preset + Live Test panel + Connected Telegram Business Accounts.
7. **Team Inbox** (`/dashboard/inbox`) — Real-time 3-column WebSocket inbox (`Live Connected` pill, live `Pause AI` / `Resume AI` sync, HTML-tag-clean bubbles, subscriber tags, VIP badge, and internal team notes).
8. **Broadcasts** (`/dashboard/campaigns`) — Immediate & scheduled `₹0` broadcasts with live audience preview, `{{first_name}}` support, and Sent / Blocked / Clicks telemetry.
9. **Billing & GST** (`/dashboard/billing`) — SaaS tier upgrades + printable GST tax invoices.
10. **Settings & API** (`/dashboard/settings`) — Profile, password (with show/hide toggle), org GST/direct Razorpay keys, team roles, and `bdk_live_` integration keys.

## 3. Copy & Accessibility Standards
- Plain, benefit-first human UI copy across all tenant screens (zero `AES-256-GCM`, `RBAC`, `SHA-256`, `getMe`, `chat_join_request`, or `Socket.IO` jargon).
- Show/hide password toggles (`type="button"`, `aria-label`) on `/dashboard/login`, `/admin/login`, bot token input, AI provider key input, Razorpay secret input, and Change Password form.
- Explicit `<label htmlFor>` + `id`/`name`/`autoComplete` on all public checkout inputs (`/vip/[planSlug]`).
