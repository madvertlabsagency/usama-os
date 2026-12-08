# Founder OS

One Founder. Multiple Ventures. One System.

## Local setup
1. `cp .env.example .env.local`, then set `DATABASE_URL`, `APP_SECRET` and `CRON_SECRET`.
2. `npm install && npm run db:migrate`
3. `npm run dev`. Open `/setup` to create your account and choose to load your businesses.
   You can also create the account from the CLI: `npm run user:create -- --email you@x.com --name "Name" --password "..." --seed`.

## Deploy (Vercel + Supabase)
1. Create a Supabase project. Use its pooled connection string (port 6543) as `DATABASE_URL`.
2. Run `DATABASE_URL=... npm run db:migrate` once.
3. In Vercel, set these environment variables:
   - `DATABASE_URL`
   - `APP_SECRET`
   - `APP_URL`
   - `CRON_SECRET`
   - `SETUP_TOKEN`
   - `ANTHROPIC_API_KEY` (optional)
4. Deploy. Open `/setup` with your SETUP_TOKEN.
5. Install on your phone:
   - Android (Chrome): use the "Install app" button.
   - iPhone (Safari): Share → Add to Home Screen.

## Commands
`npm run typecheck` · `npm run lint` · `npm test` · `npm run cron:run` · `npm run user:reset-password -- --email ... --password ...`
