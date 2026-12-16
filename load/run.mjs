import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { accounts, classId } from './accounts.mjs';
import { sendSubmission } from './submit.mjs';
import { summarize } from './results.mjs';

const base = new URL(process.env.BASE_URL).origin;
const { ta, students } = accounts(process.env.LOAD_SEED);
const code = readFileSync(new URL('./fixtures/sum.cpp', import.meta.url), 'utf8');
const statuses = {};
const stop = Date.now() + 880000;

async function request(path, token, body, key) {
  const headers = {};
  if (token) headers.authorization = 'Bearer ' + token;
  if (key) headers['Idempotency-Key'] = key;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(base + path, {
    headers,
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  statuses[response.status] = (statuses[response.status] ?? 0) + 1;
  const data = await response.json();
  if (!response.ok && !key) throw new Error(`${path} returned ${response.status}`);
  return { ...data, status: response.status };
}

async function run() {
  const { commit } = await request('/version');
  const startTime = new Date().toISOString();
  const lab = await request('/api/labs', ta, {
    title: 'Deadline load ' + startTime,
    classId,
    statement: 'Read N and N signed integers. Print their sum.',
    tests: [{ input: '5\n4 -13 2 9 7\n', output: '9\n' }],
    constraints: [
      { text: 'Do not call `std::accumulate`.', deduction: 2 },
      { text: 'Sum the values using a loop and constant auxiliary storage.', deduction: 3 },
    ],
  });
  const path = `/api/labs/${lab.id}`;
  console.log(JSON.stringify({ base, commit, lab: lab.id, startTime, students: students.length }));
  const first = Date.now();
  const submissions = students.map((token) =>
    sendSubmission((key) => request(path + '/submissions', token, { code }, key)),
  );
  const dispatchMs = Date.now() - first;
  const responses = await Promise.all(submissions);
  const accepted = responses.filter((r) => r.status === 202);
  const refused = {};
  for (const r of responses) if (r.status !== 202) refused[r.status] = (refused[r.status] ?? 0) + 1;
  let rows = [];
  do {
    const { items } = await request(path + '/results', ta);
    rows = items;
    if (rows.length >= accepted.length && rows.every((r) => r.finished != null)) break;
    await sleep(1000);
  } while (Date.now() < stop);
  const summary = summarize(rows);
  const failed = students.length - summary.final;
  const report = {
    accepted: accepted.length,
    refused,
    failed,
    dispatchMs,
    ...summary,
    statuses,
    elapsedMs: Date.now() - first,
  };
  console.log(JSON.stringify(report, null, 2));
  const serverError = Object.keys(statuses).some((status) => Number(status) >= 500);
  if (
    serverError ||
    failed ||
    summary.duplicates ||
    summary.arrivalSpreadMs > 10000 ||
    dispatchMs > 10000 ||
    summary.queueDrainMs == null ||
    accepted.length !== 80 ||
    new Set(accepted.map((r) => r.id)).size !== 80
  )
    process.exitCode = 1;
}

run().catch((err) => {
  console.error(JSON.stringify({ error: err.message, statuses }));
  process.exitCode = 1;
});
