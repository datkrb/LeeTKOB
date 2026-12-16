import { createMarks } from './marks.js';
import { problem, readJson, send } from './http.js';
import { withTransaction } from './transaction.js';

function validReason(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 2000;
}

// The verdict is the stable appeal ID. The last event decides its effective state.
// Original TA decisions remain available even after the deduction is removed.
export function createAppeals(db, isStaff) {
  const events = db.prepare(`SELECT e.state,e.reason,e.created_at AS at,u.name AS actor
    FROM appeal_events e JOIN users u ON u.id=e.actor_id WHERE e.verdict_id=? ORDER BY e.id`);
  const history = (id) => events.all(id);
  const marks = createMarks(db, history);
  const append = db.prepare(
    'INSERT INTO appeal_events(verdict_id,actor_id,state,reason) VALUES(?,?,?,?)',
  );
  const owner = db.prepare(`SELECT l.published_at,d.status FROM counted_submissions s
    JOIN labs l ON l.id=s.lab_id JOIN submission_details d ON d.submission_id=s.id
    WHERE s.id=? AND s.student_id=?`);
  const deduction = db.prepare(`SELECT v.id FROM constraint_verdicts v
    JOIN constraints c ON c.id=v.constraint_id WHERE v.submission_id=? AND c.code=?
    AND v.verdict='violation' AND v.decision='confirm' AND c.deduction>0`);
  const scope = db.prepare(`SELECT l.class_id FROM constraint_verdicts v
    JOIN submissions s ON s.id=v.submission_id JOIN labs l ON l.id=s.lab_id WHERE v.id=?`);
  const list =
    db.prepare(`SELECT v.id, s.id AS submissionId, u.name AS student, c.code AS constraintCode,
    c.text AS constraintText,c.deduction,d.code,v.evidence_json
    FROM constraint_verdicts v JOIN constraints c ON c.id=v.constraint_id
    JOIN submissions s ON s.id=v.submission_id JOIN submission_details d ON d.submission_id=s.id
    JOIN users u ON u.id=s.student_id WHERE s.lab_id=?
    AND EXISTS(SELECT 1 FROM appeal_events e WHERE e.verdict_id=v.id) ORDER BY s.id,c.id`);

  function items(labId) {
    return list.all(labId).map(({ evidence_json, ...row }) => ({
      ...row,
      evidence: JSON.parse(evidence_json),
      history: history(row.id),
    }));
  }

  async function file(req, res, me, id) {
    const body = await readJson(req);
    const sub = owner.get(id, me.id);
    if (!sub || me.role !== 'student') return problem(res, 404, 'not-found', 'No such submission');
    if (!sub.published_at)
      return problem(res, 409, 'not-published', 'Wait until the TA publishes the marks.');
    if (Date.now() >= Date.parse(sub.published_at) + 7 * 86400000)
      return problem(res, 409, 'appeal-expired', 'The seven-day appeal period has ended.');
    if (!validReason(body?.reason) || typeof body?.constraint !== 'string') {
      return problem(
        res,
        400,
        'invalid-body',
        'Choose a constraint and give a reason (1–2000 characters).',
      );
    }
    const verdict = withTransaction(db, () => {
      const row = deduction.get(id, body.constraint);
      if (sub.status !== 'accepted' || !row || history(row.id).length) return null;
      append.run(row.id, me.id, 'open', body.reason.trim());
      return row.id;
    });
    if (!verdict)
      return problem(
        res,
        409,
        'appeal-conflict',
        'This deduction cannot be appealed again or is not applied.',
      );
    return send(res, 201, { id: verdict, state: 'open' });
  }

  async function decide(req, res, me, id) {
    const body = await readJson(req);
    const verdict = scope.get(id);
    if (!verdict || !isStaff(me, verdict.class_id) || !history(id).length) {
      return problem(res, 404, 'not-found', 'No such appeal');
    }
    if (!validReason(body?.reason) || !['accept', 'reject'].includes(body.action)) {
      return problem(
        res,
        400,
        'invalid-body',
        'Supply a valid action and reason (1–2000 characters).',
      );
    }
    const state = withTransaction(db, () => {
      const current = history(id).at(-1).state;
      if (current !== 'open') return null;
      const next = body.action === 'accept' ? 'accepted' : 'rejected';
      append.run(id, me.id, next, body.reason.trim());
      return next;
    });
    if (!state)
      return problem(
        res,
        409,
        'appeal-conflict',
        'This action is unavailable for the current appeal state.',
      );
    return send(res, 200, { id, state });
  }
  async function adjust(req, res, me, id) {
    const body = await readJson(req);
    const sub = db
      .prepare(
        `SELECT s.id,l.class_id,l.published_at,d.status,1 AS counted
      FROM counted_submissions s JOIN labs l ON s.lab_id=l.id
      JOIN submission_details d ON d.submission_id=s.id WHERE s.id=?`,
      )
      .get(id);
    if (!sub || !isStaff(me, sub.class_id))
      return problem(res, 404, 'not-found', 'No such submission');
    if (!sub.published_at) return problem(res, 409, 'not-published', 'Publish the lab first.');
    if (
      !Number.isFinite(body?.mark) ||
      body.mark < 0 ||
      body.mark > 10 ||
      !validReason(body.reason)
    ) {
      return problem(res, 400, 'invalid-body', 'Supply a mark from 0 to 10 and a reason.');
    }
    const updated = withTransaction(db, () => {
      const current = marks(sub, true);
      if (current.verdicts.some((v) => v.history.at(-1)?.state === 'open')) return false;
      db.prepare(
        `INSERT INTO adjustments(submission_id,actor_id,previous,mark,deductions,reason)
        VALUES(?,?,?,?,?,?)`,
      ).run(id, me.id, current.mark, body.mark, current.deductions, body.reason.trim());
      return true;
    });
    if (!updated)
      return problem(
        res,
        409,
        'appeal-conflict',
        'Decide open appeals before correcting the mark.',
      );
    return send(res, 200, { id, mark: body.mark });
  }
  return { file, decide, items, marks, adjust };
}
