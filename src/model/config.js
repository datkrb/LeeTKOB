export const DEFAULT_LLM_PROVIDER = 'gemini';
export const DEFAULT_LLM_MODEL = 'gemini-2.5-flash';

/** @param {{provider?: string,model?: string}} [options] @param {Record<string,string>} [env] */
export function modelIdentity(options = {}, env = process.env) {
  const provider = (options.provider || env.LLM_PROVIDER || DEFAULT_LLM_PROVIDER)
    .trim()
    .toLowerCase();
  const model =
    options.model ||
    (provider === 'openai'
      ? env.OPENAI_MODEL || env.LLM_MODEL
      : env.LLM_MODEL || DEFAULT_LLM_MODEL);
  return { provider, model: model?.trim() || '' };
}

function chatEndpoint(base) {
  let url;
  try {
    url = new URL(base || 'https://api.openai.com/v1');
  } catch {
    throw new Error('Invalid OPENAI_BASE_URL');
  }
  const local = ['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
  ) {
    throw new Error('OPENAI_BASE_URL must be a trusted HTTPS base URL or local endpoint');
  }
  url.pathname = url.pathname.replace(/\/+$/, '') + '/chat/completions';
  return url.href;
}

function rate(value, name, required = false) {
  if (!value?.trim() && !required) return undefined;
  if (!value?.trim() || !Number.isFinite(Number(value)) || Number(value) < 0)
    throw new Error('Set a non-negative ' + name);
  return Number(value);
}

/** @param {{provider?: string,model?: string}} [options] @param {Record<string,string>} [env] */
export function modelConfig(options = {}, env = process.env) {
  const { provider, model } = modelIdentity(options, env);
  if (!['gemini', 'openai'].includes(provider)) throw new Error('Unknown LLM_PROVIDER');
  if (!model) throw new Error('Set the selected model name');
  const keyName = provider === 'openai' ? 'OPENAI_API_KEY' : 'LLM_API_KEY';
  const apiKey = env[keyName]?.trim();
  if (!apiKey) throw new Error(keyName + ' is missing');
  const cap = rate(env.LLM_MAX_USD_PER_LAB, 'LLM_MAX_USD_PER_LAB');
  const requireRates = provider === 'openai' && cap > 0;
  const pricing = {
    inputUsdPer1M: rate(env.LLM_INPUT_USD_PER_1M, 'LLM_INPUT_USD_PER_1M', requireRates),
    outputUsdPer1M: rate(env.LLM_OUTPUT_USD_PER_1M, 'LLM_OUTPUT_USD_PER_1M', requireRates),
  };
  if (provider === 'gemini')
    return {
      provider: /** @type {const} */ ('gemini'),
      model,
      apiKey,
      ...pricing,
      url: undefined,
      format: undefined,
    };
  const format = env.OPENAI_RESPONSE_FORMAT || 'json_object';
  if (!['json_object', 'text'].includes(format))
    throw new Error('Unsupported OPENAI_RESPONSE_FORMAT');
  return {
    provider: /** @type {const} */ ('openai'),
    model,
    apiKey,
    ...pricing,
    url: chatEndpoint(env.OPENAI_BASE_URL),
    format,
  };
}
