import { needsReview } from './grades.js';
import { getLabLlmSpendUsd } from './llm-log.js';
import { sampleWithinTransaction } from './sampling.js';
import { withTransaction } from './transaction.js';
import { problem, readJson, send } from './http.js';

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

export function createReviews(db, isStaff, sampling) {
  const q = {
    byLab:
      db.prepare(`SELECT s.id, u.name AS student, s.verdict, s.decision FROM counted_submissions s
                       JOIN users u ON u.id = s.student_id WHERE s.lab_id = ? ORDER BY s.id`),
    submission: db.prepare(`SELECT s.id, l.class_id,l.published_at FROM submissions s
                            JOIN labs l ON l.id = s.lab_id WHERE s.id = ?`),
    review: db.prepare('UPDATE submissions SET decision = ? WHERE id = ?'),
    reviewItems: db.prepare(`SELECT v.id, s.id AS submission_id, u.name AS student,
                               c.code AS constraint_code, c.text AS constraint_text, c.kind,
                               c.deduction, v.verdict, v.evidence_json, v.reason, v.decision,
                               d.code
                             FROM constraint_verdicts v
                             JOIN counted_submissions s ON s.id = v.submission_id
                             JOIN users u ON u.id = s.student_id
                             JOIN constraints c ON c.id = v.constraint_id
                             JOIN submission_details d ON d.submission_id = s.id
                             WHERE s.lab_id = ? AND v.in_queue = 1
                             ORDER BY s.id, c.id`),
    verdict:
      db.prepare(`SELECT v.id, v.verdict,v.decision,v.evidence_json,d.code,l.class_id,l.published_at FROM constraint_verdicts v
                         JOIN submission_details d ON d.submission_id=v.submission_id
                         JOIN submissions s ON s.id = v.submission_id
                         JOIN labs l ON l.id = s.lab_id WHERE v.id = ?`),
    decideVerdict: db.prepare(
      'UPDATE constraint_verdicts SET decision=?,verdict=?,evidence_json=? WHERE id=?',
    ),
    logReview: db.prepare(
      'INSERT INTO review_events(verdict_id,actor_id,previous,outcome,reason) VALUES(?,?,?,?,?)',
    ),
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

    lab: db.prepare('SELECT published_at FROM labs WHERE id=?'),
    publish: db.prepare(
      "UPDATE labs SET published_at=strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id=? AND published_at IS NULL",
    ),
    pending: db.prepare(`SELECT COUNT(*) AS n FROM counted_submissions s WHERE s.lab_id=? AND (
      (s.verdict IN ('violation','unsure') AND s.decision IS NULL)
      OR EXISTS(SELECT 1 FROM judge_jobs j WHERE j.submission_id=s.id AND j.status IN ('queued','running'))
      OR EXISTS(SELECT 1 FROM submission_details d WHERE d.submission_id=s.id AND d.status IN ('queued','judging'))
      OR EXISTS(SELECT 1 FROM constraint_verdicts v WHERE v.submission_id=s.id AND v.in_queue=1 AND v.decision IS NULL)
    )`),
  };

  function publish(res, labId) {
    const schedule = db.prepare('SELECT deadline FROM lab_schedule WHERE lab_id=?').get(labId);
    if (schedule?.deadline > Date.now())
      return problem(res, 409, 'lab-open', 'Wait until the submission deadline.');
    // Serialize sampling, counting and publication with worker commits and new submissions.
    const pending = withTransaction(db, () => {
      if (q.lab.get(labId).published_at) return 0;
      sampleWithinTransaction(db, labId, sampling);
      const count = q.pending.get(labId).n;
      if (!count) q.publish.run(labId);
      return count;
    });
    if (pending) {
      const detail = `${pending} submission${pending === 1 ? '' : 's'} still need a TA decision`;
      return problem(res, 409, 'reviews-pending', detail, { pending });
    }
    return send(res, 200, { lab: labId, publishedAt: q.lab.get(labId).published_at });
  }

  function queue(lab) {
    return withTransaction(db, () => {
      if (!lab.published_at) sampleWithinTransaction(db, lab.id, sampling);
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

      return {
        lab: lab.id,
        publishedAt: lab.published_at,
        pending: q.pending.get(lab.id).n,
        labSpendUsd: getLabLlmSpendUsd(db, lab.id),
        costCapReached: items.some((it) => it.reason === 'budget_exceeded'),
        items,
      };
    });
  }

  async function decide(req, res, me, id, kind) {
    const body = await readJson(req);
    const legacy = kind === 'submissions';
    const result = withTransaction(db, () => {
      const target = legacy ? q.submission.get(id) : q.verdict.get(id);
      if (!target || !isStaff(me, target.class_id)) return 'missing';
      if (target.published_at) return 'published';
      const classic = ['confirm', 'overturn'].includes(body?.decision);
      if (legacy) {
        if (!classic) return 'invalid';
        q.review.run(body.decision, id);
        return 'ok';
      }
      if (!classic && !['pass', 'violation'].includes(body?.outcome)) return 'invalid';
      const upheld = classic
        ? body.decision === 'confirm' && target.verdict === 'violation'
        : body.outcome === 'violation';
      const previous = target.decision === 'overturn' ? 'pass' : target.verdict;
      const outcome = upheld ? 'violation' : 'pass';
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
      if (reason.length > 2000) return 'invalid';
      let evidence = target.evidence_json;
      if (upheld && (previous !== 'violation' || body.line != null)) {
        const line = body.line;
        const source = target.code.split(/\r?\n/)[line - 1];
        if (!Number.isInteger(line) || !source?.trim() || !reason) return 'evidence';
        evidence = JSON.stringify([{ line, text: source }]);
      }
      const decision = classic ? body.decision : upheld ? 'confirm' : 'overturn';
      q.logReview.run(id, me.id, previous, outcome, reason);
      q.decideVerdict.run(decision, upheld ? 'violation' : target.verdict, evidence, id);
      q.settleSubmission.run(id);
      return 'ok';
    });
    if (result === 'missing')
      return problem(res, 404, 'not-found', legacy ? 'No such submission' : 'No such verdict');
    if (result === 'published')
      return problem(
        res,
        409,
        'lab-published',
        'Use an appeal or a documented adjustment after publication.',
      );
    if (result === 'evidence')
      return problem(
        res,
        400,
        'invalid-body',
        'A new violation requires a valid source line and reason.',
      );
    if (result === 'invalid')
      return problem(res, 400, 'invalid-body', 'Choose a valid review decision or outcome');
    return send(res, 200, {
      id,
      decision: body.decision ?? (body.outcome === 'pass' ? 'overturn' : 'confirm'),
    });
  }
  const legacyQueue = (id) => q.byLab.all(id).filter((s) => needsReview(s.verdict));
  return { publish, queue, decide, legacyQueue };
}
