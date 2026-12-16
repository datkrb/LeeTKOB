import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open } from '../../src/db.js';
import { provisionAccounts } from '../../src/provision.js';

test('old accounts rotate on persistent databases and repeated load provisioning is stable', () => {
  const db = open();
  try {
    for (const seed of ['first', 'second']) {
      provisionAccounts(db, { ta_a: 'replacement' }, seed);
    }
    assert.equal(
      db
        .prepare("SELECT COUNT(*) AS n FROM users WHERE name LIKE 'load-%' AND role='student'")
        .get().n,
      80,
    );
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM enrollments WHERE class_id=80').get().n, 80);
    assert.equal(
      db.prepare("SELECT token FROM users WHERE name='ta_a'").get().token,
      'replacement',
    );
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM submissions').get().n, 3);
  } finally {
    db.close();
  }
});
