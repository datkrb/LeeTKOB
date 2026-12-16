import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

const credentials = {
  TOKEN_ADMIN: 'Admin',
  TOKEN_TA_A: 'TA (class 1)',
  TOKEN_STU1: 'Student 1 (class 1)',
  TOKEN_STU2: 'Student 2 (class 1)',
  TOKEN_TA_B: 'TA (class 2)',
  TOKEN_STU3: 'Student (class 2)',
  OPS_TOKEN: 'Observer, read-only at /ops',
  LOAD_SEED: 'Load runner, LOAD_SEED',
};
const envFile = '.env.marking';
const accessFile = 'ACCESS.md';
if (existsSync(envFile) || existsSync(accessFile)) {
  throw new Error('An access file already exists. Keep the original pair together.');
}
const env = [];
const lines = [
  '# Marking access',
  '',
  'Sign in with the role token at /app. Use the observer token at /ops.',
  '',
];
for (const [key, label] of Object.entries(credentials)) {
  const token = randomBytes(32).toString('hex');
  env.push(key + '=' + token);
  lines.push('- ' + label + ' — `' + token + '`');
}
const options = { mode: 0o600, flag: 'wx' };
writeFileSync(envFile, env.join('\n') + '\n', options);
writeFileSync(accessFile, lines.join('\n') + '\n', options);
