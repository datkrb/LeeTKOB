import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from '../../src/db.js';
import { runWorkerOnce } from '../../src/worker.js';
import { startApp } from '../helpers.js';

async function fixture(t) {
  const db = open(':memory:', { seed: 'accounts' });
  const app = await startApp(db);
  t.after(async () => {
    await app.close();
    db.close();
  });
  const ta = app.as('ta_a');
  const student = app.as('stu1');
  const lab = await ta.post('/api/labs', {
    classId: 1,
    title: 'Sort',
    tests: [{ input: '', output: '' }],
    constraints: [
      { text: 'Do not call `std::sort`.', deduction: 3 },
      { text: 'Use merge sort.', deduction: 4 },
    ],
  });
  const path = `/api/labs/${lab.body.id}`;
  const code = 'int main() { int a[2]; std::sort(a,a+2); }';
  const sub = await student.post(path + '/submissions', { code });
  const detail = `/api/submissions/${sub.body.id}`;
  const work = (
    callModel = async () => {
      throw new Error('offline');
    },
  ) =>
    runWorkerOnce(db, {
      judgeCode: async () => ({ status: 'accepted' }),
      modelOff: false,
      callModel,
    });
  const publish = () => ta.post(path + '/publish');
  async function review() {
    const { body } = await ta.get(path + '/review');
    for (const item of body.items) {
      assert.equal(
        (await ta.post(`/api/verdicts/${item.id}/review`, { decision: 'confirm' })).status,
        200,
      );
    }
    return body.items[0].id;
  }
  return { app, ta, student, work, publish, review, detail, path, code };
}

test('§6 Publish waits for a running constraint check after the judge returns', async (t) => {
  const { ta, work, publish, review, path } = await fixture(t);
  /** @type {Awaited<ReturnType<typeof publish>>} */
  let response;
  await work(async () => {
    response = await publish();
    throw new Error('offline');
  });
  assert.equal(response.status, 409);
  assert.equal((await ta.get(path + '/review')).body.pending, 1);
  assert.equal((await publish()).status, 409);
  await review();
  assert.equal((await publish()).status, 200);
});

test('§6 ordinary review cannot replace a published decision', async (t) => {
  const { ta, work, review, publish, student, path, detail, code } = await fixture(t);
  await work();
  const id = await review();
  const first = await publish();
  assert.equal(first.status, 200);
  const before = await student.get(detail);
  for (const endpoint of [`/api/verdicts/${id}/review`, detail + '/review']) {
    assert.equal((await ta.post(endpoint, { decision: 'overturn' })).status, 409);
  }
  assert.equal((await student.post(path + '/submissions', { code })).status, 409);
  assert.deepEqual((await student.get(detail)).body, before.body);
  assert.deepEqual((await publish()).body, first.body);
});

test('§1–2 owner appeals one deduction, staff record each decision and recompute the mark', async (t) => {
  const { app, ta, work, review, publish, student, path, detail } = await fixture(t);
  const file = detail + '/appeals';
  const body = { constraint: 'C1', reason: 'Please check line one.' };
  await work();
  const early = await student.post(file, body);
  assert.equal(early.status, 409);
  assert.match(early.body.type, /not-published$/);
  assert.equal((await student.get(detail)).body.mark, undefined);
  await review();
  await publish();
  const read = async () => (await student.get(detail)).body;
  assert.equal((await read()).mark, 7);
  assert.equal((await app.as('stu2').post(file, body)).status, 404);
  assert.equal((await student.post(file, { ...body, constraint: 'C2' })).status, 409);
  assert.equal((await student.post(file, { ...body, reason: '  ' })).status, 400);
  const opened = await student.post(file, body);
  assert.equal(opened.status, 201);
  assert.equal((await student.post(file, body)).status, 409);
  const decision = `/api/appeals/${opened.body.id}/decision`;
  const reject = { action: 'reject', reason: 'Library call confirmed' };
  for (const who of ['ta_b', 'stu1']) {
    assert.equal((await app.as(who).post(decision, reject)).status, 404);
    assert.equal((await app.as(who).get(path + '/appeals')).status, 404);
  }
  assert.equal((await ta.post(decision, { action: 'accept' })).status, 400);
  assert.equal((await ta.post(decision, reject)).status, 200);
  assert.equal((await read()).verdicts[0].history[1].reason, reject.reason);
  assert.equal((await read()).mark, 7);
  assert.equal(
    (await ta.post(decision, { action: 'reopen', reason: 'New information' })).status,
    400,
  );
  assert.equal((await student.post(file, body)).status, 409);
  assert.equal((await ta.post(decision, { action: 'accept', reason: 'Try again' })).status, 409);
  const correction = { mark: 9, reason: 'Exception after review' };
  assert.equal((await app.as('ta_b').post(detail + '/adjustments', correction)).status, 404);
  assert.equal((await ta.post(detail + '/adjustments', correction)).status, 200);
  const corrected = await read();
  assert.equal(corrected.mark, 9);
  assert.equal(corrected.adjustments[0].previous, 7);
  assert.equal(corrected.verdicts.length, 1);
  assert.deepEqual(
    corrected.verdicts[0].history.map((e) => e.state),
    ['open', 'rejected'],
  );
});

