import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from '../../src/db.js';
import { createApp } from '../../src/app.js';
import { enqueueSubmission } from '../../src/queue.js';
import { runWorkerOnce } from '../../src/worker.js';
import { createSeededRng, selectPassSample, ensureLabPassSample } from '../../src/sampling.js';

/**
 * Helper to start an app with an injectable fixed-seed RNG for deterministic sampling tests.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {number} seed
 */
async function startSeededApp(db, seed) {
  const server = createApp(db, { sampleRng: createSeededRng(seed) }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://localhost:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
  const req = async (method, path, user, body) => {
    const headers = user ? { authorization: `Bearer tok-${user.replace('_', '-')}` } : {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined };
  };
  return { req, close: () => new Promise((r) => server.close(r)) };
}

test('selectPassSample draws 10% rounded up uniformly at random (not the first items) with a fixed seed', () => {
  const ids = Array.from({ length: 25 }, (_, i) => i + 1);
  const sampleA = selectPassSample(ids, { rate: 0.1, rng: createSeededRng(42) });
  const sampleB = selectPassSample(ids, { rate: 0.1, rng: createSeededRng(42) });
  const sampleC = selectPassSample(ids, { rate: 0.1, rng: createSeededRng(99) });

  // ceil(25 * 0.1) === 3
  assert.equal(sampleA.length, 3);
  assert.deepEqual(sampleA, sampleB, 'same fixed seed produces reproducible sample');
  assert.notDeepEqual(sampleA, [1, 2, 3], 'must not simply pick the first N items');
  assert.notDeepEqual(sampleA, sampleC, 'different seeds draw different random samples');

  // Edge cases: 0 -> 0, 1 -> 1 (rounded up), 10 -> 1, 11 -> 2
  assert.deepEqual(selectPassSample([], { rate: 0.1, rng: createSeededRng(1) }), []);
  assert.equal(selectPassSample([10], { rate: 0.1, rng: createSeededRng(1) }).length, 1);
  assert.equal(
    selectPassSample([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { rate: 0.1, rng: createSeededRng(1) })
      .length,
    1,
  );
  assert.equal(
    selectPassSample([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], { rate: 0.1, rng: createSeededRng(1) })
      .length,
    2,
  );
});

test('server draws random 10% rounded-up pass sample and blocks direct Publish until TA reviews', async () => {
  const db = open(':memory:');
  const app = await startSeededApp(db, 2026);

  try {
    const labId = Number(
      db
        .prepare("INSERT INTO labs (class_id, title, statement) VALUES (1, 'Sample Lab', 'Sort.')")
        .run().lastInsertRowid,
    );
    db.prepare(
      "INSERT INTO constraints (lab_id, code, text, kind, deduction) VALUES (?, 'C1', 'Do not call `std::sort`.', 'hard', 3)",
    ).run(labId);

    // 15 compliant submissions -> 15 pass verdicts -> ceil(15 * 0.1) = 2 sampled passes
    const subIds = [];
    for (let i = 0; i < 15; i++) {
      const { submissionId } = enqueueSubmission(db, {
        labId,
        studentId: i % 2 === 0 ? 4 : 5,
        code: `int main() { return ${i}; }\n`,
      });
      subIds.push(submissionId);
      await runWorkerOnce(db, {
        judgeCode: async () => ({ status: 'accepted' }),
      });
    }

    // Direct Publish by TA MUST be refused (409) because 2 sampled passes are unreviewed
    const pubBefore = await app.req('POST', `/api/labs/${labId}/publish`, 'ta_a');
    assert.equal(pubBefore.status, 409);
    assert.equal(pubBefore.body.pending, 2);

    // Direct Publish by student -> 403; by TA of another class -> 404
    const pubStu = await app.req('POST', `/api/labs/${labId}/publish`, 'stu1');
    assert.equal(pubStu.status, 403);
    const pubOtherTa = await app.req('POST', `/api/labs/${labId}/publish`, 'ta_b');
    assert.equal(pubOtherTa.status, 404);

    // Review queue shows exactly those 2 sampled passes (and not simply the first two)
    const queue = await app.req('GET', `/api/labs/${labId}/review`, 'ta_a');
    assert.equal(queue.status, 200);
    assert.equal(queue.body.items.length, 2);
    const sampledSubIds = queue.body.items
      .map((/** @type {any} */ it) => it.submissionId)
      .sort((a, b) => a - b);
    assert.notDeepEqual(sampledSubIds, [subIds[0], subIds[1]]);

    // Calling ensureLabPassSample again is idempotent (does not add extra samples)
    assert.deepEqual(ensureLabPassSample(db, labId, { rng: createSeededRng(2026) }), []);

    // TA reviews both sampled passes -> Publish now succeeds (200)
    for (const it of queue.body.items) {
      const dec = await app.req('POST', `/api/verdicts/${it.id}/review`, 'ta_a', {
        decision: 'confirm',
      });
      assert.equal(dec.status, 200);
    }

    const pubAfter = await app.req('POST', `/api/labs/${labId}/publish`, 'ta_a');
    assert.equal(pubAfter.status, 200);
    assert.ok(pubAfter.body.publishedAt);
  } finally {
    await app.close();
    db.close();
  }
});
