// Who can open the dashboard, and the session they get. Shared by /api/login, /api/password and scripts/access-user.mjs.
//
// People live in the Netlify Blobs store below, one record each, under their lowercase e-mail:
//   { salt, hash, first }
// The hash is one-way (scrypt, its own random salt): nobody who reads the record can get the password back.
// `first` marks a password someone else chose: it only serves to set a new one, it never opens a session.
import { createHmac, randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

export const STORE = 'dashboard-users';
export const MIN_PASSWORD = 12;
const MAX_PASSWORD = 200;
const HOURS = 8;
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

// The person's record when the password is right, null otherwise. An unknown user costs the same time as a wrong
// password, so the answer does not tell which one it was.
export const check = async (store, name, password) => {
  const kept = await store.getWithMetadata(name, { type: 'json', consistency: 'strong' });
  const user = kept?.data;
  const right = same(await slowHash(password.normalize('NFC'), user?.salt || 'none', 32, COST), user?.hash);
  return user && right ? { user: name, first: user.first, etag: kept.etag } : null;
};

// The people from before the store: `user:salt:hash` entries in DASHBOARD_USERS.
export const hash = (password, salt) => scryptSync(password.normalize('NFC'), salt, 32);
export const checkListed = (name, password) => {
  for (const row of (process.env.DASHBOARD_USERS || '').split(/[\s,]+/)) {
    const [user, salt, key] = row.split(':');
    if (salt && /^[0-9a-f]{64}$/.test(key || '') && user.toLowerCase() === name) return same(hash(password, salt), key) ? { user } : null;
  }
  return null;
};

const b64 = (v) => Buffer.from(v).toString('base64url');

// A signed cookie, valid on znit.io and its subdomains; the dashboard's edge function (tbot-dashboard,
// netlify/edge-functions/gate.js) checks it before it serves anything.
export const openSession = (req, user, key) => {
  const age = HOURS * 3600;
  const payload = b64(JSON.stringify({ u: user, exp: Math.floor(Date.now() / 1000) + age }));
  const signed = `${payload}.${createHmac('sha256', key).update(payload).digest('base64url')}`;
  const host = new URL(req.url).hostname;
  const scope = `Path=/; Max-Age=${age}; Secure; SameSite=Lax${/(^|\.)znit\.io$/.test(host) ? '; Domain=znit.io' : ''}`;
  return reply(200, { user }, [
    `znit_session=${signed}; HttpOnly; ${scope}`,
    // only the name, for the pages to show; it opens nothing
    `znit_user=${encodeURIComponent(user)}; ${scope}`,
  ]);
};