test('§2 concurrent decisions remove an accepted deduction exactly once', async (t) => {
  const { ta, work, review, publish, student, path, detail } = await fixture(t);
  await work();
  await review();
  await publish();
  const read = async () => (await student.get(detail)).body;
  const opened = await student.post(detail + '/appeals', {
    constraint: 'C1',
    reason: 'Please consider the exception.',
  });
  const decision = `/api/appeals/${opened.body.id}/decision`;
  const accept = () => ta.post(decision, { action: 'accept', reason: 'Exception granted' });
  assert.deepEqual(
    (await Promise.all([accept(), accept()])).map((r) => r.status).sort(),
    [200, 409],
  );
  const result = await read();
  assert.equal(result.mark, 10);
  assert.equal(result.verdicts[0].appliedDeduction, 0);
  const history = result.verdicts[0].history;
  assert.deepEqual(
    history.map((e) => e.state),
    ['open', 'accepted'],
  );
  assert.equal(history[1].actor, 'ta_a');
  assert.ok(Date.parse(history[1].at));
  assert.deepEqual((await ta.get(path + '/appeals')).body.items[0].history, history);
});

test('§8 submission retries preserve one queued job and reject mismatched payloads', async (t) => {
  const { app, path, code } = await fixture(t);
  const post = (value) =>
    app.raw('POST', path + '/submissions', {
      headers: { authorization: 'Bearer tok-stu2', 'Idempotency-Key': 'test-1' },
      body: JSON.stringify({ code: value }),
    });
  const [one, two] = await Promise.all([post(code), post(code)]);
  assert.equal(one.status, 202);
  assert.deepEqual(one.body, two.body);
  assert.equal((await post('different')).status, 409);
  assert.equal((await app.as('stu2').get(path)).body.submissions.length, 1);
});

test('§1 appeals expire seven days after publication', async (t) => {
  const { app, work, review, publish, student, detail } = await fixture(t);
  await work();
  await review();
  await publish();
  app.db.exec("UPDATE labs SET published_at=strftime('%Y-%m-%dT%H:%M:%SZ','now','-7 days')");
  const result = await student.post(detail + '/appeals', {
    constraint: 'C1',
    reason: 'I used my own code.',
  });
  assert.equal(result.status, 409);
  assert.match(result.body.type, /appeal-expired$/);
});

test('§9 only the final submission counts and the server enforces the deadline', async (t) => {
  const { student, ta, app, path, work, publish, detail } = await fixture(t);
  await work();
  const last = await student.post(path + '/submissions', { code: 'int main(){}' });
  await runWorkerOnce(app.db, { judgeCode: async () => ({ status: 'failed' }) });
  assert.equal((await ta.get(path + '/review')).body.items.length, 0);
  app.db.prepare('UPDATE lab_schedule SET deadline=?').run(Date.now() + 60000);
  assert.match((await publish()).body.type, /lab-open$/);
  app.db.prepare('UPDATE lab_schedule SET deadline=?').run(Date.now() - 1000);
  assert.equal((await student.post(path + '/submissions', { code: 'x' })).status, 409);
  assert.equal((await publish()).status, 200);
  assert.equal((await student.get(detail)).body.mark, undefined);
  assert.equal((await student.get('/api/submissions/' + last.body.id)).body.mark, 0);
});

test('§9 manual violation needs evidence and logs the TA override', async (t) => {
  const { ta, path, work, publish, student, detail } = await fixture(t);
  await work();
  const { body } = await ta.get(path + '/review');
  for (const item of body.items) {
    const route = `/api/verdicts/${item.id}/review`;
    if (item.verdict === 'unsure') {
      const change = { outcome: 'violation', reason: 'Uses a library.' };
      assert.equal((await ta.post(route, change)).status, 400);
      assert.equal((await ta.post(route, { ...change, line: 1 })).status, 200);
    } else assert.equal((await ta.post(route, { outcome: 'pass' })).status, 200);
  }
  assert.equal((await publish()).status, 200);
  const result = (await student.get(detail)).body;
  assert.equal(result.mark, 6);
  assert.deepEqual(
    result.verdicts.map((v) => v.constraint),
    ['C2'],
  );
  assert.equal(result.verdicts[0].reason, 'Uses a library.');
  assert.equal(result.verdicts[0].evidence[0].line, 1);
  assert.equal((await ta.get(detail)).body.verdicts[1].audit[0].previous, 'unsure');
});
