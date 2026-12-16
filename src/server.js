import { provisionAccounts } from './provision.js';
import { setInterval, clearInterval } from 'node:timers';
import { evaluateSlo } from './ops/metrics.js';
import { open, USERS } from './db.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3007);
const dbPath = process.env.DB_PATH || 'data/leetkob.db';
// SEED=accounts: users and classes only (the public deployment). TOKEN_<NAME>=… replaces a
// public demo token, e.g. TOKEN_ADMIN, so the admin account is not open to every reader.
const seed = process.env.SEED === 'accounts' ? 'accounts' : 'demo';
/** @type {Record<string, string>} */
const tokens = {};
for (const u of USERS) {
  const t = process.env[`TOKEN_${u.name.toUpperCase()}`];
  if (t) tokens[u.name] = t;
}
const db = open(dbPath, { seed, tokens });
if (seed === 'accounts') provisionAccounts(db, tokens, process.env.LOAD_SEED);
const server = createApp(db, { publicHome: seed === 'accounts' }).listen(port, () => {
  console.log(`LeeTKOB server on http://localhost:${port} (db: ${dbPath}, seed: ${seed})`);
});

const monitor = setInterval(() => {
  try {
    evaluateSlo(db);
  } catch {
    console.error('Could not evaluate judge SLO');
  }
}, 5000);
server.once('close', () => clearInterval(monitor));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
