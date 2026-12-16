import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelConfig } from '../../src/model/config.js';
import { checkSubmissionConstraints } from '../../src/checker.js';
import { callSemanticModel } from '../../src/llm.js';

const env = {
  LLM_PROVIDER: 'openai',
  OPENAI_BASE_URL: 'https://example.invalid/gateway/v1/',
  OPENAI_MODEL: 'fixture-model',
  OPENAI_API_KEY: 'fixture-openai',
  LLM_API_KEY: 'fixture-gemini',
  LLM_MAX_USD_PER_LAB: '0.05',
  LLM_INPUT_USD_PER_1M: '0.5',
  LLM_OUTPUT_USD_PER_1M: '2',
};
const content = JSON.stringify({ verdicts: [{ constraint: 'C1', verdict: 'pass', evidence: [] }] });
/** @param {{content: string, refusal?: string}} [message] */
function reply(message = { content }, finish = 'stop') {
  return globalThis.Response.json(
    {
      id: 'completion-fixture',
      choices: [{ message, finish_reason: finish }],
      usage: {
        prompt_tokens: 1000,
        completion_tokens: 150,
        completion_tokens_details: { reasoning_tokens: 50 },
      },
    },
    { headers: { 'x-request-id': 'request-fixture' } },
  );
}

test('§1 choose one provider and validate the endpoint, credentials and pricing before use', () => {
  assert.equal(modelConfig({}, { LLM_API_KEY: 'fixture' }).provider, 'gemini');
  assert.equal(modelConfig({}, env).apiKey, env.OPENAI_API_KEY);
  assert.equal(
    modelConfig({}, { ...env, OPENAI_BASE_URL: '' }).url,
    'https://api.openai.com/v1/chat/completions',
  );
  for (const bad of [
    { LLM_PROVIDER: 'unknown' },
    { OPENAI_API_KEY: '' },
    { OPENAI_MODEL: '', LLM_MODEL: '' },
    { LLM_INPUT_USD_PER_1M: '-1' },
    { LLM_OUTPUT_USD_PER_1M: '' },
    { LLM_MAX_USD_PER_LAB: 'oops' },
    { OPENAI_BASE_URL: 'https://example.invalid/?token=unsafe' },
    { OPENAI_BASE_URL: 'http://example.invalid' },
    { OPENAI_BASE_URL: 'https://name@example.invalid' },
    { OPENAI_RESPONSE_FORMAT: 'auto' },
  ])
    assert.throws(() => modelConfig({}, { ...env, ...bad }));
});

test('§2 gateway receives one stripped prompt and returns validated, metered evidence', async (t) => {
  const saved = process.env;
  process.env = { ...saved, ...env };
  t.after(() => {
    process.env = saved;
  });
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://example.invalid/gateway/v1/chat/completions');
    assert.equal(init.method, 'POST');
    assert.equal(init.headers.authorization, 'Bearer fixture-openai');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal);
    const body = JSON.parse(init.body);
    assert.deepEqual(
      body.messages.map((m) => m.role),
      ['system', 'user'],
    );
    assert.deepEqual(body.response_format, { type: 'json_object' });
    assert.equal(body.model, env.OPENAI_MODEL);
    assert.equal(body.stream, false);
    assert.doesNotMatch(init.body, /private-marker|fixture-gemini|fixture-openai|23120000/);
    return reply();
  });
  const result = await checkSubmissionConstraints({
    statement: 'Read n.',
    constraints: [{ id: 'C1', text: 'Use recursion.' }],
    code: 'int main() {} // private-marker 23120000',
    modelOff: false,
  });
  assert.equal(fetchMock.mock.callCount(), 1);
  assert.equal(result.verdicts[0].verdict, 'pass');
  assert.equal(result.callLog.provider, 'openai');
  assert.equal(result.callLog.model, 'fixture-model');
  assert.equal(result.callLog.requestId, 'request-fixture');
  assert.equal(result.callLog.promptTokens, 1000);
  assert.equal(result.callLog.outputTokens, 150);
  assert.equal(result.callLog.costUsd, 0.0008);
});

test('§2 compatible text gateways, truncation and refusals keep validation and usage', async () => {
  for (const [finish, refusal] of [
    ['length', null],
    ['stop', 'declined'],
    ['stop', null],
  ]) {
    const result = await callSemanticModel(
      {
        prompt: 'JSON',
        fetchImpl: async (url, init) => {
          assert.equal(url, 'http://127.0.0.1:3000/v1/chat/completions');
          assert.equal(JSON.parse(String(init.body)).response_format, undefined);
          return reply({ content, refusal }, finish);
        },
      },
      { ...env, OPENAI_BASE_URL: 'http://127.0.0.1:3000/v1', OPENAI_RESPONSE_FORMAT: 'text' },
    );
    assert.equal(result.responseText, finish === 'stop' && !refusal ? content : '');
    assert.equal(result.costUsd, 0.0008);
  }
});

test('§2 provider errors never leak the body, skip billing data or cause a fallback request', async (t) => {
  const saved = process.env;
  process.env = { ...saved, ...env };
  t.after(() => {
    process.env = saved;
  });
  const responses = [
    new globalThis.Response('private-marker', {
      status: 429,
      headers: { 'x-request-id': 'quota-fixture' },
    }),
    globalThis.Response.json({ choices: [{ message: { content } }] }),
    reply({ content: 'bad JSON' }),
  ];
  const mock = t.mock.method(globalThis, 'fetch', async () => responses.shift());
  for (let i = 0; i < 3; i++) {
    const r = await checkSubmissionConstraints({
      code: 'int main(){}',
      constraints: [{ id: 'C1', text: 'Use a loop.' }],
      statement: '',
      modelOff: false,
    });
    assert.equal(r.verdicts[0].verdict, 'unsure');
    if (i === 0) assert.equal(r.callLog.requestId, 'quota-fixture');
    assert.doesNotMatch(JSON.stringify(r), /private-marker|fixture-openai|fixture-gemini/);
    assert.equal(r.callLog.provider, 'openai');
    assert.equal(r.callLog.model, 'fixture-model');
  }
  assert.equal(mock.mock.callCount(), 3);
});
