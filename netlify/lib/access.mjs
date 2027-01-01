// Who can open the dashboard, and the session they get. Shared by the functions in netlify/functions and by
// scripts/access-user.mjs.
//
// People live in the Netlify Blobs store below, one record each, under their lowercase e-mail:
//   { salt, hash, first, role, disabled, removedAt, validFrom, entered, createdAt, createdBy, passwordAt }
// The hash is one-way (scrypt, its own random salt): nobody who reads the record can get the password back.
// `first` marks a password someone else chose: it only serves to set a new one, it never opens a session.
// `role` is 'admin' or, when absent, member. Sessions opened before `validFrom` are over.
// `removedAt` hides the person and refuses them, but the record stays, so it can be undone.
// What people did (sessions, administration) is in another store: see activity.mjs.
import { createHmac, randomBytes, randomInt, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

export const STORE = 'dashboard-users';
export const MIN_PASSWORD = 12;
const MAX_PASSWORD = 200;
export const HOURS = 8;
const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

const slowHash = promisify(scrypt);
const same = (a, hex) => {
  const b = Buffer.from(hex || '', 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
};

export const record = async (password, first) => {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: (await slowHash(password.normalize('NFC'), salt, 32, COST)).toString('hex'), first };
};

// without the letters and digits people mix up: 0 O 1 l I
const LETTERS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const block = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
/** A random password for someone to start with: four blocks of four, about 93 bits. */
export const initialPassword = () => [block(), block(), block(), block()].join('-');

export const isName = (name) => /^[\w.@+-]{2,100}$/.test(name);

/** Changes one record without losing what someone else writes meanwhile. `change` gets the record (null if there is
 *  none) and gives the new one, or nothing to leave it as it is. Returns what is kept. */
export const update = async (store, name, change) => {
  for (let i = 0; i < 6; i++) {
    const kept = await store.getWithMetadata(name, { type: 'json', consistency: 'strong' });
    const next = await change(kept?.data ?? null);
    if (!next) return kept?.data ?? null;
    const { modified } = await store.setJSON(name, next, kept ? { onlyIfMatch: kept.etag } : { onlyIfNew: true });
    if (modified) return next;
  }
  throw new Error(`too many changes at once: ${name}`);
};

export const reply = (status, body, cookies = []) => {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  cookies.forEach((c) => headers.append('Set-Cookie', c));
  return new Response(JSON.stringify(body), { status, headers });
};

export const secret = () => {
  const value = process.env.SESSION_SECRET || '';
  if (value.length < 32) console.error('login: SESSION_SECRET is missing');
  return value.length < 32 ? null : value;
};

// a form on another site cannot send JSON without asking first, so it cannot act for anyone
export const isJson = (req) => (req.headers.get('content-type') || '').startsWith('application/json');

export const readBody = async (req) => {
  const body = await req.json().catch(() => null);
  const name = typeof body?.user === 'string' ? body.user.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!name || !password || name.length > 100 || password.length > MAX_PASSWORD) return null;
  return { name, password, next: typeof body.newPassword === 'string' ? body.newPassword : '' };
};

export const goodPassword = (next, old) =>
  next.length >= MIN_PASSWORD && next.length <= MAX_PASSWORD && next.normalize('NFC') !== old.normalize('NFC');

// What a right password leads to: the person, or null. An unknown or removed user costs the same time as a wrong
// password, so the answer does not tell which one it was.
export const check = async (store, name, password) => {
  const kept = await store.getWithMetadata(name, { type: 'json', consistency: 'strong' });
  const user = kept?.data;
  // a record without a hash only adds to what DASHBOARD_USERS says of someone
  const right = same(await slowHash(password.normalize('NFC'), user?.salt || 'none', 32, COST), user?.hash) || (!user?.hash && checkListed(name, password));
  if (!right || user?.removedAt) return null;
  return { user: name, first: Boolean(user?.first), disabled: Boolean(user?.disabled), record: user, etag: kept?.etag };
};

// The people from before the store: `user:salt:hash` entries in DASHBOARD_USERS.
export const hash = (password, salt) => scryptSync(password.normalize('NFC'), salt, 32);
const listed = () =>
  (process.env.DASHBOARD_USERS || '')
    .split(/[\s,]+/)
    .map((row) => row.split(':'))
    .filter(([user, salt, key]) => user && salt && /^[0-9a-f]{64}$/.test(key || ''))
    .map(([user, salt, key]) => ({ name: user.toLowerCase(), salt, key }));
export const listedNames = () => listed().map((p) => p.name);
const checkListed = (name, password) => {
  const person = listed().find((p) => p.name === name);
  return Boolean(person) && same(hash(password, person.salt), person.key);
};

const b64 = (v) => Buffer.from(v).toString('base64url');

const sign = (payload, key) => createHmac('sha256', key).update(payload).digest('base64url');

// A signed cookie, valid on znit.io and its subdomains. The dashboard's edge functions (tbot-dashboard,
// netlify/lib/session.js) check its signature, and ask /api/session whether the person still has access.
export const openSession = (req, { user, id, start }, key) => {
  const age = HOURS * 3600;
  const payload = b64(JSON.stringify({ u: user, id, iat: start, exp: Math.floor(start / 1000) + age }));
  const host = new URL(req.url).hostname;
  const scope = `Path=/; Max-Age=${age}; Secure; SameSite=Lax${/(^|\.)znit\.io$/.test(host) ? '; Domain=znit.io' : ''}`;
  return reply(200, { user }, [
    `znit_session=${payload}.${sign(payload, key)}; HttpOnly; ${scope}`,
    // only the name, for the pages to show; it opens nothing
    `znit_user=${encodeURIComponent(user)}; ${scope}`,
  ]);
};

/** The session in the request's cookie: { user, id, start } when we signed it and it has not expired, or null. */
export const readSession = (req, key) => {
  const value = (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith('znit_session='))?.slice('znit_session='.length);
  const [payload, sig, extra] = (value || '').split('.');
  if (!payload || !sig || extra !== undefined) return null;
  const right = Buffer.from(sign(payload, key));
  const given = Buffer.from(sig);
  if (right.length !== given.length || !timingSafeEqual(right, given)) return null;
  const s = JSON.parse(Buffer.from(payload, 'base64url').toString());
  if (typeof s?.u !== 'string' || typeof s.exp !== 'number' || s.exp <= Date.now() / 1000) return null;
  // sessions from before they were recorded carry no start of their own
  const start = s.iat || (s.exp - HOURS * 3600) * 1000;
  return { user: s.u.toLowerCase(), id: s.id || String(start), start };
};

/** Who is asking, when their session still counts: { user, role, id, start }. Null when it was ended, or when they were
 *  deactivated or removed, or their password was reset, after it opened. */
export const authorise = async (req, store, key) => {
  const session = readSession(req, key);
  if (!session) return null;
  const person = await store.get(session.user, { type: 'json', consistency: 'strong' });
  if (!person && !listedNames().includes(session.user)) return null;
  if (person?.disabled || person?.removedAt || session.start < (person?.validFrom || 0)) return null;
  return { ...session, role: person?.role === 'admin' ? 'admin' : 'member' };
};
