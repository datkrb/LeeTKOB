import { accounts, classId } from '../load/accounts.mjs';
import { withTransaction } from './transaction.js';

// Only the web service receives account credentials. Reconcile them after upgrades too.
export function provisionAccounts(db, tokens, seed) {
  withTransaction(db, () => {
    const update = db.prepare('UPDATE users SET token=? WHERE name=?');
    for (const [name, token] of Object.entries(tokens)) update.run(token, name);
    if (!seed) return;
    const create = db.prepare(`INSERT INTO users(name,role,token) VALUES (?,?,?)
      ON CONFLICT(name) DO UPDATE SET token=excluded.token RETURNING id`);
    const enroll = db.prepare('INSERT OR IGNORE INTO enrollments(class_id,user_id) VALUES (?,?)');
    const load = accounts(seed);
    const ta = create.get('load-ta', 'ta', load.ta);
    db.prepare('INSERT OR IGNORE INTO class_staff(class_id,user_id) VALUES (?,?)').run(
      classId,
      ta.id,
    );
    for (const [index, token] of load.students.entries()) {
      const student = create.get('load-' + (index + 1), 'student', token);
      enroll.run(classId, student.id);
    }
  });
}
