import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';

// Sign-in for dashboard.znit.io. The password is checked here, on the server, and never reaches the page's code.
// A right one gets a signed cookie, valid on znit.io and its subdomains; the dashboard's edge function (tbot-dashboard,
// netlify/edge-functions/gate.js) checks it before it serves anything.
//
// Variables, set in Netlify, scope Functions:
//   DASHBOARD_USERS   one `user:salt:hash` per person, separated by spaces or commas (npm run access:user makes them)
//   SESSION_SECRET    at least 32 characters, the same value on both sites

const HOURS = 8;
const b64 = (v) => Buffer.from(v).toString('base64url');
const reply = (status, body, cookies = []) => {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  cookies.forEach((c) => headers.append('Set-Cookie', c));
  return new Response(JSON.stringify(body), { status, headers });
};

export const hash = (password, salt) => scryptSync(password.normalize('NFC'), salt, 32);

const findUser = (name) => {
  for (const row of (process.env.DASHBOARD_USERS || '').split(/[\s,]+/)) {
    const [user, salt, key] = row.split(':');
    if (salt && /^[0-9a-f]{64}$/.test(key || '') && user.toLowerCase() === name) return { user, salt, key };
  }
  return null;
};

export default async (req) => {
  const secret = process.env.SESSION_SECRET || '';
  if (secret.length < 32 || !process.env.DASHBOARD_USERS) {
    console.error('login: SESSION_SECRET or DASHBOARD_USERS is missing');
    return reply(503, { error: 'unavailable' });
  }
  // a form on another site cannot send JSON without asking first, so it cannot sign anyone in
  if (!(req.headers.get('content-type') || '').startsWith('application/json')) return reply(415, { error: 'json' });
  const body = await req.json().catch(() => null);
  const name = typeof body?.user === 'string' ? body.user.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!name || !password || name.length > 100 || password.length > 200) return reply(401, { error: 'invalid' });

  // an unknown user costs the same time as a wrong password, so the answer does not tell which one it was
  const found = findUser(name);
  const same = timingSafeEqual(hash(password, found?.salt || 'none'), Buffer.from(found?.key || '0'.repeat(64), 'hex'));
  if (!found || !same) return reply(401, { error: 'invalid' });

  const age = HOURS * 3600;
  const payload = b64(JSON.stringify({ u: found.user, exp: Math.floor(Date.now() / 1000) + age }));
  const signed = `${payload}.${createHmac('sha256', secret).update(payload).digest('base64url')}`;
  const host = new URL(req.url).hostname;
  const scope = `Path=/; Max-Age=${age}; Secure; SameSite=Lax${/(^|\.)znit\.io$/.test(host) ? '; Domain=znit.io' : ''}`;
  return reply(200, { user: found.user }, [
    `znit_session=${signed}; HttpOnly; ${scope}`,
    // only the name, for the pages to show; it opens nothing
    `znit_user=${encodeURIComponent(found.user)}; ${scope}`,
  ]);
};

export const config = {
  path: '/api/login',
  method: 'POST',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
