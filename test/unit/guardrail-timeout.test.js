import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { stripCppForModel } from '../../src/strip.js';
import { runModelWithLimits } from '../../src/llm-limits.js';

const CODE = ['#include <iostream>', 'int main() { return 0; }'].join('\n');

test('Guardrail 3 (Timeout): a model call exceeding timeoutMs aborts promptly and becomes unsure', async () => {
  const { originalLines, strippedLines } = stripCppForModel(CODE);
  let aborted = false;
  const started = Date.now();

  const res = await runModelWithLimits({
    prompt: 'fake prompt',
    expectedConstraints: ['C2', 'C3'],
    originalLines,
    strippedLines,
    timeoutMs: 40,
    callModel: async ({ signal }) => {
      signal.addEventListener('abort', () => {
        aborted = true;
      });
      await delay(500, undefined, { ref: false });
      return {
        provider: 'gemini',
        model: 'fake-model',
        requestId: 'req-too-late',
        responseText: JSON.stringify({
          verdicts: [
            { constraint: 'C2', verdict: 'pass', evidence: [] },
            { constraint: 'C3', verdict: 'pass', evidence: [] },
          ],
        }),
        promptTokens: 50,
        outputTokens: 20,
        latencyMs: 500,
        costUsd: 0,
      };
    },
  });

  const elapsed = Date.now() - started;
  assert.equal(aborted, true);
  assert.equal(res.status, 'timeout');
  assert.equal(res.callLog.status, 'timeout');
  assert.ok(elapsed < 300, `expected timeout to cut off well before 500ms, took ${elapsed}ms`);
  assert.deepEqual(res.verdicts, [
    { constraint: 'C2', verdict: 'unsure', evidence: [], reason: 'timeout' },
    { constraint: 'C3', verdict: 'unsure', evidence: [], reason: 'timeout' },
  ]);
});
