import { createReviewQueue } from './review-queue.js';
import { modelConfig } from './model/config.js';
import { withTransaction } from './transaction.js';
import { span } from './ops/telemetry.js';
// Standalone submission judging worker for LeeTKOB.
// Polls SQLite `judge_jobs`, runs the sandbox judge, then runs hard rules + semantic model
// for Accepted submissions and writes verdicts ONLY to the TA's review queue (never publishes).
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { open } from './db.js';
import { checkSubmissionConstraints } from './checker.js';
import { isLabOverBudget, parseMaxUsdPerLab, recordLlmCallLog } from './llm-log.js';
import { claimNextJob, completeJob, failJob, requeueRunningJobs } from './queue.js';

/**
 * Computes the overall submission verdict severity across all constraint verdicts.
 * @param {Array<{ verdict: 'pass' | 'violation' | 'unsure' }>} verdicts
 * @returns {'pass' | 'violation' | 'unsure'}
 */
function summarizeVerdict(verdicts) {
  if (verdicts.some((v) => v.verdict === 'violation')) return 'violation';
  if (verdicts.some((v) => v.verdict === 'unsure')) return 'unsure';
  return 'pass';
}

/**
 * Processes a single claimed judge job end-to-end.
 * Idempotent on re-run: stores exactly one set of constraint verdicts per submission
 * and never overwrites an existing TA decision or touches `labs.published_at`.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ id: number, submissionId: number, attempts: number }} job
 * @param {{
 *   judgeCode: (args: {
 *     code: string,
 *     tests: Array<{ id: number, name: string, input: string, expectedOutput: string }>
 *   }) => Promise<{ status: 'accepted' | 'failed' | 'error', compileOutput?: string, judgeOutput?: string, cases?: Array<{name:string,verdict:string}> }>,
 *   callModel?: (args: { prompt: string, signal: AbortSignal }) => Promise<any>,
 *   modelOff?: boolean,
 *   timeoutMs?: number,
 *   maxUsdPerLab?: number | null,
 *   scheduleReview?: (labId: number, review: () => Promise<any>) => Promise<any>,
 *   samplePassRate?: number,
 *   random?: () => number
 * }} deps
 */
export async function processJob(db, job, deps) {
  try {
    const sub =
      /** @type {{ id: number, lab_id: number, student_id: number, student_name: string, created_at:string, statement: string, code: string } | undefined} */ (
        db
          .prepare(
            `SELECT s.id, s.lab_id, s.student_id, u.name AS student_name, l.statement, d.code,d.created_at
           FROM submissions s
           JOIN users u ON u.id = s.student_id
           JOIN labs l ON l.id = s.lab_id
           JOIN submission_details d ON d.submission_id = s.id
           WHERE s.id = ?`,
          )
          .get(job.submissionId)
      );

    if (!sub) {
      failJob(db, job.id, `Submission ${job.submissionId} not found`);
      return null;
    }

    span(db, sub.id, 'queue', Date.parse(sub.created_at));
    const rawTests =
      /** @type {Array<{ id: number, name: string, input: string, expected_output: string }>} */ (
        db
          .prepare(
            'SELECT id, name, input, expected_output FROM lab_tests WHERE lab_id = ? ORDER BY id ASC',
          )
          .all(sub.lab_id)
      );
    const tests = rawTests.map((t) => ({
      id: t.id,
      name: t.name,
      input: t.input,
      expectedOutput: t.expected_output,
    }));

    const constraints =
      /** @type {Array<{ id: number, code: string, text: string, kind: string, deduction: number }>} */ (
        db
          .prepare(
            'SELECT id, code, text, kind, deduction FROM constraints WHERE lab_id = ? ORDER BY id ASC',
          )
          .all(sub.lab_id)
      );

    // 1. Judge C++ code in sandbox outside any DB write transaction
    const judgeStart = Date.now();
    const judgeResult = await deps.judgeCode({ code: sub.code, tests });
    const judgeStatus = judgeResult.status;
    span(db, sub.id, 'sandbox', judgeStart, judgeStatus);

    const saveStart = Date.now();
    withTransaction(db, () => {
      const record = db.prepare(
        'INSERT INTO judge_cases(submission_id,name,verdict) VALUES(?,?,?)',
      );
      db.prepare('DELETE FROM judge_cases WHERE submission_id=?').run(sub.id);
      for (const result of judgeResult.cases ?? []) record.run(sub.id, result.name, result.verdict);
      db.prepare(
        `UPDATE submission_details
       SET status = ?,
           compile_output = ?,
           judge_output = ?,
           judged_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE submission_id = ?`,
      ).run(
        judgeStatus,
        judgeResult.compileOutput ?? null,
        judgeResult.judgeOutput ?? null,
        sub.id,
      );

      if (judgeStatus !== 'accepted') {
        completeJob(db, job.id);
        span(db, sub.id, 'store', saveStart, judgeStatus);
      }
    });
    if (judgeStatus !== 'accepted') {
      return { submissionId: sub.id, judgeStatus, verdicts: [] };
    }

    const waitingSince = Date.now();
    const review = () => {
      span(db, sub.id, 'review.wait', waitingSince);
      return reviewAccepted(db, job, sub, constraints, deps);
    };
    return await (deps.scheduleReview ? deps.scheduleReview(sub.lab_id, review) : review());
  } catch (err) {
    const message = 'Judge processing failed';
    withTransaction(db, () => {
      span(db, job.submissionId, 'worker', Date.now(), 'error');
      db.prepare(
        `UPDATE submission_details
       SET status = 'error',
           judge_output = ?,
           judged_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE submission_id = ?`,
      ).run(message, job.submissionId);
      failJob(db, job.id, message);
    });
    throw err;
  }
}

