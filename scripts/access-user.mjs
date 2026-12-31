// Gives people access to the dashboard: npm run access:user -- <e-mail> [<e-mail> ...]
//   --reset    a new initial password for someone who already has access (forgotten password)
//   --remove   takes the access away
// Prints each initial password once; only its hash is kept. Whoever gets it has to choose another one to get in.
// Needs NETLIFY_AUTH_TOKEN and NETLIFY_SITE_ID (the landing page's site).
import { randomInt } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { STORE, record } from '../netlify/lib/access.mjs';

const args = process.argv.slice(2);
const people = args.filter((a) => !a.startsWith('--')).map((a) => a.trim().toLowerCase());
const { NETLIFY_AUTH_TOKEN: token, NETLIFY_SITE_ID: siteID } = process.env;
if (!people.length || !people.every((p) => /^[\w.@+-]{2,100}$/.test(p)) || !token || !siteID) {
  console.error('Usage: NETLIFY_AUTH_TOKEN=... NETLIFY_SITE_ID=... npm run access:user -- <e-mail> [...] [--reset | --remove]');
  process.exit(1);
}
const store = getStore({ name: STORE, siteID, token });

// without the letters and digits people mix up: 0 O 1 l I
const LETTERS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const block = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

for (const person of people) {
  if (args.includes('--remove')) {
    await store.delete(person);
    console.log(`${person}  removed`);
    continue;
  }
  const password = [block(), block(), block(), block()].join('-');
  const { modified } = await store.setJSON(person, await record(password, true), args.includes('--reset') ? {} : { onlyIfNew: true });
  console.log(modified === false ? `${person}  already has access, nothing changed (--reset gives a new initial password)` : `${person}  ${password}`);
}
