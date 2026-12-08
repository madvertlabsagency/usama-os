import { describe, expect, it } from "vitest";
import { interpretDump, type BusinessRef } from "@/lib/parse/braindump";

const biz: BusinessRef[] = [
  { id: "m", name: "Markhor Patches", shortName: "Markhor", aliases: ["markhor"] },
  { id: "k", name: "Kyvera", shortName: null, aliases: [] },
];
const today = "2026-12-08"; // Tuesday

describe("brain dump", () => {
  it("splits lines, detects business, Roman Urdu dates and labels", () => {
    const items = interpretDump("Markhor PVC pricing finalize karna kal\nidea: Kyvera bundle offer", biz, today);
    expect(items).toHaveLength(2);
    expect(items[0].businessId).toBe("m");
    expect(items[0].dueDate).toBe("2026-12-09");
    expect(items[0].kind).toBe("task");
    expect(items[1].kind).toBe("idea");
    expect(items[1].title.toLowerCase()).not.toMatch(/^idea/);
    expect(items[1].businessId).toBe("k");
  });
  it("never invents a business when none is mentioned", () => {
    const [item] = interpretDump("call the accountant", biz, today);
    expect(item.businessId).toBeNull();
  });
});
