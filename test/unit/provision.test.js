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
    const scalar = (sql) =>
      Object.values(/** @type {Record<string, unknown>} */ (db.prepare(sql).get()))[0];
    assert.equal(
      scalar("SELECT COUNT(*) FROM users WHERE name LIKE 'load-%' AND role='student'"),
      80,
    );
    assert.equal(scalar('SELECT COUNT(*) FROM enrollments WHERE class_id=80'), 80);
    assert.equal(scalar("SELECT token FROM users WHERE name='ta_a'"), 'replacement');
    assert.equal(scalar('SELECT COUNT(*) FROM submissions'), 3);
  } finally {
    db.close();
  }
});
