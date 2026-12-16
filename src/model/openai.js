import { SYSTEM_INSTRUCTION } from './prompt.js';
import { estimateCostUsd } from './pricing.js';

function responseError(status, requestId, latencyMs) {
  return Object.assign(new Error('OpenAI-compatible request failed'), {
    status,
    requestId,
    latencyMs,
  });
}

// Keep the gateway wire format separate from our shared verdict and evidence validation.
export async function callOpenAI(
  { url, model, apiKey, format, inputUsdPer1M, outputUsdPer1M },
  { prompt, signal = undefined, fetchImpl = fetch },
) {
  const start = Date.now();
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + apiKey },
    redirect: 'error',
    signal,
    body: JSON.stringify({
      model,
      stream: false,
      messages: [
        { role: 'system', content: SYSTEM_INSTRUCTION },
        { role: 'user', content: prompt },
      ],
      ...(format === 'json_object' ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  const data = await response.json().catch(() => null);
  const latencyMs = Date.now() - start;
  const requestId =
    response.headers.get('x-request-id') || (typeof data?.id === 'string' ? data.id : null);
  const promptTokens = data?.usage?.prompt_tokens;
  const outputTokens = data?.usage?.completion_tokens;
  if (
    !response.ok ||
    ![promptTokens, outputTokens].every((n) => Number.isSafeInteger(n) && n >= 0)
  ) {
    throw responseError(response.status, requestId, latencyMs);
  }
  const choice = data?.choices?.[0];
  const message = choice?.message;
  const complete =
    choice?.finish_reason === 'stop' && !message?.refusal && typeof message?.content === 'string';
  return {
    provider: 'openai',
    model,
    requestId,
    latencyMs,
    responseText: complete ? message.content : '',
    promptTokens,
    outputTokens,
    costUsd: estimateCostUsd({ promptTokens, outputTokens, inputUsdPer1M, outputUsdPer1M }),
  };
}
