# PROGRESS — Founder OS

_Last updated: 2026-12-08_

## Built and verified
- **Foundation:** Next.js 16 App Router, TypeScript strict, Tailwind 4, Drizzle + PostgreSQL. Row-level security on every user table via `withUser()`, plus RLS integration test. Password auth with rate limiting and hashed session tokens. One-time `/setup` flow (SETUP_TOKEN required in production).
- **Businesses:** all 9 seeded from `src/lib/seed-data.ts`, including Markhor Patches with **priority not set** (confirmed at `/onboarding`). Workspace tabs per business: status, why, goals, milestones, projects, tasks, targets, KPIs, roadmap, decisions, notes/docs, SOPs/systems, finance, team, learning, activity, settings (modules, pause, archive).
- **Design:** light gradient theme by default (dark is optional). Glass surfaces, a per-business gradient from its two brand colours, and the logo in front of the business name everywhere. Vision Board at `/vision`.
- **Logos:** uploaded at Settings → Brand Logos and stored in the DB (`media_assets`). Served only via the authenticated `/api/media/[id]`.
- **Execution:**
  - Today (top 3, focus timer, evening review) and Weekly Planner (targets, capacity, Not This Week, carry forward).
  - Brain dump with Roman Urdu date parsing and an editable preview.
  - Tasks board, calendar, time log, momentum heatmap.
  - Weekly and monthly reviews.
- **Intelligence:** inactivity thresholds by priority (parked/someday/paused exempt), explainable health, Business Pulse, alerts with snooze/handled/pause, notifications, daily cron (`/api/cron/tick`, Vercel Cron, CRON_SECRET).
- **Learning:** Mission 90, concepts with spaced revision, implementation matrix.
- **Finance:** per-currency totals with no conversion and no invented rates, plus CSV export. Full JSON export at Settings → Data.
- **AI Chief of Staff (`/ai`):** Anthropic Claude, default `claude-opus-5-5`.
  - Tools with permission modes; high-risk actions always become proposals that need approval.
  - Usage and cost recording, budget limit.
  - Shows an honest "not connected" state when there is no `ANTHROPIC_API_KEY`.
- **PWA:** manifest, icons, service worker (never caches business data), offline page, Install button, iOS Add to Home Screen instructions.

## Checks
- `npm run typecheck`: clean.
- `npm run lint`: 0 errors.
- `npm test`: 14 tests (inactivity, dates, revision, brain dump, AI permissions/schemas, pricing, RLS isolation).
- `next build`: succeeds.
- Key pages checked at 1440 px and 375 px.

## Not done yet / next
- OpenAI provider adapter (only Anthropic is implemented).
- Email and push delivery: disabled until configured.
- Playwright e2e suite (`tests/e2e`) not written yet. Manual browser checks were done instead.
- Logos must be uploaded by the founder. Images sent in chat do not reach the server.

## Assumptions
- Niksol is spelled as on its logo. The gold "e" logo belongs to Earthly Elementals.
- Cron runs once daily (Vercel Hobby limit). The dashboard also runs a scan opportunistically when it is more than 4 hours old.

## Deployment (2026-12-08)
- Live on Vercel project `usama-os` (auto-deploys from GitHub `main`), database on Supabase (Tokyo, `ap-northeast-1`).
- Functions pinned to `hnd1` (Tokyo) in `vercel.json`. DB round trip went from ~160 ms (server in iad1) to ~4 ms.
- Migrations run during every Vercel build (`vercel-build`). The app reads `DATABASE_URL`, or `POSTGRES_URL` from the Supabase integration.
- `/api/health` (signed in only) shows the server region, the database region and DB latency.

## Voice notes and calendar link (2026-12-08)
- **Voice input** (AI chat and Brain dump): a mic button using the browser's speech recognition (Urdu `ur-PK` or English).
  - It records until Stop is pressed, restarting the recognizer across pauses. Only the transcript reaches the server.
  - The transcript is cleaned into bullet points by Claude Haiku 5.5 at low effort (`src/lib/ai/polish.ts`). Output can be Roman Urdu, Urdu or English.
  - The clean-up counts toward the AI budget. If AI is off, over budget, or fails, the raw transcript is kept and the reason is shown.
  - Tested with a simulated recognizer. Not yet tested on a real phone or with a real API key.
- **Calendar link** (`/settings/calendar`): a private, revocable `.ics` subscription (`/api/calendar/feed/<token>.ics`) for Google Calendar or the iPhone calendar.
  - Contains open tasks with due dates, milestones and calendar events from −14 to +180 days.
  - Reminders are at 09:00 for all-day items and 15 minutes before for timed items.
  - Confidential client businesses show as "Confidential client work" unless the founder opts in.
  - One-way only: nothing is read from Google.
- Fixed a chat bug: an effect returned a value, which caused "destroy is not a function" when leaving `/ai`.
