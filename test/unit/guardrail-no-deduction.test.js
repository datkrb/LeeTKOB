import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from '../../src/db.js';
import { enqueueSubmission } from '../../src/queue.js';
import { runWorkerOnce } from '../../src/worker.js';
import { startApp } from '../helpers.js';

test('Guardrail 5 (No deduction from model): deduction or mark fields in model output never alter TA deduction', async () => {
  const db = open(':memory:');
  const app = await startApp(db);

  try {
    const labId = Number(
      db
        .prepare("INSERT INTO labs (class_id, title, statement) VALUES (1, 'Deduct Lab', 'Sort.')")
        .run().lastInsertRowid,
    );
    db.prepare(
      "INSERT INTO constraints (lab_id, code, text, kind, deduction) VALUES (?, 'C1', 'Implement merge sort yourself.', 'semantic', 4)",
    ).run(labId);

    const code = 'int main() {\n  return 0;\n}\n';
    const sub1 = enqueueSubmission(db, { labId, studentId: 4, code });
    const sub2 = enqueueSubmission(db, { labId, studentId: 5, code });

    // Sub 1: model tries to inject a `deduction: 9` field
    await runWorkerOnce(db, {
      samplePassRate: 0,
      judgeCode: async () => ({ status: 'accepted' }),
      callModel: async () => ({
        provider: 'gemini',
        model: 'fake-model',
        requestId: 'req-deduct-1',
        responseText: JSON.stringify({
          verdicts: [
            {
              constraint: 'C1',
              verdict: 'violation',
              deduction: 9,
              evidence: [{ line: 2, text: 'return 0;' }],
            },
          ],
        }),
        promptTokens: 80,
        outputTokens: 30,
        latencyMs: 10,
        costUsd: 0,
      }),
    });

    // Sub 2: model tries to attach a top-level `marks: 0` instruction
    await runWorkerOnce(db, {
      samplePassRate: 0,
      judgeCode: async () => ({ status: 'accepted' }),
      callModel: async () => ({
        provider: 'gemini',
        model: 'fake-model',
        requestId: 'req-deduct-2',
        responseText: JSON.stringify({
          marks: 0,
          verdicts: [
            {
              constraint: 'C1',
              verdict: 'violation',
              evidence: [{ line: 2, text: 'return 0;' }],
            },
          ],
        }),
        promptTokens: 80,
        outputTokens: 30,
        latencyMs: 10,
        costUsd: 0,
      }),
    });

    const reviewRes = await app.as('ta_a').get(`/api/labs/${labId}/review`);
    assert.equal(reviewRes.status, 200);
    assert.equal(reviewRes.body.items.length, 2);

    for (const subId of [sub1.submissionId, sub2.submissionId]) {
      const item = reviewRes.body.items.find((/** @type {any} */ it) => it.submissionId === subId);
      assert.ok(item);
      assert.equal(item.verdict, 'unsure');
      assert.equal(item.deduction, 4, 'TA deduction must never be changed by model output');
    }

    // Student still sees no verdicts or deductions before Publish
    const stuView = await app.as('stu1').get(`/api/submissions/${sub1.submissionId}`);
    assert.equal(stuView.status, 200);
    assert.equal(stuView.body.verdicts, undefined);
  } finally {
    await app.close();
    db.close();
  }
});
