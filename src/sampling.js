// Server-side random 10% (rounded up) pass verdict sampler for LeeTKOB's human gate.
// Uses Fisher-Yates shuffling so the sample is uniform across all pass verdicts (never just the first ones)
// and supports a deterministic fixed-seed PRNG for tests.

/**
 * Mulberry32 deterministic PRNG in [0, 1) for reproducible fixed-seed tests.
 * @param {number} seed
 * @returns {() => number}
 */
export function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Uniformly samples `Math.ceil(ids.length * rate)` elements (or `count` if provided) using Fisher-Yates.
 * @template T
 * @param {T[]} items
 * @param {{ rate?: number, count?: number, rng?: () => number }} [options]
 * @returns {T[]}
 */
export function selectPassSample(items, { rate = 0.1, count, rng = Math.random } = {}) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const target =
    count !== undefined
      ? Math.min(items.length, Math.max(0, count))
      : Math.ceil(items.length * rate);
  if (target === 0) return [];

  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy.slice(0, target);
}

/**
 * Ensures at least `Math.ceil(passCount * rate)` pass verdicts for `labId` are queued (`in_queue = 1`).
 * Idempotent: once the threshold is met, no additional passes are queued.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {number} labId
 * @param {{ rate?: number, rng?: () => number }} [options]
 * @returns {number[]} newly queued constraint_verdict IDs
 */
export function ensureLabPassSample(db, labId, { rate = 0.1, rng = Math.random } = {}) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const rows = /** @type {Array<{ id: number, in_queue: number }>} */ (
      db
        .prepare(
          `SELECT cv.id, cv.in_queue
           FROM constraint_verdicts cv
           JOIN submissions s ON s.id = cv.submission_id
           WHERE s.lab_id = ? AND cv.verdict = 'pass'
           ORDER BY cv.id ASC`,
        )
        .all(labId)
    );

    if (rows.length === 0) {
      db.exec('COMMIT');
      return [];
    }

    const required = Math.ceil(rows.length * rate);
    const alreadyQueued = rows.filter((r) => r.in_queue === 1).length;
    const needed = required - alreadyQueued;
    if (needed <= 0) {
      db.exec('COMMIT');
      return [];
    }

    const candidates = rows.filter((r) => r.in_queue === 0).map((r) => r.id);
    const chosen = selectPassSample(candidates, { count: needed, rng });

    const mark = db.prepare('UPDATE constraint_verdicts SET in_queue = 1 WHERE id = ?');
    for (const id of chosen) {
      mark.run(id);
    }

    db.exec('COMMIT');
    return chosen;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
