// On the public deployment the database holds the test accounts only: every lab there is
// created by a TA through the product (PA#3 criterion 1), never by a seed script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, USERS } from '../../src/db.js';

const count = (db, table) =>
  /** @type {{ n: number }} */ (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()).n;

test('the default seed keeps the PA#2 demo labs for the contract tests', () => {
  const db = open();
  assert.equal(count(db, 'labs'), 2);
  assert.equal(count(db, 'users'), USERS.length);
});

test('seed "accounts" creates the users and classes but no lab and no submission', () => {
  const db = open(':memory:', { seed: 'accounts' });
  assert.equal(count(db, 'users'), USERS.length);
  assert.equal(count(db, 'class_staff'), 2);
  assert.equal(count(db, 'enrollments'), 3);
  assert.equal(count(db, 'labs'), 0);
  assert.equal(count(db, 'submissions'), 0);
});

test('tokens can come from the environment instead of the public demo values', () => {
  const db = open(':memory:', { seed: 'accounts', tokens: { ta_a: 'secret-ta-a-token' } });
  const row = /** @type {{ token: string }} */ (
    db.prepare("SELECT token FROM users WHERE name = 'ta_a'").get()
  );
  assert.equal(row.token, 'secret-ta-a-token');
});
