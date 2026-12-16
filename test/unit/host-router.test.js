import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelConfig } from '../../src/model/config.js';

test('§1 a Docker worker may target its VM router but not a lookalike over HTTP', () => {
  const config = (base) =>
    modelConfig(
      {},
      {
        LLM_PROVIDER: 'openai',
        OPENAI_API_KEY: 'unit-fixture',
        OPENAI_MODEL: 'fixture/combo',
        OPENAI_BASE_URL: base,
      },
    );
  const { url, model } = config('http://host.docker.internal:20128/v1');
  assert.equal(url, 'http://host.docker.internal:20128/v1/chat/completions');
  assert.equal(model, 'fixture/combo');
  for (const host of [
    'host.docker.internal.invalid',
    'host.docker.internal@example.invalid',
    'example.invalid',
    '169.254.169.254',
  ]) {
    assert.throws(() => config('http://' + host + ':20128/v1'));
  }
});
