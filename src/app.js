import { trace, countRequest } from './ops/telemetry.js';
import { snapshot, labResults } from './ops/metrics.js';
import { withTransaction } from './transaction.js';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { send, problem, readJson } from './http.js';
import { isHardRule } from './hard-rules.js';
import { submitOnce } from './queue.js';
import { createReviews } from './reviews.js';
import { createAppeals } from './appeals.js';

const assets = new Map();
for (const file of [
  'index.html',
  'app.html',
  'app.css',
  'ui.js',
  'app.js',
  'new-lab.js',
  'reviews.js',
  'lab.js',
  'ops.html',
  'ops.js',
  'ops.css',
]) {
  const path = file === 'index.html' ? '/' : '/' + file.replace('.html', '');
  const type = file.endsWith('.js')
    ? 'text/javascript'
    : file.endsWith('.css')
      ? 'text/css'
      : 'text/html';
  assets.set(path, { type, body: readFileSync(new URL('../public/' + file, import.meta.url)) });
}

const MAX_CODE = 65536;
const NOTICE =
  'Once your code is Accepted, it is checked against the lab constraints: hard rules first, ' +
  'then an AI model (your name and comments are removed first). A TA reviews every ' +
  'flagged verdict before any mark is published.';

const isStr = (/** @type {unknown} */ s, /** @type {number} */ min, /** @type {number} */ max) =>
  typeof s === 'string' && s.length >= min && s.length <= max;

/**
 * Validates a lab body (docs/contract/labs.md §1). Returns the lab or an error sentence.
 * @param {any} b
 * @returns {{ classId: number, title: string, statement: string,
 *   tests: Array<{ input: string, output: string }>,
 *   constraints: Array<{ text: string, deduction: number }> } | string}
 */
function validateLab(b) {
  if (!b || typeof b !== 'object') return 'body must be a JSON object';
  if (!Number.isInteger(b.classId) || b.classId < 1) return 'classId must be a positive integer';
  if (!isStr(b.title, 1, 200)) return 'title must be 1 to 200 characters';
  if (!isStr(b.statement ?? '', 0, 100000)) return 'statement must be at most 100000 characters';
  if (!Array.isArray(b.tests) || b.tests.length < 1 || b.tests.length > 50) {
    return 'tests must hold 1 to 50 cases';
  }
  for (const t of b.tests) {
    if (!t || !isStr(t.input, 0, 1 << 20) || !isStr(t.output, 0, 1 << 20)) {
      return 'each test needs string input and output';
    }
  }
  if (!Array.isArray(b.constraints) || b.constraints.length < 1 || b.constraints.length > 20) {
    return 'constraints must hold 1 to 20 items';
  }
  for (const c of b.constraints) {
    if (!c || !isStr(c.text, 1, 2000)) return 'each constraint needs a text of 1 to 2000 chars';
    if (typeof c.deduction !== 'number' || !(c.deduction >= 0 && c.deduction <= 10)) {
      return 'each deduction must be a number from 0 to 10';
    }
  }
  return {
    classId: b.classId,
    title: b.title,
    statement: b.statement ?? '',
    tests: b.tests.map((/** @type {any} */ t) => ({ input: t.input, output: t.output })),
    constraints: b.constraints.map((/** @type {any} */ c) => ({
      text: c.text,
      deduction: c.deduction,
    })),
  };
}

/**
 * @param {any} db
 * @param {{ sampleRng?: () => number, samplePassRate?: number,opsToken?:string,commit?:string,publicHome?:boolean }} [options]
 */
