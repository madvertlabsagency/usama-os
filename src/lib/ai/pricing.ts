/**
 * USD per million tokens, from Anthropic's published pricing. Only models listed here
 * get a cost; for any other model the cost is recorded as unknown (never guessed).
 */
type Price = { input: number; output: number; cacheRead: number; cacheWrite: number };
const PRICES: Record<string, Price> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  // Haiku 5.5: $0.10 / $0.50 for prompts up to 100K tokens; $0.50 / $2.50 above that.
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};
const LONG_PROMPT: Record<string, { over: number; price: Price }> = {
  "claude-haiku-5-5": { over: 100_000, price: { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 } },
};

/** Models offered in Settings, cheapest first, with their published price per million tokens. */
export const AI_MODEL_OPTIONS = [
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 — cheapest, quick answers ($0.10 / $0.50 per M tokens)" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 — balanced ($2 / $10 per M tokens)" },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5 — most capable ($4 / $20 per M tokens)" },
];

export function priceKnown(model: string) {
  return model in PRICES;
}

export function costUsd(model: string, u: { input: number; output: number; cacheRead: number; cacheWrite: number }): number | null {
  let p = PRICES[model];
  if (!p) return null;
  const long = LONG_PROMPT[model];
  if (long && u.input + u.cacheRead + u.cacheWrite > long.over) p = long.price;
  return (u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1_000_000;
}
