import { describe, expect, it } from "vitest";
import { permissionFor, toolSchemas, TOOLS } from "@/lib/ai/tools";
import { costUsd, priceKnown } from "@/lib/ai/pricing";

describe("AI permission modes", () => {
  it("reads always execute; high-risk always needs approval", () => {
    for (const m of ["suggest_only", "smart_assistant", "review_required"] as const) {
      expect(permissionFor(m, "read")).toBe("execute");
      expect(permissionFor(m, "high")).toBe("propose");
    }
    expect(permissionFor("smart_assistant", "low")).toBe("execute");
    expect(permissionFor("suggest_only", "low")).toBe("propose");
    expect(permissionFor("review_required", "low")).toBe("propose");
  });
  it("marks deletion, pausing and finance as high risk", () => {
    const risk = Object.fromEntries(TOOLS.map((t) => [t.name, t.risk]));
    for (const n of ["delete_task", "pause_business", "record_transaction", "set_business_priority"]) expect(risk[n]).toBe("high");
  });
  it("exports flat object JSON schemas", () => {
    for (const s of toolSchemas()) {
      expect(s.input_schema.type).toBe("object");
      expect(JSON.stringify(s.input_schema)).not.toContain("$ref");
    }
  });
});

describe("pricing", () => {
  it("prices the default model and refuses to guess others", () => {
    expect(priceKnown("claude-opus-5-5")).toBe(true);
    expect(costUsd("claude-opus-5-5", { input: 1_000_000, output: 0, cacheRead: 0, cacheWrite: 0 })).toBeCloseTo(4);
    expect(costUsd("claude-sonnet-5-5", { input: 1_000_000, output: 1_000_000, cacheRead: 0, cacheWrite: 0 })).toBeCloseTo(12);
    expect(costUsd("claude-haiku-5-5", { input: 10_000, output: 1_000, cacheRead: 0, cacheWrite: 0 })).toBeCloseTo(0.0015);
    expect(costUsd("claude-haiku-5-5", { input: 200_000, output: 0, cacheRead: 0, cacheWrite: 0 })).toBeCloseTo(0.1);
    expect(costUsd("unknown-model", { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 })).toBeNull();
  });
});
