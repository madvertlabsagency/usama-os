/**
 * USD per million tokens, from Anthropic's published pricing. Only models listed here
 * get a cost; for any other model the cost is recorded as unknown (never guessed).
 */
const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
};

export function priceKnown(model: string) {
  return model in PRICES;
}

export function costUsd(model: string, u: { input: number; output: number; cacheRead: number; cacheWrite: number }): number | null {
  const p = PRICES[model];
  if (!p) return null;
  return (u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1_000_000;
}