async function reviewAccepted(db, job, sub, constraints, deps) {
  // Default 0 so the server draws the uniform 10% rounded-up sample across all lab passes.
  const samplePassRate = deps.samplePassRate ?? 0;
  const randomFn = deps.random ?? Math.random;

  // 2. Accepted submission: hard rules first, then semantic model (under limits + budget cap)
  const maxCap = deps.maxUsdPerLab !== undefined ? deps.maxUsdPerLab : parseMaxUsdPerLab();
  const overBudget = isLabOverBudget(db, sub.lab_id, maxCap);

  const checkRes = await checkSubmissionConstraints({
    statement: sub.statement,
    constraints,
    code: sub.code,
    studentIdentity: { studentName: sub.student_name, studentId: String(sub.student_id) },
    modelOff: deps.modelOff,
    budgetExceeded: overBudget,
    callModel: deps.callModel,
    timeoutMs: deps.timeoutMs,
    onHardRules: (started) => span(db, sub.id, 'hard-rules', started),
    onModel: (started, call) => span(db, sub.id, 'model', started, call.status, call),
  });

  const semanticIds = checkRes.verdicts
    .filter((v) => v.reason !== 'hard-rule')
    .map((v) => Number(v.constraint.id));
  const singleSemanticId = semanticIds.length === 1 ? semanticIds[0] : null;

  // 3. Persist call log + idempotent constraint_verdicts atomically (never publish!)
  const storeStart = Date.now();
  withTransaction(db, () => {
    if (checkRes.callLog) {
      recordLlmCallLog(db, {
        submissionId: sub.id,
        constraintId: singleSemanticId,
        callLog: { ...checkRes.callLog, prompt: '', responseText: null },
      });
    }

    const upsertVerdict = db.prepare(
      `INSERT INTO constraint_verdicts (
           submission_id, constraint_id, verdict, evidence_json, reason, decision, in_queue
         ) VALUES (?, ?, ?, ?, ?, NULL, ?)
         ON CONFLICT(submission_id, constraint_id) DO UPDATE SET
           verdict = excluded.verdict,
           evidence_json = excluded.evidence_json,
           reason = excluded.reason,
           in_queue = excluded.in_queue
         WHERE decision IS NULL`,
    );

    for (const v of checkRes.verdicts) {
      const inQueue =
        v.verdict === 'violation' || v.verdict === 'unsure' || randomFn() < samplePassRate ? 1 : 0;
      upsertVerdict.run(
        sub.id,
        Number(v.constraint.id),
        v.verdict,
        JSON.stringify(v.evidence),
        v.reason,
        inQueue,
      );
    }

    const overall = summarizeVerdict(checkRes.verdicts);
    db.prepare('UPDATE submissions SET verdict = ? WHERE id = ?').run(overall, sub.id);
    completeJob(db, job.id);
    span(db, sub.id, 'store', storeStart, overall);
  });

  return {
    submissionId: sub.id,
    judgeStatus: 'accepted',
    verdicts: checkRes.verdicts,
  };
}

