import { getStore } from '@netlify/blobs';
import { STORE, check, goodPassword, isJson, record, reply, secret } from '../lib/access.mjs';
import { ACTIVITY, ended, failed, readActivity, whoIs } from '../lib/activity.mjs';

// What each person can see and change of their own access (tbot-dashboard, Meu Perfil):
//   GET    who they are and their sessions
//   POST   { action: 'password', password, newPassword }   also ends their other sessions
//          { action: 'signout' }                            only ends the others
const TRIES = 10; // wrong passwords in a row, after which it waits
const WAIT = 15 * 60_000;

export const handle = async (req, store, activity) => {
  const key = secret();
  if (!key) return reply(503, { error: 'unavailable' });
  try {
    const who = await whoIs(req, store, activity, key);
    if (!who) return reply(401, { error: 'session' });
    const { user, role, id: here } = who;
    const a = await readActivity(activity, user);

    if (req.method === 'GET') {
      const r = (await store.get(user, { type: 'json', consistency: 'strong' })) || {};
      return reply(200, { now: Date.now(), user, role, createdAt: r.createdAt || null, passwordAt: r.passwordAt || null, sessions: a.sessions.map(({ id, ...s }) => ({ ...s, here: id === here })).reverse() });
    }

    if (!isJson(req)) return reply(415, { error: 'json' });
    const body = await req.json().catch(() => null);
    if (body?.action === 'password') {
      if (a.fails >= TRIES && Date.now() - a.failedAt < WAIT) return reply(429, { error: 'tooMany' });
      const { password, newPassword } = body;
      if (typeof password !== 'string' || typeof newPassword !== 'string' || password.length > 200) return reply(422, { error: 'weak' });
      const found = await check(store, user, password);
      if (!found) {
        await failed(activity, user);
        return reply(403, { error: 'wrong' });
      }
      if (!goodPassword(newPassword, password)) return reply(422, { error: 'weak' });
      // only over the record just checked, so a reset by an administrator at the same time is not undone
      const { modified } = await store.setJSON(user, { ...found.record, ...(await record(newPassword, false)), passwordAt: Date.now() }, found.etag ? { onlyIfMatch: found.etag } : { onlyIfNew: true });
      if (!modified) return reply(409, { error: 'changed' });
    } else if (body?.action !== 'signout') return reply(422, { error: 'action' });
    await ended(activity, user, 'self', { except: here });
    return reply(200, {});
  } catch (error) {
    console.error('me:', error.message);
    return reply(503, { error: 'unavailable' });
  }
};

export default (req) => handle(req, getStore({ name: STORE, consistency: 'strong' }), getStore({ name: ACTIVITY, consistency: 'strong' }));

export const config = { path: '/api/me', method: ['GET', 'POST'] };
