// Standard paid-tier reference rates for gemini-2.5-flash (USD per 1,000,000 tokens).
export const DEFAULT_PRICING = {
  inputUsdPer1M: 0.3,
  outputUsdPer1M: 2.5,
};

/**
 * Computes USD cost from token counts and per-1M rates.
 * @param {{ promptTokens: number, outputTokens: number, inputUsdPer1M?: number, outputUsdPer1M?: number }} params
 * @returns {number}
 */
export function estimateCostUsd({ promptTokens, outputTokens, inputUsdPer1M, outputUsdPer1M }) {
  const inRate =
    inputUsdPer1M ??
    (process.env.LLM_INPUT_USD_PER_1M !== undefined && process.env.LLM_INPUT_USD_PER_1M !== ''
      ? Number(process.env.LLM_INPUT_USD_PER_1M)
      : DEFAULT_PRICING.inputUsdPer1M);
  const outRate =
    outputUsdPer1M ??
    (process.env.LLM_OUTPUT_USD_PER_1M !== undefined && process.env.LLM_OUTPUT_USD_PER_1M !== ''
      ? Number(process.env.LLM_OUTPUT_USD_PER_1M)
      : DEFAULT_PRICING.outputUsdPer1M);
  const p = Math.max(0, Number(promptTokens) || 0);
  const o = Math.max(0, Number(outputTokens) || 0);
  const raw = (p / 1_000_000) * inRate + (o / 1_000_000) * outRate;
  return Number(raw.toFixed(8));
}
