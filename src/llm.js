import { modelConfig } from './model/config.js';
import { callGeminiSemanticModel } from './model/gemini.js';
import { callOpenAI } from './model/openai.js';

export { DEFAULT_LLM_PROVIDER, DEFAULT_LLM_MODEL } from './model/config.js';
export { buildSemanticPrompt } from './model/prompt.js';
export { DEFAULT_PRICING, estimateCostUsd } from './model/pricing.js';
export { callGeminiSemanticModel };

/**
 * @param {{prompt:string, signal?:AbortSignal, provider?:string, model?:string, fetchImpl?:typeof fetch}} options
 * @param {Record<string,string>} [env]
 */
export async function callSemanticModel(options, env = process.env) {
  const config = modelConfig(options, env);
  if (config.provider === 'openai') return callOpenAI(config, options);
  return callGeminiSemanticModel({ ...options, ...config });
}
