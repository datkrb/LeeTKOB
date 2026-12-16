// Submission IDs are durable trace IDs across the web and worker processes.
// Each persisted span also serves as a structured log entry. Store only allowlisted fields.
export const telemetrySchema = `
CREATE TABLE IF NOT EXISTS spans (
  id INTEGER PRIMARY KEY,
  submission_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  service TEXT NOT NULL,
  started INTEGER NOT NULL,
  duration INTEGER NOT NULL,
  status TEXT NOT NULL,
  model TEXT,
  tokens INTEGER,
  cost REAL
);
CREATE INDEX IF NOT EXISTS trace_lookup ON spans(submission_id,id);
CREATE TABLE IF NOT EXISTS http_minutes (
  minute INTEGER PRIMARY KEY, requests INTEGER NOT NULL, errors INTEGER NOT NULL, server_errors INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS alert_events (
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, state TEXT NOT NULL,
  misses INTEGER NOT NULL, total INTEGER NOT NULL
);
`;

export function span(db, submissionId, name, started, status = 'ok', call = null) {
  const service = name.startsWith('http.') ? 'web' : 'worker';
  db.prepare(
    `INSERT INTO spans(submission_id,name,service,started,duration,status,model,tokens,cost)
 VALUES (?,?,?,?,?,?,?,?,?)`,
  ).run(
    submissionId,
    name,
    service,
    started,
    Math.max(0, Date.now() - started),
    status,
    call?.model ?? null,
    call ? call.promptTokens + call.outputTokens : null,
    call?.costUsd ?? null,
  );
}

export function trace(db, submissionId) {
  const spans = db
    .prepare(
      `SELECT id AS spanId,submission_id AS submissionId,service,name,
 started AS time,duration AS durationMs,status,model,tokens,cost,
 CASE WHEN status IN ('timeout','schema_error','error') THEN 'error' ELSE 'info' END AS level
 FROM spans WHERE submission_id=? ORDER BY started,id`,
    )
    .all(submissionId);
  return { submissionId, spans };
}

export function countRequest(db, status) {
  const minute = Math.floor(Date.now() / 60000);
  db.prepare(
    `INSERT INTO http_minutes VALUES(?,1,?,?) ON CONFLICT(minute) DO UPDATE SET
 requests=requests+1,errors=errors+excluded.errors,server_errors=server_errors+excluded.server_errors`,
  ).run(minute, Number(status >= 400), Number(status >= 500));
}
