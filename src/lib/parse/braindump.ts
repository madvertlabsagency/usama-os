/**
 * Deterministic brain-dump splitter (English / Roman Urdu / Urdu).
 * Produces *suggestions* only — the founder previews and confirms before anything is saved.
 */
import type { ISODate } from "@/lib/dates";
import { parseWhen } from "./dates";

export type BusinessRef = { id: string; name: string; shortName?: string | null; aliases: string[] };

export type DumpItem = {
  text: string;
  title: string;
  kind: "task" | "idea" | "decision" | "note";
  businessId: string | null;
  businessName: string | null;
  dueDate: ISODate | null;
  dueTime: string | null;
  priority: "p0" | "p1" | "p2" | "p3";
  status: "backlog" | "planned" | "waiting" | "completed";
  confidence: "high" | "medium" | "low";
  reasons: string[];
};

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function splitDump(raw: string): string[] {
  const firstPass = raw
    .replace(/\r/g, "")
    .split(/\n+|;|۔|(?<=[.!?])\s+(?=[A-Z؀-ۿ])/)
    .map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const seg of firstPass) {
    // Split on connectors only when both halves are substantial clauses.
    const parts = seg.split(/,\s+|\s+(?:aur|and|phir|then|اور)\s+/i);
    let buffer = "";
    for (const p of parts) {
      const candidate = buffer ? `${buffer} ${p}` : p;
      if (wordCount(p) >= 3 && buffer && wordCount(buffer) >= 3) {
        out.push(buffer.trim());
        buffer = p;
      } else {
        buffer = candidate;
      }
    }
    if (buffer.trim()) out.push(buffer.trim());
  }
  return out.map((s) => s.replace(/[.,;]+$/, "").trim()).filter((s) => s.length > 1);
}

export function detectBusiness(text: string, businesses: BusinessRef[]): BusinessRef | null {
  const lower = ` ${text.toLowerCase()} `;
  let best: { b: BusinessRef; len: number } | null = null;
  for (const b of businesses) {
    const terms = [b.name, b.shortName ?? "", ...b.aliases].map((t) => t.toLowerCase().trim()).filter((t) => t.length >= 2);
    for (const term of terms) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`);
      if (re.test(lower) && (!best || term.length > best.len)) best = { b, len: term.length };
    }
  }
  return best?.b ?? null;
}

const PRIORITY_WORDS: [RegExp, DumpItem["priority"]][] = [
  [/\b(critical|emergency|p0)\b/i, "p0"],
  [/\b(urgent|asap|zaroori|zaruri|foran|important|p1)\b|ضروری|فوراً/i, "p1"],
  [/\b(low priority|someday|kabhi|p3)\b/i, "p3"],
];

export function interpretItem(text: string, businesses: BusinessRef[], today: ISODate): DumpItem {
  const reasons: string[] = [];
  const business = detectBusiness(text, businesses);
  if (business) reasons.push(`Mentions ${business.name}`);
  const when = parseWhen(text, today);
  if (when.date) reasons.push(`Date phrase "${when.matches[0]}"`);
  let priority: DumpItem["priority"] = "p2";
  for (const [re, p] of PRIORITY_WORDS) {
    if (re.test(text)) {
      priority = p;
      reasons.push(`Priority word → ${p.toUpperCase()}`);
      break;
    }
  }
  let kind: DumpItem["kind"] = "task";
  if (/\b(idea|soch raha|sochna|maybe|shayad|what if)\b|خیال/i.test(text)) kind = "idea";
  else if (/\b(decided|decision|faisla|tay kiya|final kiya)\b|فیصلہ/i.test(text)) kind = "decision";
  let status: DumpItem["status"] = when.date ? "planned" : "backlog";
  if (/\b(waiting|intezar|nahi aayi|nahi aaya|nahi ayi|pending from)\b|انتظار/i.test(text)) {
    status = "waiting";
    reasons.push("Sounds like waiting on someone");
  } else if (/\b(done|completed|complete kar (?:diye|diya|di)|ho gaya|ho gaye|kar diya|kar diye|finished)\b/i.test(text)) {
    status = "completed";
    reasons.push("Sounds already completed");
  }
  // Leading labels like "Idea:", "Decided:", "Note:" set the type and are dropped from the title.
  const label = text.match(/^\s*(idea|decided|decision|faisla|note|task|todo)\s*[:\-–]\s*/i);
  if (label) {
    const l = label[1].toLowerCase();
    if (l === "note") kind = "note";
    else if (l === "task" || l === "todo") kind = "task";
  }
  const stripped = label ? text.slice(label[0].length) : text;
  const title = stripped.charAt(0).toUpperCase() + stripped.slice(1);
  const confidence: DumpItem["confidence"] = business && (when.date || kind !== "task") ? "high" : business ? "medium" : "low";
  return {
    text,
    title: title.slice(0, 240),
    kind,
    businessId: business?.id ?? null,
    businessName: business?.name ?? null,
    dueDate: when.date,
    dueTime: when.time,
    priority,
    status,
    confidence,
    reasons,
  };
}

export function interpretDump(raw: string, businesses: BusinessRef[], today: ISODate): DumpItem[] {
  return splitDump(raw).map((seg) => interpretItem(seg, businesses, today));
}
