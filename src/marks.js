import { appliedDeduction, markFor } from './grades.js';

export function createMarks(db, history) {
  const verdicts = db.prepare(`SELECT v.*,c.code AS constraint_code,c.text,c.kind,c.deduction
    FROM constraint_verdicts v JOIN constraints c ON c.id=v.constraint_id
    WHERE v.submission_id=? ORDER BY c.id`);
  const changes =
    db.prepare(`SELECT r.previous,r.outcome,r.reason,r.created_at AS at,u.name AS actor
    FROM review_events r JOIN users u ON u.id=r.actor_id WHERE r.verdict_id=? ORDER BY r.id`);
  const corrections =
    db.prepare(`SELECT a.previous,a.mark,a.reason,a.deductions,a.created_at AS at,u.name AS actor
    FROM adjustments a JOIN users u ON u.id=a.actor_id WHERE a.submission_id=? ORDER BY a.id`);

  function describe(v, staff) {
    const audit = changes.all(v.id);
    const events = history(v.id);
    const applied = appliedDeduction({ ...v, history: events });
    return {
      constraint: v.constraint_code,
      constraintText: v.text,
      kind: v.kind,
      verdict: v.verdict,
      decision: v.decision,
      evidence: JSON.parse(v.evidence_json),
      deduction: v.deduction,
      appliedDeduction: applied,
      history: events,
      reason: audit.at(-1)?.reason || 'TA confirmed a violation of this constraint.',
      ...(staff ? { id: v.id, audit, reason: v.reason } : {}),
    };
  }

  return function marks(sub, staff) {
    const published = Boolean(sub.published_at && sub.counted);
    if (!staff && !published) return {};
    const rows = verdicts.all(sub.id).map((v) => describe(v, staff));
    const visible = staff ? rows : rows.filter((v) => v.appliedDeduction > 0 || v.history.length);
    if (!published) return { verdicts: visible };
    const adjustments = corrections.all(sub.id);
    const last = adjustments.at(-1);
    const deductions = rows.reduce((sum, v) => sum + v.appliedDeduction, 0);
    let mark = sub.status === 'accepted' ? markFor(rows) : 0;
    // Credit appeals granted after the last manual correction, even for capped marks.
    if (last) mark = Math.min(10, Number((last.mark + last.deductions - deductions).toFixed(10)));
    return { verdicts: visible, mark, adjustments, deductions };
  };
}
