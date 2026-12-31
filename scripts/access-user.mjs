// Makes one entry for DASHBOARD_USERS: npm run access:user -- <user>
// Asks for the password without showing it and prints only its hash. Nothing is written to disk.
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { hash } from '../netlify/functions/login.mjs';

const user = (process.argv[2] || '').trim();
if (!/^[\w.@+-]{2,100}$/.test(user)) {
  console.error('Usage: npm run access:user -- <user>   (letters, digits and . _ - + @)');
  process.exit(1);
}
process.stderr.write(`Password for ${user} (12 characters or more): `);
const silent = new Writable({ write: (_c, _e, done) => done() });
const rl = createInterface({ input: process.stdin, output: silent, terminal: !!process.stdin.isTTY });
rl.question('', (password) => {
  rl.close();
  process.stderr.write('\n');
  if (password.length < 12) {
    console.error('Too short: use 12 characters or more.');
    process.exit(1);
  }
  const salt = randomBytes(16).toString('hex');
  console.log(`${user}:${salt}:${hash(password, salt).toString('hex')}`);
});
