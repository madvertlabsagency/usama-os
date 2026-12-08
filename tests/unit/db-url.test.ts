import { describe, expect, it } from "vitest";
import { databaseUrl } from "@/db/url";

describe("databaseUrl", () => {
  it("accepts the Supabase integration variable and strips unsupported params", () => {
    const u = databaseUrl({ POSTGRES_URL: "postgres://u:p@aws-0.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x" })!;
    expect(u).toContain("sslmode=require");
    expect(u).not.toContain("supa=");
  });
  it("prefers DATABASE_URL and requires SSL for remote hosts only", () => {
    expect(databaseUrl({ DATABASE_URL: "postgres://u:p@db.example.com:5432/x", POSTGRES_URL: "postgres://other" })).toContain("db.example.com:5432/x?sslmode=require");
    expect(databaseUrl({ DATABASE_URL: "postgres://u:p@localhost:5432/x" })).not.toContain("sslmode");
    expect(databaseUrl({})).toBeUndefined();
  });
});