/**
 * Claims and processes a single queued job, or returns null if the queue is empty.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {Parameters<typeof processJob>[2]} deps
 */
export async function runWorkerOnce(db, deps) {
  const job = claimNextJob(db);
  if (!job) return null;
  return processJob(db, job, deps);
}

/**
 * Creates a start/stop polling loop for running the judge worker as a separate process.
 * Recovers any interrupted `running` jobs on startup.
 * @param {{
 *   db: import('node:sqlite').DatabaseSync,
 *   pollMs?: number,
 *   concurrency?: number,
 *   onError?: (err: unknown) => void
 * } & Parameters<typeof processJob>[2]} options
 */
export function createWorkerLoop(options) {
  const pollMs = Number(options.pollMs ?? process.env.WORKER_POLL_MS ?? 500);
  const concurrency = Number(options.concurrency ?? process.env.JUDGE_CONCURRENCY ?? 1);
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8) {
    throw new Error('JUDGE_CONCURRENCY must be an integer from 1 to 8');
  }
  const enqueueReview = createReviewQueue(concurrency);
  // Include both stages in the bound. Leave excess work in the durable FIFO.
  const maxInFlight = 80;
  const inFlight = new Set();
  let running = false;
  let slots = [];

  function reportError(err) {
    if (options.onError) options.onError(err);
    else
      console.error(
        JSON.stringify({
          time: Date.now(),
          level: 'error',
          service: 'worker',
          event: 'tick failed',
        }),
      );
  }

  // A slot owns the job up to the review handoff. Keep tracking the full promise
  // for exceptions, graceful shutdown and the bound on outstanding submissions.
  function launch(job) {
    return new Promise((resolve) => {
      function releaseSlot() {
        resolve(undefined);
      }
      const scheduleReview = (labId, review) => {
        const result = enqueueReview(labId, review);
        releaseSlot();
        return result;
      };
      const task = processJob(options.db, job, { ...options, scheduleReview })
        .catch(reportError)
        .finally(() => {
          inFlight.delete(task);
          releaseSlot();
        });
      inFlight.add(task);
    });
  }

  async function runSlot() {
    while (running) {
      try {
        if (inFlight.size >= maxInFlight) {
          await Promise.race(inFlight);
          continue;
        }
        const job = claimNextJob(options.db);
        if (job) {
          await launch(job);
          continue;
        }
      } catch (err) {
        reportError(err);
      }
      if (running) await wait(pollMs);
    }
  }
  return {
    start() {
      if (running) return;
      requeueRunningJobs(options.db);
      running = true;
      slots = Array.from({ length: concurrency }, runSlot);
    },
    async stop() {
      running = false;
      await Promise.all(slots);
      await Promise.all(inFlight);
    },
    isRunning() {
      return running;
    },
  };
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  if (process.env.MODEL_OFF !== '1') modelConfig();
  const dbPath = process.env.DB_PATH || 'data/leetkob.db';
  // Same seed choice as the server: whichever process opens an empty database first seeds it.
  const db = open(dbPath, { seed: process.env.SEED === 'accounts' ? 'accounts' : 'demo' });
  const { judgeSubmissionInSandbox } = await import('./sandbox.js');
  const loop = createWorkerLoop({ db, judgeCode: judgeSubmissionInSandbox });
  console.log(`LeeTKOB worker started (db: ${dbPath})`);
  loop.start();

  const shutdown = async () => {
    await loop.stop();
    db.close();
    process.exit(0);
  };
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      void shutdown();
    });
  }
}
