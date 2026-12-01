import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripCppForModel } from '../../src/strip.js';
import { runModelWithLimits } from '../../src/llm-limits.js';

const CODE = [
  '// std::sort(a, a + n);',
  '#include <iostream>',
  'int a[100005]; // fixed buffer',
  'int main() {',
  '  return 0;',
  '}',
].join('\n');

/** @param {Array<{ line: number, text: string }>} evidence */
function fakeViolation(evidence) {
  return async () => ({
    provider: 'gemini',
    model: 'fake-model',
    requestId: 'req-evidence',
    responseText: JSON.stringify({
      verdicts: [{ constraint: 'C2', verdict: 'violation', evidence }],
    }),
    promptTokens: 60,
    outputTokens: 30,
    latencyMs: 5,
    costUsd: 0,
  });
}

test('Guardrail 2 (Evidence): invented line, wrong line number, and stripped-comment-only line become unsure', async () => {
  const { originalLines, strippedLines } = stripCppForModel(CODE);

  // 1. Invented line not in code
  const invented = await runModelWithLimits({
    prompt: 'fake',
    expectedConstraints: ['C2'],
    originalLines,
    strippedLines,
    timeoutMs: 500,
    callModel: fakeViolation([{ line: 3, text: 'std::vector<int> a;' }]),
  });
  assert.equal(invented.status, 'schema_error');
  assert.equal(invented.verdicts[0].verdict, 'unsure');
  assert.deepEqual(invented.verdicts[0].evidence, []);

  // 2. Right text at the wrong line number (line 3 text cited as line 4)
  const wrongLine = await runModelWithLimits({
    prompt: 'fake',
    expectedConstraints: ['C2'],
    originalLines,
    strippedLines,
    timeoutMs: 500,
    callModel: fakeViolation([{ line: 4, text: 'int a[100005];' }]),
  });
  assert.equal(wrongLine.status, 'schema_error');
  assert.equal(wrongLine.verdicts[0].verdict, 'unsure');

  // 3. Line that only exists in a stripped comment (line 1)
  const strippedComment = await runModelWithLimits({
    prompt: 'fake',
    expectedConstraints: ['C2'],
    originalLines,
    strippedLines,
    timeoutMs: 500,
    callModel: fakeViolation([{ line: 1, text: '// std::sort(a, a + n);' }]),
  });
  assert.equal(strippedComment.status, 'schema_error');
  assert.equal(strippedComment.verdicts[0].verdict, 'unsure');
});

test('Guardrail 2 (Evidence): valid stripped line maps back to exact original source text', async () => {
  const { originalLines, strippedLines } = stripCppForModel(CODE);

  const valid = await runModelWithLimits({
    prompt: 'fake',
    expectedConstraints: ['C2'],
    originalLines,
    strippedLines,
    timeoutMs: 500,
    callModel: fakeViolation([{ line: 3, text: 'int a[100005];' }]),
  });
  assert.equal(valid.status, 'ok');
  assert.equal(valid.verdicts[0].verdict, 'violation');
  assert.deepEqual(valid.verdicts[0].evidence, [
    { line: 3, text: 'int a[100005]; // fixed buffer' },
  ]);
});
