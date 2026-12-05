/**
 * USD per 1M tokens (input, output) for the small models we expect in
 * OPENAI_CHAT_MODEL. An estimate for analytics only; unknown models give null.
 */
const PRICES: Record<string, { input: number; output: number }> = {
  "gpt-4o-mini": { input: 0.15, output: 0.6 },
  "gpt-4.1-mini": { input: 0.4, output: 1.6 },
  "gpt-4.1-nano": { input: 0.1, output: 0.4 },
  "gpt-5-mini": { input: 0.25, output: 2 },
  "gpt-5-nano": { input: 0.05, output: 0.4 },
};

export function estimateCostUsd(
  model: string,
  usage: { inputTokens: number; outputTokens: number },
): number | null {
  // Dated snapshots ("gpt-4o-mini-2024-07-18") price like their base model.
  const base = Object.keys(PRICES).find((name) => model === name || model.startsWith(`${name}-`));
  const price = base ? PRICES[base] : undefined;
  if (!price) return null;
  return (usage.inputTokens * price.input + usage.outputTokens * price.output) / 1_000_000;
}
