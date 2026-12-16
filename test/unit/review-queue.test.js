import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReviewQueue } from '../../src/review-queue.js';

test('reviews never overlap within one lab but another lab can make progress after an error', async () => {
  const enqueue = createReviewQueue(2);
  const started = [];
  /** @type {() => void} */
  let release;
  const paused = new Promise((resolve) => {
    release = () => resolve(undefined);
  });
  const first = enqueue(1, async () => {
    started.push(1);
    await paused;
    throw new Error('test failure');
  });
  const followup = enqueue(1, async () => {
    started.push(2);
    return 'done';
  });
  const other = enqueue(2, async () => {
    started.push(3);
  });
  await other;
  assert.deepEqual(started, [1, 3]);
  release();
  await assert.rejects(first, /test failure/);
  assert.equal(await followup, 'done');
  assert.deepEqual(started, [1, 3, 2]);
});
