/**
 * Resolves the database URL. Accepts DATABASE_URL, or the variables the Vercel↔Supabase
 * integration creates (POSTGRES_URL). Strips integration-only query params postgres.js
 * would otherwise send to the server as settings.
 */
export function databaseUrl(env: Record<string, string | undefined> = process.env): string | undefined {
  const raw = env.DATABASE_URL || env.POSTGRES_URL || env.POSTGRES_PRISMA_URL;
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    u.searchParams.delete("supa");
    u.searchParams.delete("pgbouncer");
    const local = ["localhost", "127.0.0.1", "::1"].includes(u.hostname) || u.hostname.endsWith(".local");
    if (!local && !u.searchParams.has("sslmode")) u.searchParams.set("sslmode", "require");
    return u.toString();
  } catch {
    return raw;
  }
}
