import { parseMaxUsdPerLab } from '../llm-log.js';
import { withTransaction } from '../transaction.js';

const windowMs = 15 * 60000;
const targetMs = 60000;
const objective = 0.95;

function serviceLevel(db, now) {
  // Include overdue jobs even if the worker has stopped recording results.
  const { total, misses } = db
    .prepare(
      `SELECT COUNT(*) AS total,
 COALESCE(SUM(status='error' OR judged_at IS NULL OR unixepoch(judged_at,'subsec')*1000 >
 unixepoch(created_at,'subsec')*1000 + ?),0) AS misses
 FROM submission_details WHERE unixepoch(created_at,'subsec')*1000>=? AND (judged_at IS NOT NULL OR unixepoch(created_at,'subsec')*1000<=?)`,
    )
    .get(targetMs, now - windowMs, now - targetMs);
  const ratio = total ? (total - misses) / total : null;
  return {
    objective,
    targetMs,
    windowMs,
    total,
    misses,
    ratio,
    state: total && ratio < objective ? 'fired' : 'resolved',
  };
}

export function evaluateSlo(db, now = Date.now()) {
  return withTransaction(db, () => {
    const slo = serviceLevel(db, now);
    const last = db.prepare('SELECT state FROM alert_events ORDER BY id DESC LIMIT 1').get();
    if ((last?.state ?? 'resolved') !== slo.state) {
      db.prepare('INSERT INTO alert_events(at,state,misses,total) VALUES(?,?,?,?)').run(
        now,
        slo.state,
        slo.misses,
        slo.total,
      );
      console.log(
        JSON.stringify({
          time: now,
          service: 'web',
          level: slo.state === 'fired' ? 'warn' : 'info',
          event: 'judge-slo',
          ...slo,
        }),
      );
    }
    return slo;
  });
}

export function labResults(db, labId) {
  const items = db
    .prepare(
      `SELECT s.id,s.student_id AS studentId,d.status,j.status AS job,
 round(unixepoch(d.created_at,'subsec')*1000) AS received,
 round(unixepoch(d.judged_at,'subsec')*1000) AS judged,
 round(unixepoch(j.finished_at,'subsec')*1000) AS finished,
 COUNT(m.id) AS calls,COALESCE(SUM(m.cost_usd),0) AS cost
 FROM submissions s JOIN submission_details d ON d.submission_id=s.id
 JOIN judge_jobs j ON j.submission_id=s.id LEFT JOIN llm_call_logs m ON m.submission_id=s.id
 WHERE s.lab_id=? GROUP BY s.id ORDER BY s.id`,
    )
    .all(labId);
  return { items };
}

export function snapshot(db, now = Date.now()) {
  const since = Math.floor(now / 60000) - 4;
  const http = db
    .prepare(
      `SELECT COALESCE(SUM(requests),0) AS requests, COALESCE(SUM(errors),0) AS errors,
 COALESCE(SUM(server_errors),0) AS serverErrors FROM http_minutes WHERE minute>=?`,
    )
    .get(since);
  http.perSecond = http.requests / Math.max(1, (now - since * 60000) / 1000);
  const queue = db
    .prepare(
      `SELECT COUNT(*) FILTER(WHERE j.status='queued') AS depth,
 COUNT(*) FILTER(WHERE j.status='running') AS running,
 COUNT(*) FILTER(WHERE j.status='running' AND d.status='accepted') AS reviewing,
 MIN(d.created_at) FILTER(WHERE j.status='queued') AS oldest
 FROM judge_jobs j JOIN submission_details d ON d.submission_id=j.submission_id`,
    )
    .get();
  queue.oldestMs = queue.oldest ? Math.max(0, now - Date.parse(queue.oldest)) : 0;
  const judge = db
    .prepare(
      `SELECT COUNT(*) AS results,AVG(duration) AS meanMs,MAX(duration) AS maxMs
 FROM spans WHERE name='sandbox'`,
    )
    .get();
  const model = db
    .prepare(
      `SELECT COUNT(*) AS calls,AVG(latency_ms) AS meanMs,
 COUNT(*) FILTER(WHERE status IN ('error','schema_error')) AS errors,
 COUNT(*) FILTER(WHERE status='timeout') AS timeouts FROM llm_call_logs`,
    )
    .get();
  const verdicts = db
    .prepare(
      `SELECT COUNT(*) AS total,COUNT(*) FILTER(WHERE verdict='unsure') AS unsure
 FROM constraint_verdicts`,
    )
    .get();
  const labs = db
    .prepare(
      `SELECT l.id,COUNT(m.id) AS calls,COALESCE(SUM(m.cost_usd),0) AS cost,
 MAX(m.model) AS model FROM labs l LEFT JOIN submissions s ON s.lab_id=l.id
 LEFT JOIN llm_call_logs m ON m.submission_id=s.id GROUP BY l.id ORDER BY l.id DESC`,
    )
    .all();
  const alerts = db.prepare('SELECT * FROM alert_events ORDER BY id DESC LIMIT 100').all();
  return {
    now,
    http,
    queue,
    judge,
    model,
    verdicts,
    labs,
    cap: parseMaxUsdPerLab(),
    alerts,
    slo: serviceLevel(db, now),
  };
}
