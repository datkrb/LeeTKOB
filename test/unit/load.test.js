import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../../load/results.mjs';
import { sendSubmission } from '../../load/submit.mjs';

test('load report separates duplicate, failed and final results and includes the queue tail', () => {
  const rows = Array.from({ length: 80 }, (_, i) => ({
    id: i + 1,
    studentId: i + 1,
    status: 'accepted',
    job: 'done',
    received: 1000,
    judged: 1001 + i,
    finished: 1021 + i,
    calls: i < 40 ? 1 : 0,
    cost: i < 40 ? 0.01 : 0,
  }));
  const result = summarize(rows);
  assert.equal(result.final, 80);
  assert.equal(result.duplicates, 0);
  assert.equal(result.p50Ms, 40);
  assert.equal(result.p95Ms, 76);
  assert.equal(result.queueDrainMs, 100);
  assert.equal(result.reachedModel, 40);
  assert.equal(result.costUsd, 0.4);
  rows[1].studentId = 1;
  rows[2].status = 'error';
  const failed = summarize(rows);
  assert.equal(failed.duplicates, 1);
  assert.equal(failed.final, 78);
  assert.equal(failed.failures.error, 1);
});

test('retry after 429 and a lost response always uses the same idempotency key', async () => {
  const keys = [];
  const result = await sendSubmission(
    async (key) => {
      keys.push(key);
      if (keys.length === 1) return { status: 429 };
      if (keys.length === 2) throw new TypeError('lost');
      return { status: 202, id: 13 };
    },
    async () => {},
  );
  assert.equal(result.id, 13);
  assert.equal(new Set(keys).size, 1);
  assert.equal(keys.length, 3);
});
