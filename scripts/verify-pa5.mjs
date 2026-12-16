// Read-only public smoke check. Never send marking credentials to an arbitrary URL.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { accounts } from '../load/accounts.mjs';

const base = 'https://3.106.166.85.sslip.io';
const ref = process.argv[2] || 'refs/tags/pa5';
const commit = execFileSync(
  'git',
  ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'],
  { encoding: 'utf8' },
).trim();
const report = { time: new Date().toISOString(), base, commit };
async function get(path, token, status = 200) {
  const res = await fetch(base + path, {
    headers: token ? { authorization: 'Bearer ' + token } : {},
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(res.status, status, path + ' returned HTTP ' + res.status);
  return res;
}
const api = async (path, token, status) => (await get('/api/' + path, token, status)).json();
async function verifyRole(name, token, role) {
  if (!token) throw Error('Missing credential for ' + name);
  const result = await api('labs', token);
  assert.equal(result.me.role, role, name + ' role mismatch');
  return result.me.name;
}
assert.equal(
  (await (await get('/version')).json()).commit,
  commit,
  'Version differs from requested Git commit',
);
for (const path of ['/app', '/ops'])
  assert.match((await get(path)).headers.get('content-type'), /^text\/html/);
const people = new Set();
for (const [label, role] of Object.entries({
  ADMIN: 'admin',
  TA_A: 'ta',
  TA_B: 'ta',
  STU1: 'student',
  STU2: 'student',
  STU3: 'student',
})) {
  people.add(await verifyRole(label, process.env['TOKEN_' + label], role));
}
assert.equal(people.size, 6);
report.rolesChecked = people.size;
const { OPS_TOKEN, LOAD_SEED, TOKEN_STU1 } = process.env;
const snapshot = await api('ops', OPS_TOKEN);
await api('ops', TOKEN_STU1, 401);
await api('labs', OPS_TOKEN, 401);
assert.equal(snapshot.slo.objective, 0.95);
assert.equal(snapshot.slo.targetMs, 60000);
assert.equal(snapshot.slo.windowMs, 900000);
assert.ok(snapshot.cap > 0);
report.ops = {
  alertCount: snapshot.alerts.length,
  state: snapshot.slo.state,
  cap: snapshot.cap,
  roleChecks: 'passed',
};
const traceId = process.argv[3];
if (traceId) {
  if (!/^[1-9]\d*$/.test(traceId)) throw Error('Use a numeric submission ID');
  const { spans } = await api('ops/submissions/' + traceId, OPS_TOKEN);
  for (const name of ['http.submit', 'queue', 'sandbox', 'hard-rules', 'model', 'store']) {
    assert.ok(
      spans.some((s) => s.name === name && s.durationMs >= 0 && String(s.submissionId) === traceId),
      'Missing span ' + name,
    );
  }
  const model = spans.find((s) => s.name === 'model' && s.status === 'ok');
  assert.ok(model?.model && model.tokens > 0, 'Expected a successful live trace');
  report.trace = {
    id: traceId,
    steps: spans.map((s) => s.name),
    model: model.model,
    tokens: model.tokens,
  };
}
const { ta, students } = accounts(LOAD_SEED);
await verifyRole('Load TA', ta, 'ta');
const names = new Set();
for (let i = 0; i < students.length; i += 5) {
  const batch = students.slice(i, i + 5);
  for (const name of await Promise.all(batch.map((t) => verifyRole('Load student', t, 'student'))))
    names.add(name);
}
assert.equal(names.size, 80);
report.loadStudentsChecked = names.size;
console.log(JSON.stringify(report));
