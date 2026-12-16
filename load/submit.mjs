import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

/** @param {(ms: number) => Promise<void>} [sleep] */
export async function sendSubmission(post, sleep = wait) {
  const key = randomUUID();
  let result;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      result = await post(key);
      if (result.status !== 429) return result;
    } catch {
      result = { status: 'transport' };
    }
    if (attempt < 2) await sleep(250 * 2 ** attempt);
  }
  return result;
}
