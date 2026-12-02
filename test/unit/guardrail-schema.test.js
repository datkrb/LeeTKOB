import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripCppForModel } from '../../src/strip.js';
import { validateModelOutput, runModelWithLimits } from '../../src/llm-limits.js';

const CODE = ['#include <iostream>', 'int main() {', '  return 0;', '}'].join('\n');

test('Guardrail 1 (Schema): rejects invalid JSON, code-fenced JSON, and prose-wrapped JSON as unsure', async () => {
  const { originalLines, strippedLines } = stripCppForModel(CODE);
  const badOutputs = [
    'not valid json at all',
    '```json\n{"verdicts":[{"constraint":"C2","verdict":"pass","evidence":[]}]}\n```',
    'Here is my evaluation:\n{"verdicts":[{"constraint":"C2","verdict":"pass","evidence":[]}]}',
  ];

  for (const rawText of badOutputs) {
    const res = await runModelWithLimits({
      prompt: 'fake prompt',
      expectedConstraints: ['C2'],
      originalLines,
      strippedLines,
      timeoutMs: 500,
      callModel: async () => ({
        provider: 'gemini',
        model: 'fake-model',
        requestId: 'req-schema',
        responseText: rawText,
        promptTokens: 50,
        outputTokens: 20,
        latencyMs: 5,
        costUsd: 0,
      }),
    });

    assert.equal(res.status, 'schema_error');
    assert.deepEqual(res.verdicts, [
      { constraint: 'C2', verdict: 'unsure', evidence: [], reason: 'schema_error' },
    ]);
  }
});

test('Guardrail 1 (Schema): rejects unknown verdicts, missing constraints, and duplicate constraints as unsure', () => {
  const { originalLines, strippedLines } = stripCppForModel(CODE);

  // The unknown verdict carries a valid, matching evidence line on purpose: if the verdict-enum
  // check were removed, 'PASS' would fall through to the violation branch and, with real evidence,
  // be accepted as a `violation` (ok === true, reason 'model'). Asserting the `schema_error` reason
  // makes this test fail when that guardrail is deleted, not only when evidence is missing.
  const unknownVerdict = validateModelOutput({
    rawText: JSON.stringify({
      verdicts: [{ constraint: 'C2', verdict: 'PASS', evidence: [{ line: 3, text: 'return 0;' }] }],
    }),
    expectedConstraints: ['C2'],
    originalLines,
    strippedLines,
  });
  assert.equal(unknownVerdict.ok, false);
  assert.equal(unknownVerdict.status, 'schema_error');
  assert.equal(unknownVerdict.verdicts[0].verdict, 'unsure');
  assert.equal(unknownVerdict.verdicts[0].reason, 'schema_error');

  const missingConstraint = validateModelOutput({
    rawText: JSON.stringify({
      verdicts: [{ constraint: 'C2', verdict: 'pass', evidence: [] }],
    }),
    expectedConstraints: ['C2', 'C3'],
    originalLines,
    strippedLines,
  });
  assert.equal(missingConstraint.ok, false);
  assert.deepEqual(
    missingConstraint.verdicts.map((v) => v.verdict),
    ['unsure', 'unsure'],
  );

  const duplicateConstraint = validateModelOutput({
    rawText: JSON.stringify({
      verdicts: [
        { constraint: 'C2', verdict: 'pass', evidence: [] },
        { constraint: 'C2', verdict: 'pass', evidence: [] },
      ],
    }),
    expectedConstraints: ['C2'],
    originalLines,
    strippedLines,
  });
  assert.equal(duplicateConstraint.ok, false);
  assert.equal(duplicateConstraint.verdicts[0].verdict, 'unsure');
});
