# CLAUDE.md — Founder OS development instructions

Founder OS is Usama Abbas Dahri's lifelong personal business operating system.
Read `BUSINESS_CONTEXT.md` (who/what/why), `PRODUCT_REQUIREMENTS.md` and
`INTELLIGENCE_REQUIREMENTS.md` (what to build), `ARCHITECTURE.md` (how), and `PROGRESS.md`
(where we are) before making changes. Update `PROGRESS.md` after meaningful changes.

## Permanent product rules
- **Never fabricate data.** No invented completed work, revenue, ad results, customer counts,
  exchange rates, KPIs, course curricula or instructor teachings. Unknown → "Not Set" /
  "Needs Update". Seeded suggestions are `backlog`/`proposed`/`isSuggested` only.
- **Never pretend success.** UI and AI report an action as done only after the DB write succeeded.
- **Do not hardcode the initial businesses** anywhere except `src/lib/seed-data.ts`.
  Navigation, dashboards and AI read businesses from the database.
- **Parked ventures** (priority `parked`/`someday` or lifecycle `parked`/`paused`/`archived`, or
  `paused_until` in the future) get no inactivity alerts and no daily execution recommendations.
- **Meaningful progress ≠ admin activity.** Only the actions in
  `src/lib/domain/activity.ts → MEANINGFUL_ACTIONS` count as progress.
- **Explainable intelligence only.** Health assessments, focus recommendations and pulse
  sections must carry human-readable reasons. No opaque scores.
- **Tone:** encouraging, honest, accountability-oriented. No guilt, insults or pressure. No emojis
  in the UI.
- **Confidentiality:** consultancy/client businesses (`is_confidential`) — never suggest publishing
  or transferring their material without explicit authorization.
- **Founder timezone:** Asia/Karachi by default (user setting). "Today" is computed in the user's
  timezone (`src/lib/dates.ts`). Deadlines are plain `date` strings.
- **AI is optional.** Every core workflow must work without any AI key. Keys stay server-side.
- **AI permission modes** (`suggest_only`, `smart_assistant`, `review_required`) are enforced in
  `src/lib/ai/tools.ts`; high-risk tools (deletion, archiving, bulk, financial, unrequested
  priority changes, external comms) always require explicit confirmation.
- Prefer soft deletion (`deleted_at`) and record reversible actions for undo.

## Architecture rules
- Next.js 16 App Router + TypeScript (strict) + Tailwind CSS 4. Server Components fetch data via
  `src/lib/domain/*`; mutations are Server Actions in `src/app/actions/*` (or route handlers in
  `src/app/api/*`). Next 16 uses `proxy.ts` (formerly middleware) — only for optimistic cookie
  redirects; real auth checks happen server-side via `requireUser()`.
- **Every user-data query runs inside `withUser(db, userId, tx => …)`** (`src/db/client.ts`), which
  sets `app.user_id` and `SET LOCAL ROLE founder_app` so PostgreSQL RLS enforces owner isolation.
  Never query user data on the bare `db` handle. Auth code (sessions, login) is the only exception.
- Always also filter by `ownerId` in application code (defense in depth) and validate all input
  with Zod (`src/lib/validation.ts`).
- Schema lives in `src/db/schema.ts`. Change it, then `npm run db:generate` to create a migration.
  New tables must have `owner_id`; any hand-written migration that adds tables must end with
  `SELECT app.finalize_security();`.
- Record activity with `logActivity()` for important changes (status, priority, deadlines,
  completions) so neglect detection and history stay accurate.
- Deterministic logic (inactivity, pulse, capacity, parsing, dates) lives in pure functions under
  `src/lib/intelligence/` and `src/lib/parse/` with unit tests.
- AI: provider adapters in `src/lib/ai/providers/`; tools + permission enforcement in
  `src/lib/ai/tools.ts`; the conversation loop in `src/lib/ai/chat.ts`. Conversation history is
  append-only and replayed verbatim (required for Claude preserved thinking and prompt caching);
  the system prompt and tool list are fixed per conversation; per-turn context goes into the user
  turn. Default model `claude-opus-5-5` (configurable in Settings).
- UI primitives in `src/components/ui/`. Visual language (founder request, Dec 2026): **premium,
  glossy and gradient-led but calm** — layered glass surfaces, soft glows, each business shown with
  its logo and a gradient from its two brand colours (`accentColor` → `secondaryColor`). Keep text
  contrast readable, motion subtle, no emojis. Mobile layouts must work at 375 px.
- Logos live in `media_assets` (bytea, owner-scoped, RLS) and are served only through the
  authenticated `/api/media/[id]` route — never in `public/` (client brands are confidential).
- Business `priority` may be null ("Not set") until confirmed; use `priorityLabel()`.

## Commands
- `npm run dev` — dev server (needs `DATABASE_URL`).
- `npm run db:migrate` / `npm run db:seed` / `npm run db:setup`.
- `npm run typecheck`, `npm run lint`, `npm test` (Vitest, uses `founder_os_test` DB),
  `npm run test:e2e` (Playwright).
- `npm run cron:run` — run scheduled jobs once locally.

## Definition of done for any change
Type check, lint and tests pass; no placeholder buttons; data persists across reloads; mobile
layout checked; PROGRESS.md updated.