export function createApp(db, options = {}) {
  const opsToken = options.opsToken ?? process.env.OPS_TOKEN;
  const sampleRng = options.sampleRng ?? Math.random;
  const samplePassRate = options.samplePassRate ?? 0.1;
  const q = {
    userByToken: db.prepare('SELECT id, name, role FROM users WHERE token = ?'),
    lab: db.prepare('SELECT id, class_id, published_at FROM labs WHERE id = ?'),
    staff: db.prepare('SELECT 1 FROM class_staff WHERE class_id = ? AND user_id = ?'),
    enrolled: db.prepare('SELECT 1 FROM enrollments WHERE class_id = ? AND user_id = ?'),
    labFull: db.prepare(
      'SELECT id, class_id, title, statement, published_at, created_at FROM labs WHERE id = ?',
    ),
    labsFor: db.prepare(`SELECT id, class_id, title, published_at FROM labs
                         WHERE ? = 'admin' OR class_id IN (
                           SELECT class_id FROM class_staff WHERE user_id = ?
                           UNION SELECT class_id FROM enrollments WHERE user_id = ?)
                         ORDER BY id DESC`),
    constraintsOf: db.prepare(
      'SELECT code, text, kind, deduction FROM constraints WHERE lab_id = ? ORDER BY id',
    ),
    testsOf: db.prepare(
      'SELECT name, input, expected_output AS output FROM lab_tests WHERE lab_id = ? ORDER BY id',
    ),
    insertLab: db.prepare('INSERT INTO labs (class_id, title, statement) VALUES (?, ?, ?)'),
    insertTest: db.prepare(
      'INSERT INTO lab_tests (lab_id, name, input, expected_output) VALUES (?, ?, ?, ?)',
    ),
    insertConstraint: db.prepare(
      'INSERT INTO constraints (lab_id, code, text, kind, deduction) VALUES (?, ?, ?, ?, ?)',
    ),
    subFull: db.prepare(`SELECT s.id, s.lab_id, s.student_id, l.class_id, l.published_at,
                           d.status, d.code, EXISTS (SELECT 1 FROM counted_submissions cs WHERE cs.id=s.id) AS counted, d.judge_output, d.compile_output, d.created_at, d.judged_at
                         FROM submissions s JOIN labs l ON l.id = s.lab_id
                         JOIN submission_details d ON d.submission_id = s.id WHERE s.id = ?`),
    mySubs: db.prepare(`SELECT s.id, d.status, d.judge_output, d.created_at
                        FROM submissions s JOIN submission_details d ON d.submission_id = s.id
                        WHERE s.lab_id = ? AND s.student_id = ? ORDER BY s.id DESC`),
    labSubs: db.prepare(`SELECT s.id, u.name AS student, d.status, d.judge_output, d.created_at
                         FROM submissions s JOIN users u ON u.id = s.student_id
                         JOIN submission_details d ON d.submission_id = s.id
                         WHERE s.lab_id = ? ORDER BY s.id DESC`),
    deadline: db.prepare('SELECT deadline FROM lab_schedule WHERE lab_id=?'),
  };

  const whoIs = (req) => {
    const m = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '');
    return m ? q.userByToken.get(m[1]) : undefined;
  };
  const isStaff = (me, classId) => me.role === 'admin' || !!q.staff.get(classId, me.id);
  const reviews = createReviews(db, isStaff, { rate: samplePassRate, rng: sampleRng });
  const appeals = createAppeals(db, isStaff);
  // Ids are positive integers; anything else names no resource (contract §1).
  const idFrom = (s) => (/^[1-9]\d{0,15}$/.test(s) ? Number(s) : null);

  async function handle(req, res) {
    const started = Date.now();
    const url = new URL(req.url, 'http://x');
    const p = url.pathname.split('/').filter(Boolean);

    if (options.publicHome && req.method === 'GET' && url.pathname === '/') {
      res.writeHead(302, { location: '/app', 'cache-control': 'no-store' });
      return res.end();
    }
    const asset = assets.get(url.pathname);
    res.setHeader('cache-control', 'no-store');
    if (req.method === 'GET' && url.pathname === '/favicon.ico') {
      res.writeHead(204);
      return res.end();
    }
    if (req.method === 'GET' && asset) {
      res.writeHead(200, { 'content-type': asset.type + '; charset=utf-8' });
      return res.end(asset.body);
    }
    if (req.method === 'GET' && url.pathname === '/version') {
      return send(res, 200, { commit: options.commit ?? process.env.BUILD_SHA ?? 'development' });
    }
    if (p[0] === 'api' && p[1] === 'ops') {
      if (!opsToken || req.headers.authorization !== 'Bearer ' + opsToken)
        return problem(res, 401, 'unauthenticated', 'Observer token required');
      if (req.method === 'GET' && p.length === 2) return send(res, 200, snapshot(db));
      if (req.method === 'GET' && p.length === 4 && p[2] === 'submissions' && idFrom(p[3])) {
        const result = trace(db, idFrom(p[3]));
        if (result.spans.length) return send(res, 200, result);
      }
      return problem(res, 404, 'not-found', 'No such trace');
    }
    if (p[0] !== 'api') return problem(res, 404, 'not-found', 'No such route');
    const me = whoIs(req);
    if (!me) return problem(res, 401, 'unauthenticated', 'Sign in first');

    if (req.method === 'GET' && p[1] === 'labs' && p[3] === 'queue' && p.length === 4) {
      const lab = q.lab.get(Number(p[2]));
      if (!lab || !isStaff(me, lab.class_id)) return problem(res, 404, 'not-found', 'No such lab');
      return send(res, 200, {
        lab: lab.id,
        publishedAt: lab.published_at,
        items: reviews.legacyQueue(lab.id),
      });
    }

    if (req.method === 'POST' && p.length === 4) {
      const id = idFrom(p[2]);
      if (p[3] === 'review' && ['submissions', 'verdicts'].includes(p[1]))
        return reviews.decide(req, res, me, id, p[1]);
      if (p[1] === 'submissions' && p[3] === 'appeals') return appeals.file(req, res, me, id);
      if (p[1] === 'submissions' && p[3] === 'adjustments') return appeals.adjust(req, res, me, id);
      if (p[1] === 'appeals' && p[3] === 'decision') return appeals.decide(req, res, me, id);
    }

    if (req.method === 'POST' && p[1] === 'labs' && p[3] === 'publish' && p.length === 4) {
      const id = idFrom(p[2]);
      const lab = id === null ? undefined : q.lab.get(id);
      if (!lab) return problem(res, 404, 'not-found', 'No such lab');
      // Who may call it comes first: a refused call must change nothing.
      if (!isStaff(me, lab.class_id)) {
        if (q.enrolled.get(lab.class_id, me.id)) {
          return problem(res, 403, 'forbidden', 'Only staff of this class may publish');
        }
        return problem(res, 404, 'not-found', 'No such lab');
      }
      return reviews.publish(res, lab.id);
    }

    // ---- PA#3: labs, submissions, review queue (docs/contract/labs.md) ----

    if (req.method === 'POST' && p[1] === 'labs' && p.length === 2) {
      const body = await readJson(req);
      const lab = validateLab(body);
      if (typeof lab === 'string') return problem(res, 400, 'invalid-body', lab);
      if (!isStaff(me, lab.classId)) {
        return problem(res, 403, 'forbidden', 'Only staff of this class may create a lab');
      }
      const deadline = body.deadline == null ? null : Date.parse(body.deadline);
      if (
        deadline !== null &&
        (typeof body.deadline !== 'string' || !Number.isFinite(deadline) || deadline <= Date.now())
      )
        return problem(res, 400, 'invalid-body', 'Choose a future submission deadline.');
      const labId = withTransaction(db, () => {
        const labId = Number(
          q.insertLab.run(lab.classId, lab.title, lab.statement).lastInsertRowid,
        );
        db.prepare('INSERT INTO lab_schedule(lab_id,deadline) VALUES(?,?)').run(labId, deadline);
        lab.tests.forEach((t, i) =>
          q.insertTest.run(labId, String(i + 1).padStart(2, '0'), t.input, t.output),
        );
        lab.constraints.forEach((c, i) =>
          q.insertConstraint.run(
            labId,
            `C${i + 1}`,
            c.text,
            isHardRule(c.text) ? 'hard' : 'semantic',
            c.deduction,
          ),
        );
        return labId;
      });
      return send(res, 201, {
        id: labId,
        classId: lab.classId,
        title: lab.title,
        testCount: lab.tests.length,
        constraints: q.constraintsOf.all(labId),
      });
    }

    if (req.method === 'GET' && p[1] === 'labs' && p.length === 2) {
      const items = q.labsFor.all(me.role, me.id, me.id).map((l) => ({
        id: l.id,
        classId: l.class_id,
        title: l.title,
        publishedAt: l.published_at,
        staff: isStaff(me, Number(l.class_id)),
      }));
      return send(res, 200, { me: { name: me.name, role: me.role }, items });
    }

    if (req.method === 'GET' && p[1] === 'labs' && p.length === 3) {
      const id = idFrom(p[2]);
      const lab = id === null ? undefined : q.labFull.get(id);
      const staff = lab ? isStaff(me, Number(lab.class_id)) : false;
      if (!lab || (!staff && !q.enrolled.get(lab.class_id, me.id))) {
        return problem(res, 404, 'not-found', 'No such lab');
      }
      const out = {
        id: lab.id,
        classId: lab.class_id,
        title: lab.title,
        statement: lab.statement,
        deadline: q.deadline.get(lab.id)?.deadline ?? null,
        publishedAt: lab.published_at,
        staff,
        constraints: q.constraintsOf.all(lab.id),
        submissions: staff ? q.labSubs.all(lab.id) : q.mySubs.all(lab.id, me.id),
      };
      if (staff) out.tests = q.testsOf.all(lab.id);
      return send(res, 200, out);
    }

    if (req.method === 'POST' && p[1] === 'labs' && p[3] === 'submissions' && p.length === 4) {
      const id = idFrom(p[2]);
      const lab = id === null ? undefined : q.lab.get(id);
      if (!lab || me.role !== 'student' || !q.enrolled.get(lab.class_id, me.id)) {
        return problem(res, 404, 'not-found', 'No such lab');
      }
      const body = await readJson(req);
      const code = body?.code;
      if (typeof code !== 'string' || code.length < 1 || code.length > MAX_CODE) {
        return problem(res, 400, 'invalid-body', `code must be 1 to ${MAX_CODE} characters`);
      }
      const key = req.headers['idempotency-key'];
      if (key !== undefined && !/^[A-Za-z0-9._:-]{1,128}$/.test(key))
        return problem(res, 400, 'invalid-body', 'Invalid Idempotency-Key');
      const result = submitOnce(db, { labId: lab.id, studentId: me.id, code, key, started });
      if (result.error === 'deadline-passed')
        return problem(res, 409, 'deadline-passed', 'The submission deadline has passed.');
      if (result.error === 'lab-published')
        return problem(res, 409, 'lab-published', 'This lab is closed.');
      if (result.error)
        return problem(res, 409, 'key-conflict', 'This key belongs to different code.');
      return send(res, 202, { id: result.submissionId, status: 'queued', notice: NOTICE });
    }

    if (req.method === 'GET' && p[1] === 'submissions' && p.length === 3) {
      const id = idFrom(p[2]);
      const s = id === null ? undefined : q.subFull.get(id);
      const staff = s ? isStaff(me, Number(s.class_id)) : false;
      if (!s || (!staff && s.student_id !== me.id)) {
        return problem(res, 404, 'not-found', 'No such submission');
      }
      const out = {
        id: s.id,
        labId: s.lab_id,
        status: s.status,
        judgeOutput: s.judge_output,
        cases: db
          .prepare('SELECT name,verdict FROM judge_cases WHERE submission_id=? ORDER BY name')
          .all(s.id),
        compileOutput: s.compile_output,
        createdAt: s.created_at,
        judgedAt: s.judged_at,
      };
      return send(res, 200, {
        ...out,
        counted: Boolean(s.counted),
        publishedAt: s.published_at,
        ...(staff ? { code: s.code } : {}),
        ...appeals.marks(s, staff),
      });
    }

    if (req.method === 'GET' && p[1] === 'labs' && p.length === 4) {
      const lab = q.lab.get(idFrom(p[2]));
      if (!lab || !isStaff(me, lab.class_id)) return problem(res, 404, 'not-found', 'No such lab');
      if (p[3] === 'results') return send(res, 200, labResults(db, lab.id));
      if (p[3] === 'review') return send(res, 200, reviews.queue(lab));
      if (p[3] === 'appeals') return send(res, 200, { items: appeals.items(lab.id) });
    }
    return problem(res, 404, 'not-found', 'No such route');
  }

  return createServer((req, res) => {
    res.once('finish', () => {
      try {
        countRequest(db, res.statusCode);
      } catch {
        console.error('Could not record HTTP counters');
      }
    });
    handle(req, res).catch(() => {
      // A fixed sentence: never the SQL message, a table name or a stack (contract §2).
      if (!res.headersSent) problem(res, 500, 'internal', 'Something went wrong on our side.');
    });
  });
}
