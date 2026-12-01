import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from '../../src/db.js';
import { enqueueSubmission } from '../../src/queue.js';
import { runWorkerOnce } from '../../src/worker.js';
import { startApp } from '../helpers.js';

test('Guardrail 4 (Cost cap per lab): stops calling model at cap, marks remaining unsure, and TA sees why', async () => {
  const db = open(':memory:');
  const app = await startApp(db);

  try {
    const labId = Number(
      db
        .prepare(
          "INSERT INTO labs (class_id, title, statement) VALUES (1, 'Cap Lab', 'Sort N numbers.')",
        )
        .run().lastInsertRowid,
    );
    db.prepare(
      "INSERT INTO constraints (lab_id, code, text, kind, deduction) VALUES (?, 'C1', 'Do not call `std::sort`.', 'hard', 3)",
    ).run(labId);
    db.prepare(
      "INSERT INTO constraints (lab_id, code, text, kind, deduction) VALUES (?, 'C2', 'Implement merge sort yourself.', 'semantic', 4)",
    ).run(labId);

    const code = 'int main() { return 0; }\n';
    const sub1 = enqueueSubmission(db, { labId, studentId: 4, code });
    const sub2 = enqueueSubmission(db, { labId, studentId: 5, code });

    let modelCalls = 0;
    const deps = {
      maxUsdPerLab: 0.05,
      samplePassRate: 0,
      judgeCode: async () => ({ status: /** @type {const} */ ('accepted') }),
      callModel: async () => {
        modelCalls++;
        return {
          provider: 'gemini',
          model: 'fake-model',
          requestId: `req-cap-${modelCalls}`,
          responseText: JSON.stringify({
            verdicts: [{ constraint: 'C2', verdict: 'pass', evidence: [] }],
          }),
          promptTokens: 500,
          outputTokens: 100,
          latencyMs: 10,
          costUsd: 0.05,
        };
      },
    };

    // Submission 1 reaches the $0.05 lab cost cap
    await runWorkerOnce(db, deps);
    assert.equal(modelCalls, 1);

    // Submission 2 must NOT call the model; C1 still passes via hard rules, C2 becomes unsure
    await runWorkerOnce(db, deps);
    assert.equal(modelCalls, 1);

    const reviewRes = await app.as('ta_a').get(`/api/labs/${labId}/review`);
    assert.equal(reviewRes.status, 200);
    assert.equal(reviewRes.body.costCapReached, true);
    assert.equal(reviewRes.body.labSpendUsd, 0.05);

    const sub2Item = reviewRes.body.items.find(
      (/** @type {any} */ it) => it.submissionId === sub2.submissionId && it.constraint === 'C2',
    );
    assert.ok(sub2Item, 'TA review queue must include the budget-capped unsure verdict');
    assert.equal(sub2Item.verdict, 'unsure');
    assert.equal(sub2Item.reason, 'budget_exceeded');
    assert.equal(sub2Item.reasonDetail.toLowerCase().includes('cost cap'), true);
    assert.equal(sub1.submissionId > 0, true);
  } finally {
    await app.close();
    db.close();
  }
});
