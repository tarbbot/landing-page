// Gives people access to the dashboard: npm run access:user -- <e-mail> [<e-mail> ...]
//   --reset    a new initial password for someone who already has access (forgotten password)
//   --remove   takes the access away for good; the dashboard's Usuários page can also do it in a way that can be undone
//   --admin, --member   the role: given to who is created, or changed for who already has access
// Prints each initial password once; only its hash is kept. Whoever gets it has to choose another one to get in.
// Needs NETLIFY_AUTH_TOKEN and NETLIFY_SITE_ID (the landing page's site).
import { getStore } from '@netlify/blobs';
import { STORE, initialPassword, isName, record, update } from '../netlify/lib/access.mjs';

const args = process.argv.slice(2);
const people = args.filter((a) => !a.startsWith('--')).map((a) => a.trim().toLowerCase());
const { NETLIFY_AUTH_TOKEN: token, NETLIFY_SITE_ID: siteID } = process.env;
if (!people.length || !people.every(isName) || !token || !siteID) {
  console.error('Usage: NETLIFY_AUTH_TOKEN=... NETLIFY_SITE_ID=... npm run access:user -- <e-mail> [...] [--reset | --remove] [--admin | --member]');
  process.exit(1);
}
const store = getStore({ name: STORE, siteID, token });

const role = args.includes('--admin') ? 'admin' : args.includes('--member') ? 'member' : undefined;

for (const person of people) {
  if (args.includes('--remove')) {
    await store.delete(person);
    console.log(`${person}  removed`);
    continue;
  }
  const password = initialPassword();
  let said;
  await update(store, person, async (was) => {
    if (was && !args.includes('--reset')) {
      said = role ? `is now ${role}` : 'already has access, nothing changed (--reset gives a new initial password)';
      return role ? { ...was, role } : null;
    }
    said = password;
    const now = Date.now();
    const kept = was ? { ...was, entered: Boolean(was.entered || !was.first), validFrom: now } : { createdAt: now };
    return { ...kept, ...(role && { role }), ...(await record(password, true)), passwordAt: now };
  });
  console.log(`${person}  ${said}`);
}
