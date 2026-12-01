import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { send, problem, readJson } from './http.js';
import { needsReview } from './grades.js';
import { isHardRule } from './hard-rules.js';
import { getLabLlmSpendUsd } from './llm-log.js';
import { enqueueSubmission } from './queue.js';
import { ensureLabPassSample } from './sampling.js';

const REASON_DETAILS = {
  budget_exceeded: 'Lab cost cap reached — model skipped; manual TA review required.',
  timeout: 'Model call timed out — manual TA review required.',
  schema_error: 'Model output failed schema validation — manual TA review required.',
  invalid_evidence: 'Model cited evidence that did not match the code — manual TA review required.',
  missing_evidence:
    'Model reported a violation without evidence lines — manual TA review required.',
  model_error: 'Model call failed — manual TA review required.',
  model_off: 'Model disabled (MODEL_OFF=1) — manual TA review required.',
  'hard-rule': 'Decided deterministically by syntax-aware hard rules.',
  model: 'Evaluated by the semantic model.',
};

/** @param {unknown} reason */
function describeReason(reason) {
  const key = String(reason ?? '');
  return REASON_DETAILS[key] ?? (key || 'Manual TA review required.');
}

// A slice of LeeTKOB: the TA's review queue and publishing a lab's grades.
//
//   GET  /                            the page
//   GET  /api/labs/:labId/queue       staff of the lab's class, admin
//   POST /api/submissions/:id/review  staff of the lab's class, admin
//   POST /api/labs/:labId/publish     the contract is docs/contract/publish.md

const PAGE = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const APP_PAGE = readFileSync(new URL('../public/app.html', import.meta.url), 'utf8');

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
 * @param {{ sampleRng?: () => number, samplePassRate?: number }} [options]
 */
