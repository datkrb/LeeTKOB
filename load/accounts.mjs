import { createHmac } from 'node:crypto';

export const classId = 80;
export function accounts(seed) {
  if (!seed) throw new Error('LOAD_SEED is required');
  const token = (name) => createHmac('sha256', seed).update(name).digest('hex');
  return {
    ta: token('load-ta'),
    students: Array.from({ length: 80 }, (_, index) => token('load-' + (index + 1))),
  };
}
