import { DEFAULT_LLM_MODEL, DEFAULT_LLM_PROVIDER } from './config.js';
import { estimateCostUsd } from './pricing.js';
import { SYSTEM_INSTRUCTION } from './prompt.js';

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['verdicts'],
  properties: {
    verdicts: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['constraint', 'verdict', 'evidence'],
        properties: {
          constraint: { type: 'STRING' },
          verdict: { type: 'STRING', enum: ['pass', 'violation', 'unsure'] },
          evidence: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              required: ['line', 'text'],
              properties: {
                line: { type: 'INTEGER' },
                text: { type: 'STRING' },
              },
            },
          },
        },
      },
    },
  },
};

/**
 * Calls the Google Gemini generateContent REST endpoint for semantic constraint evaluation.
 * @param {{
 *   prompt: string,
 *   apiKey?: string,
 *   model?: string,
 *   fetchImpl?: typeof fetch,
 *   signal?: AbortSignal,
 *   inputUsdPer1M?: number,
 *   outputUsdPer1M?: number,
 *   thinkingBudget?: number
 * }} options
 */
export async function callGeminiSemanticModel(options) {
  const apiKey = options.apiKey ?? process.env.LLM_API_KEY ?? '';
  if (!apiKey) {
    throw new Error('LLM_API_KEY is missing');
  }

  const model = options.model || process.env.LLM_MODEL || DEFAULT_LLM_MODEL;
  const fetchFn = options.fetchImpl ?? fetch;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  /** @type {Record<string, unknown>} */
  const generationConfig = {
    temperature: 0,
    responseMimeType: 'application/json',
    responseSchema: RESPONSE_SCHEMA,
  };
  if (model.startsWith('gemini-2.5')) {
    generationConfig.thinkingConfig = {
      thinkingBudget: options.thinkingBudget ?? 1024,
    };
  }

  const startedAt = Date.now();
  const res = await fetchFn(url, {
    method: 'POST',
    redirect: 'error',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts: [{ text: options.prompt }] }],
      generationConfig,
    }),
    signal: options.signal,
  });

  const latencyMs = Date.now() - startedAt;
  const rawBody = await res.text();
  /** @type {any} */
  let parsed = null;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    parsed = null;
  }

  const requestId =
    (typeof parsed?.responseId === 'string' && parsed.responseId) ||
    res.headers?.get?.('x-goog-request-id') ||
    res.headers?.get?.('x-request-id') ||
    null;

  if (!res.ok) {
    const err =
      /** @type {Error & { status?: number, requestId?: string | null, latencyMs?: number }} */ (
        new Error(`Gemini API HTTP ${res.status}`)
      );
    err.status = res.status;
    err.requestId = requestId;
    err.latencyMs = latencyMs;
    throw err;
  }

  const parts = Array.isArray(parsed?.candidates?.[0]?.content?.parts)
    ? parsed.candidates[0].content.parts
    : [];
  const responseText = parts
    .filter((p) => p && typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('');

  const usage = parsed?.usageMetadata ?? {};
  const promptTokens = Number(usage.promptTokenCount ?? 0);
  const outputTokens =
    Number(usage.candidatesTokenCount ?? 0) + Number(usage.thoughtsTokenCount ?? 0);
  const costUsd = estimateCostUsd({
    promptTokens,
    outputTokens,
    inputUsdPer1M: options.inputUsdPer1M,
    outputUsdPer1M: options.outputUsdPer1M,
  });

  return {
    provider: DEFAULT_LLM_PROVIDER,
    model,
    requestId,
    responseText,
    promptTokens,
    outputTokens,
    latencyMs,
    costUsd,
  };
}