export function createApp(db, options = {}) {
  const sampleRng = options.sampleRng ?? Math.random;
  const samplePassRate = options.samplePassRate ?? 0.1;
  const q = {
    userByToken: db.prepare('SELECT id, name, role FROM users WHERE token = ?'),
    lab: db.prepare('SELECT id, class_id, published_at FROM labs WHERE id = ?'),
    staff: db.prepare('SELECT 1 FROM class_staff WHERE class_id = ? AND user_id = ?'),
    enrolled: db.prepare('SELECT 1 FROM enrollments WHERE class_id = ? AND user_id = ?'),
    byLab: db.prepare(`SELECT s.id, u.name AS student, s.verdict, s.decision FROM submissions s
                       JOIN users u ON u.id = s.student_id WHERE s.lab_id = ? ORDER BY s.id`),
    submission: db.prepare(`SELECT s.id, l.class_id FROM submissions s
                            JOIN labs l ON l.id = s.lab_id WHERE s.id = ?`),
    review: db.prepare('UPDATE submissions SET decision = ? WHERE id = ?'),
    // Pending = a submission-level verdict without a decision (PA#2), a submission still on the
    // queue, or a routed constraint verdict without a decision (docs/contract/labs.md §7).
    pending: db.prepare(`SELECT
        (SELECT COUNT(*) FROM submissions WHERE lab_id = ?1
           AND verdict IN ('violation','unsure') AND decision IS NULL)
      + (SELECT COUNT(*) FROM submissions s JOIN submission_details d ON d.submission_id = s.id
           WHERE s.lab_id = ?1 AND d.status IN ('queued','judging'))
      + (SELECT COUNT(*) FROM constraint_verdicts v JOIN submissions s ON s.id = v.submission_id
           WHERE s.lab_id = ?1 AND v.in_queue = 1 AND v.decision IS NULL) AS n`),
    // One statement: the pending check and the write cannot be split by another request.
    // ISO 8601 UTC, second precision: docs/contract/publish.md §1.
    publish: db.prepare(`UPDATE labs SET published_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
                         WHERE id = ? AND published_at IS NULL AND NOT EXISTS (
                           SELECT 1 FROM submissions WHERE lab_id = labs.id
                           AND verdict IN ('violation','unsure') AND decision IS NULL)
                         AND NOT EXISTS (
                           SELECT 1 FROM submissions s JOIN submission_details d
                             ON d.submission_id = s.id
                           WHERE s.lab_id = labs.id AND d.status IN ('queued','judging'))
                         AND NOT EXISTS (
                           SELECT 1 FROM constraint_verdicts v JOIN submissions s
                             ON s.id = v.submission_id
                           WHERE s.lab_id = labs.id AND v.in_queue = 1 AND v.decision IS NULL)`),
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
                           d.status, d.judge_output, d.compile_output, d.created_at, d.judged_at
                         FROM submissions s JOIN labs l ON l.id = s.lab_id
                         JOIN submission_details d ON d.submission_id = s.id WHERE s.id = ?`),
    mySubs: db.prepare(`SELECT s.id, d.status, d.judge_output, d.created_at
                        FROM submissions s JOIN submission_details d ON d.submission_id = s.id
                        WHERE s.lab_id = ? AND s.student_id = ? ORDER BY s.id DESC`),
    labSubs: db.prepare(`SELECT s.id, u.name AS student, d.status, d.judge_output, d.created_at
                         FROM submissions s JOIN users u ON u.id = s.student_id
                         JOIN submission_details d ON d.submission_id = s.id
                         WHERE s.lab_id = ? ORDER BY s.id DESC`),
    verdictsOf: db.prepare(`SELECT v.id, c.code AS constraint_code, c.kind, c.deduction,
                              v.verdict, v.evidence_json, v.reason, v.decision
                            FROM constraint_verdicts v JOIN constraints c ON c.id = v.constraint_id
                            WHERE v.submission_id = ? ORDER BY c.id`),
    reviewItems: db.prepare(`SELECT v.id, s.id AS submission_id, u.name AS student,
                               c.code AS constraint_code, c.text AS constraint_text, c.kind,
                               c.deduction, v.verdict, v.evidence_json, v.reason, v.decision,
                               d.code
                             FROM constraint_verdicts v
                             JOIN submissions s ON s.id = v.submission_id
                             JOIN users u ON u.id = s.student_id
                             JOIN constraints c ON c.id = v.constraint_id
                             JOIN submission_details d ON d.submission_id = s.id
                             WHERE s.lab_id = ? AND v.in_queue = 1
                             ORDER BY s.id, c.id`),
    verdict: db.prepare(`SELECT v.id, l.class_id FROM constraint_verdicts v
                         JOIN submissions s ON s.id = v.submission_id
                         JOIN labs l ON l.id = s.lab_id WHERE v.id = ?`),
    decideVerdict: db.prepare('UPDATE constraint_verdicts SET decision = ? WHERE id = ?'),
    // Once every routed verdict of a submission is decided, the submission-level decision
    // (the PA#2 publish rule) follows: confirm if any violation was confirmed.
    settleSubmission: db.prepare(`UPDATE submissions SET decision = CASE WHEN EXISTS (
                                    SELECT 1 FROM constraint_verdicts WHERE submission_id = submissions.id
                                    AND verdict = 'violation' AND decision = 'confirm')
                                    THEN 'confirm' ELSE 'overturn' END
                                  WHERE id = (SELECT submission_id FROM constraint_verdicts WHERE id = ?)
                                  AND NOT EXISTS (
                                    SELECT 1 FROM constraint_verdicts WHERE submission_id = submissions.id
                                    AND in_queue = 1 AND decision IS NULL)`),
  };

  const whoIs = (req) => {
    const m = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '');
    return m ? q.userByToken.get(m[1]) : undefined;
  };
  const isStaff = (me, classId) => me.role === 'admin' || !!q.staff.get(classId, me.id);
  // Ids are positive integers; anything else names no resource (contract §1).
  const idFrom = (s) => (/^[1-9]\d{0,15}$/.test(s) ? Number(s) : null);

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname.split('/').filter(Boolean);

    if (req.method === 'GET' && p.length === 0) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(PAGE);
    }
    if (req.method === 'GET' && p.length === 1 && p[0] === 'app') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(APP_PAGE);
    }

    const me = whoIs(req);
    if (!me) return problem(res, 401, 'unauthenticated', 'Sign in first');

    if (req.method === 'GET' && p[1] === 'labs' && p[3] === 'queue' && p.length === 4) {
      const lab = q.lab.get(Number(p[2]));
      if (!lab || !isStaff(me, lab.class_id)) return problem(res, 404, 'not-found', 'No such lab');
      return send(res, 200, {
        lab: lab.id,
        publishedAt: lab.published_at,
        items: q.byLab.all(lab.id).filter((s) => needsReview(s.verdict)),
      });
    }

    if (req.method === 'POST' && p[1] === 'submissions' && p[3] === 'review' && p.length === 4) {
      const s = q.submission.get(Number(p[2]));
      if (!s || !isStaff(me, s.class_id)) {
        return problem(res, 404, 'not-found', 'No such submission');
      }
      const body = await readJson(req);
      if (!body || !['confirm', 'overturn'].includes(body.decision)) {
        return problem(res, 400, 'invalid-body', 'decision must be confirm or overturn');
      }
      q.review.run(body.decision, s.id);
      return send(res, 200, { id: s.id, decision: body.decision });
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
      if (lab.published_at === null) {
        // Draw the 10% rounded-up random pass sample before checking pending reviews.
        ensureLabPassSample(db, Number(lab.id), { rate: samplePassRate, rng: sampleRng });
        // The UPDATE is conditional, so a double click publishes once.
        const { changes } = q.publish.run(lab.id);
        if (changes === 0 && q.lab.get(lab.id).published_at === null) {
          const pending = q.pending.get(lab.id).n;
          const detail = `${pending} submission${pending === 1 ? '' : 's'} still need a TA decision`;
          return problem(res, 409, 'reviews-pending', detail, { pending });
        }
      }
      return send(res, 200, { lab: lab.id, publishedAt: q.lab.get(lab.id).published_at });
    }

    // ---- PA#3: labs, submissions, review queue (docs/contract/labs.md) ----

    if (req.method === 'POST' && p[1] === 'labs' && p.length === 2) {
      const body = await readJson(req);
      const lab = validateLab(body);
      if (typeof lab === 'string') return problem(res, 400, 'invalid-body', lab);
      if (!isStaff(me, lab.classId)) {
        return problem(res, 403, 'forbidden', 'Only staff of this class may create a lab');
      }
      db.exec('BEGIN IMMEDIATE');
      let labId;
      try {
        labId = Number(q.insertLab.run(lab.classId, lab.title, lab.statement).lastInsertRowid);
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
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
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
      const { submissionId } = enqueueSubmission(db, {
        labId: Number(lab.id),
        studentId: me.id,
        code,
      });
      return send(res, 202, { id: submissionId, status: 'queued', notice: NOTICE });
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
        compileOutput: s.compile_output,
        createdAt: s.created_at,
        judgedAt: s.judged_at,
      };
      if (staff || s.published_at !== null) {
        out.verdicts = q.verdictsOf.all(s.id).map((v) => ({
          constraint: v.constraint_code,
          kind: v.kind,
          verdict: v.verdict,
          evidence: JSON.parse(String(v.evidence_json)),
          // A student sees the TA's decision and deduction, never an unreviewed model verdict.
          ...(staff ? { id: v.id, reason: v.reason } : {}),
          decision: v.decision,
          deduction: v.deduction,
        }));
      }
      return send(res, 200, out);
    }

    if (req.method === 'GET' && p[1] === 'labs' && p[3] === 'review' && p.length === 4) {
      const id = idFrom(p[2]);
      const lab = id === null ? undefined : q.lab.get(id);
      if (!lab || !isStaff(me, Number(lab.class_id))) {
        return problem(res, 404, 'not-found', 'No such lab');
      }
      ensureLabPassSample(db, Number(lab.id), { rate: samplePassRate, rng: sampleRng });
      const items = q.reviewItems.all(lab.id).map((r) => ({
        id: r.id,
        submissionId: r.submission_id,
        student: r.student,
        constraint: r.constraint_code,
        constraintText: r.constraint_text,
        kind: r.kind,
        verdict: r.verdict,
        evidence: JSON.parse(String(r.evidence_json)),
        reason: r.reason,
        reasonDetail: describeReason(r.reason),
        deduction: r.deduction,
        decision: r.decision,
        code: r.code,
      }));
      return send(res, 200, {
        lab: lab.id,
        publishedAt: lab.published_at,
        pending: q.pending.get(lab.id).n,
        labSpendUsd: getLabLlmSpendUsd(db, Number(lab.id)),
        costCapReached: items.some((it) => it.reason === 'budget_exceeded'),
        items,
      });
    }

    if (req.method === 'POST' && p[1] === 'verdicts' && p[3] === 'review' && p.length === 4) {
      const id = idFrom(p[2]);
      const v = id === null ? undefined : q.verdict.get(id);
      if (!v || !isStaff(me, Number(v.class_id))) {
        return problem(res, 404, 'not-found', 'No such verdict');
      }
      const body = await readJson(req);
      if (!body || !['confirm', 'overturn'].includes(body.decision)) {
        return problem(res, 400, 'invalid-body', 'decision must be confirm or overturn');
      }
      q.decideVerdict.run(body.decision, v.id);
      q.settleSubmission.run(v.id);
      return send(res, 200, { id: v.id, decision: body.decision });
    }

    return problem(res, 404, 'not-found', 'No such route');
  }

  return createServer((req, res) =>
    handle(req, res).catch((e) => {
      console.error(e);
      // A fixed sentence: never the SQL message, a table name or a stack (contract §2).
      if (!res.headersSent) problem(res, 500, 'internal', 'Something went wrong on our side.');
    }),
  );
}
