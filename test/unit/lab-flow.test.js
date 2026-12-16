// The PA#3 flow through the HTTP API: a TA creates a lab, a student submits, the worker
// judges, the verdicts land in the TA's review queue, and publishing waits for the TA.
// The sandbox and the model are fakes here; test/sandbox and llm tests cover the real ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from '../helpers.js';
import { runWorkerOnce } from '../../src/worker.js';

const LAB = {
  classId: 1,
  title: 'Merge sort',
  statement: 'Read n integers and print them in non-decreasing order.',
  tests: [
    { input: '3\n3 1 2\n', output: '1 2 3\n' },
    { input: '1\n5\n', output: '5\n' },
  ],
  constraints: [
    { text: 'Do not call a library sort function: `std::sort`, `qsort`.', deduction: 3 },
    { text: 'Sort with a merge sort you wrote yourself.', deduction: 4 },
  ],
};

const VIOLATION = [
  '#include <bits/stdc++.h>',
  'int main() {',
  '  int n; std::cin >> n; std::vector<int> a(n);',
  '  for (auto &x : a) std::cin >> x;',
  '  std::sort(a.begin(), a.end());',
  '  for (int x : a) std::cout << x << " ";',
  '}',
].join('\n');

const acceptAll = async () => ({
  status: /** @type {'accepted'} */ ('accepted'),
  compileOutput: '',
  judgeOutput: '2/2',
});
// A fake model: says the semantic constraint is violated on line 5.
const fakeModel = async () => ({
  provider: 'fake',
  model: 'fake',
  requestId: 'req-1',
  responseText: JSON.stringify({
    verdicts: [
      {
        constraint: 'C2',
        verdict: 'violation',
        evidence: [{ line: 5, text: 'std::sort(a.begin(), a.end());' }],
      },
    ],
  }),
  promptTokens: 10,
  outputTokens: 5,
  latencyMs: 1,
  costUsd: 0,
});
const deps = { judgeCode: acceptAll, callModel: fakeModel, modelOff: false, random: () => 0.99 };

/** @param {any} app @param {string} [who] @param {any} [body] */
async function createLab(app, who = 'ta_a', body = LAB) {
  return app.as(who).post('/api/labs', body);
}

test('a TA creates a lab in their class with tests and constraints', async () => {
  const app = await startApp();
  try {
    const res = await createLab(app);
    assert.equal(res.status, 201);
    assert.equal(res.body.classId, 1);
    assert.deepEqual(
      res.body.constraints.map((c) => [c.code, c.kind, c.deduction]),
      [
        ['C1', 'hard', 3],
        ['C2', 'semantic', 4],
      ],
    );
    assert.equal(res.body.testCount, 2);
  } finally {
    await app.close();
  }
});

test('a TA cannot create a lab in another class, a student cannot create one', async () => {
  const app = await startApp();
  try {
    assert.equal((await createLab(app, 'ta_a', { ...LAB, classId: 2 })).status, 403);
    assert.equal((await createLab(app, 'stu1')).status, 403);
    const anon = await app.raw('POST', '/api/labs', {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(LAB),
    });
    assert.equal(anon.status, 401);
  } finally {
    await app.close();
  }
});

test('lab creation rejects a malformed body', async () => {
  const app = await startApp();
  try {
    for (const bad of [
      { ...LAB, title: '' },
      { ...LAB, tests: [] },
      { ...LAB, constraints: [] },
      { ...LAB, constraints: [{ text: 'x', deduction: -1 }] },
      { ...LAB, constraints: [{ text: 'x', deduction: 11 }] },
      { ...LAB, tests: [{ input: 1, output: '1' }] },
    ]) {
      const res = await createLab(app, 'ta_a', bad);
      assert.equal(res.status, 400, JSON.stringify(bad).slice(0, 80));
      assert.equal(res.body.type, 'https://leetkob.example/problems/invalid-body');
    }
  } finally {
    await app.close();
  }
});

test('labs are visible to their class only', async () => {
  const app = await startApp();
  try {
    const { body: lab } = await createLab(app);
    assert.equal((await app.as('stu1').get(`/api/labs/${lab.id}`)).status, 200);
    assert.equal((await app.as('admin').get(`/api/labs/${lab.id}`)).status, 200);
    assert.equal((await app.as('ta_b').get(`/api/labs/${lab.id}`)).status, 404);
    assert.equal((await app.as('stu3').get(`/api/labs/${lab.id}`)).status, 404);
    assert.equal((await app.as('ta_b').get(`/api/labs/${lab.id}/review`)).status, 404);
    assert.equal((await app.as('stu1').get(`/api/labs/${lab.id}/review`)).status, 404);

    const mine = await app.as('stu1').get('/api/labs');
    assert.ok(mine.body.items.some((l) => l.id === lab.id));
    const other = await app.as('stu3').get('/api/labs');
    assert.ok(!other.body.items.some((l) => l.id === lab.id));
    // A student never receives the TA's tests.
    const seen = await app.as('stu1').get(`/api/labs/${lab.id}`);
    assert.equal(seen.body.tests, undefined);
  } finally {
    await app.close();
  }
});

