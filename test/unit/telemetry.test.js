import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from '../../src/db.js';
import { createApp } from '../../src/app.js';
import { runWorkerOnce } from '../../src/worker.js';
import { evaluateSlo } from '../../src/ops/metrics.js';

test('one id joins HTTP, queue, worker and safe model metadata for a read-only observer', async (t) => {
  const db = open(':memory:', { seed: 'accounts' });
  const server = createApp(db, { opsToken: 'observer', commit: '1'.repeat(40) }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });
  const base = `http://localhost:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
  async function request(path, token = 'observer', body = undefined) {
    return fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: 'Bearer ' + token },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  assert.equal((await (await request('/version')).json()).commit, '1'.repeat(40));
  assert.equal((await request('/api/ops', 'tok-stu1')).status, 401);
  assert.equal((await request('/api/labs', 'observer', {})).status, 401);
  const lab = await request('/api/labs', 'tok-ta-a', {
    classId: 1,
    title: 'redacted',
    tests: [{ input: '', output: '' }],
    constraints: [{ text: 'Use recursion', deduction: 2 }],
  });
  assert.equal(lab.status, 201);
  const submit = async () =>
    request('/api/labs/1/submissions', 'tok-stu1', { code: 'int main(){} // sensitive-marker' });
  await submit();
  const now = Date.now();
  assert.equal(evaluateSlo(db, now + 61000).state, 'fired');
  await runWorkerOnce(db, {
    judgeCode: async () => ({ status: 'accepted' }),
    modelOff: false,
    callModel: async () => ({
      model: 'fixture',
      promptTokens: 7,
      outputTokens: 3,
      costUsd: 0.0002,
      responseText: JSON.stringify({
        verdicts: [{ constraint: 'C1', verdict: 'pass', evidence: [] }],
      }),
    }),
  });
  assert.equal(evaluateSlo(db, now + 62000).state, 'resolved');
  const trace = await (await request('/api/ops/submissions/1')).json();
  for (const name of ['http.submit', 'queue', 'sandbox', 'hard-rules', 'model', 'store']) {
    assert.ok(
      trace.spans.some((s) => s.name === name && s.durationMs >= 0),
      name,
    );
  }
  assert.equal(trace.spans.find((s) => s.name === 'model').tokens, 10);
  assert.doesNotMatch(
    JSON.stringify(trace),
    /sensitive-marker|stu1|tok-|int main|prompt|responseText/,
  );
  for (const mode of ['timeout', 'error', 'cap']) {
    await submit();
    await runWorkerOnce(db, {
      judgeCode: async () => ({ status: 'accepted' }),
      modelOff: false,
      timeoutMs: 5,
      maxUsdPerLab: mode === 'cap' ? 0 : null,
      callModel: async () => {
        if (mode === 'timeout') return new Promise(() => {});
        throw new Error('sensitive-marker');
      },
    });
  }
  const snapshot = await (await request('/api/ops')).json();
  assert.equal(snapshot.model.calls, 3);
  assert.equal(snapshot.model.timeouts, 1);
  assert.equal(snapshot.model.errors, 1);
  assert.equal(snapshot.labs[0].cost, 0.0002);
  assert.equal(snapshot.alerts.length, 2);
  assert.doesNotMatch(JSON.stringify(snapshot), /sensitive-marker|tok-|stu1/);
  assert.equal((await request('/api/labs/1/results', 'tok-stu1')).status, 404);
  assert.equal((await (await request('/api/labs/1/results', 'tok-ta-a')).json()).items.length, 4);
});