test('a student submission goes onto the queue, not straight to the judge', async () => {
  const app = await startApp();
  try {
    const { body: lab } = await createLab(app);
    const res = await app.as('stu1').post(`/api/labs/${lab.id}/submissions`, { code: VIOLATION });
    assert.equal(res.status, 202);
    assert.equal(res.body.status, 'queued');
    assert.match(res.body.notice, /review/i);
    const job = /** @type {{ status: string } | undefined} */ (
      app.db.prepare('SELECT status FROM judge_jobs WHERE submission_id = ?').get(res.body.id)
    );
    assert.equal(job?.status, 'queued');

    // Another class's student cannot submit; an empty or huge submission is refused.
    assert.equal(
      (await app.as('stu3').post(`/api/labs/${lab.id}/submissions`, { code: VIOLATION })).status,
      404,
    );
    assert.equal(
      (await app.as('stu1').post(`/api/labs/${lab.id}/submissions`, { code: '' })).status,
      400,
    );
    assert.equal(
      (
        await app
          .as('stu1')
          .post(`/api/labs/${lab.id}/submissions`, { code: 'x'.repeat(64 * 1024 + 1) })
      ).status,
      400,
    );
  } finally {
    await app.close();
  }
});

test('a student sees only their own submissions', async () => {
  const app = await startApp();
  try {
    const { body: lab } = await createLab(app);
    const { body: sub } = await app
      .as('stu1')
      .post(`/api/labs/${lab.id}/submissions`, { code: VIOLATION });
    assert.equal((await app.as('stu1').get(`/api/submissions/${sub.id}`)).status, 200);
    assert.equal((await app.as('ta_a').get(`/api/submissions/${sub.id}`)).status, 200);
    assert.equal((await app.as('stu2').get(`/api/submissions/${sub.id}`)).status, 404);
    assert.equal((await app.as('ta_b').get(`/api/submissions/${sub.id}`)).status, 404);
  } finally {
    await app.close();
  }
});

test('after judging, the verdicts with evidence and deductions are in the TA review queue only', async () => {
  const app = await startApp();
  try {
    const { body: lab } = await createLab(app);
    const { body: sub } = await app
      .as('stu1')
      .post(`/api/labs/${lab.id}/submissions`, { code: VIOLATION });
    await runWorkerOnce(app.db, deps);

    const mine = await app.as('stu1').get(`/api/submissions/${sub.id}`);
    assert.equal(mine.body.status, 'accepted');
    // Before publishing, the student sees the judge result, not the constraint verdicts.
    assert.equal(mine.body.verdicts, undefined);

    const queue = await app.as('ta_a').get(`/api/labs/${lab.id}/review`);
    assert.equal(queue.status, 200);
    const items = queue.body.items.filter((i) => i.submissionId === sub.id);
    assert.deepEqual(
      items.map((i) => [i.constraint, i.verdict, i.deduction, i.decision]),
      [
        ['C1', 'violation', 3, null],
        ['C2', 'violation', 4, null],
      ],
    );
    assert.equal(items[0].evidence[0].line, 5);
    assert.equal(items[0].student, 'stu1');
    assert.equal(items[0].code.split('\n')[4], '  std::sort(a.begin(), a.end());');
  } finally {
    await app.close();
  }
});

test('publishing refuses while any queued verdict is unreviewed, then succeeds', async () => {
  const app = await startApp();
  try {
    const { body: lab } = await createLab(app);
    await app.as('stu1').post(`/api/labs/${lab.id}/submissions`, { code: VIOLATION });
    // Still queued: nothing can be published yet.
    assert.equal((await app.as('ta_a').post(`/api/labs/${lab.id}/publish`)).status, 409);
    await runWorkerOnce(app.db, deps);

    const refused = await app.as('ta_a').post(`/api/labs/${lab.id}/publish`);
    assert.equal(refused.status, 409);
    assert.equal(app.publishedAt(lab.id), null);

    const { body } = await app.as('ta_a').get(`/api/labs/${lab.id}/review`);
    // Another class's TA and the student cannot decide a verdict.
    assert.equal(
      (
        await app
          .as('ta_b')
          .post(`/api/verdicts/${body.items[0].id}/review`, { decision: 'confirm' })
      ).status,
      404,
    );
    assert.equal(
      (
        await app
          .as('stu1')
          .post(`/api/verdicts/${body.items[0].id}/review`, { decision: 'confirm' })
      ).status,
      404,
    );
    assert.equal(
      (await app.as('ta_a').post(`/api/verdicts/${body.items[0].id}/review`, { decision: 'maybe' }))
        .status,
      400,
    );
    for (const item of body.items) {
      const r = await app
        .as('ta_a')
        .post(`/api/verdicts/${item.id}/review`, { decision: 'confirm' });
      assert.equal(r.status, 200);
    }
    const ok = await app.as('ta_a').post(`/api/labs/${lab.id}/publish`);
    assert.equal(ok.status, 200);
    assert.ok(ok.body.publishedAt);
  } finally {
    await app.close();
  }
});

test('students see individual judge outcomes before publication without test content', async () => {
  const app = await startApp();
  try {
    const { body: lab } = await createLab(app);
    const { body: sub } = await app
      .as('stu1')
      .post(`/api/labs/${lab.id}/submissions`, { code: 'int main(){}' });
    await runWorkerOnce(app.db, {
      judgeCode: async () => ({
        status: 'failed',
        cases: [
          { name: '01', verdict: 'AC', input: 'secret-input' },
          { name: '02', verdict: 'WA', output: 'secret-output' },
        ],
      }),
    });
    const response = await app.as('stu1').get(`/api/submissions/${sub.id}`);
    assert.deepEqual(response.body.cases, [
      { name: '01', verdict: 'AC' },
      { name: '02', verdict: 'WA' },
    ]);
    assert.doesNotMatch(response.text, /secret-/);
    assert.equal(response.body.verdicts, undefined);
  } finally {
    await app.close();
  }
});
