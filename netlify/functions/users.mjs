import { getStore } from '@netlify/blobs';
import { STORE, initialPassword, isJson, isName, listedNames, record, reply, secret, update } from '../lib/access.mjs';
import { ACTIVITY, ended, logged, readActivity, readLog, whoIs } from '../lib/activity.mjs';

// The people who can open the dashboard, for administrators only. The dashboard reaches it through its own address
// (tbot-dashboard, netlify/edge-functions/users.js).
//   GET    everyone, their sessions, and what administrators did
//   POST   { action, user }: one of ACTIONS. A password it makes is in the answer, this one time.
const over = (r) => ({ ...r, validFrom: Date.now() });

// each gives the changed record, or the reason not to change it
const ACTIONS = {
  reset: async (r, by, password) => ({ ...over(r), ...(await record(password, true)), entered: entered(r), passwordAt: Date.now() }),
  disable: (r) => ({ ...over(r), disabled: true }),
  enable: (r) => ({ ...r, disabled: false }),
  remove: (r) => ({ ...over(r), removedAt: Date.now() }),
  restore: (r) => ({ ...r, removedAt: undefined }),
  promote: (r) => ({ ...r, role: 'admin' }),
  demote: (r) => ({ ...r, role: 'member' }),
  signout: (r) => over(r),
};
const ENDS = ['reset', 'disable', 'remove', 'signout'];

// has ever had a password of their own, which takes a sign-in
const entered = (r) => Boolean(r.entered || !r.first);

const everyone = async (store, activity) => {
  const { blobs } = await store.list();
  const names = [...new Set([...blobs.map((b) => b.key), ...listedNames()])].sort();
  return Promise.all(
    names.map(async (name) => {
      const [r, a] = await Promise.all([store.get(name, { type: 'json', consistency: 'strong' }), readActivity(activity, name)]);
      const p = r || {};
      // one by one: the hash and its salt stay here
      return {
        user: name,
        role: p.role === 'admin' ? 'admin' : 'member',
        disabled: Boolean(p.disabled),
        removedAt: p.removedAt || null,
        pending: Boolean(p.first),
        entered: entered(p) || a.sessions.length > 0,
        createdAt: p.createdAt || null,
        createdBy: p.createdBy || null,
        passwordAt: p.passwordAt || null,
        fails: a.fails || 0,
        failedAt: a.failedAt || null,
        count: a.count,
        sessions: a.sessions.map(({ id, ...s }) => s).reverse(),
      };
    })
  );
};

export const handle = async (req, store, activity) => {
  const key = secret();
  if (!key) return reply(503, { error: 'unavailable' });
  try {
    const who = await whoIs(req, store, activity, key);
    if (!who) return reply(401, { error: 'session' });
    if (who.role !== 'admin') return reply(403, { error: 'admin' });
    if (req.method === 'GET') return reply(200, { now: Date.now(), people: await everyone(store, activity), log: await readLog(activity) });

    if (!isJson(req)) return reply(415, { error: 'json' });
    const body = await req.json().catch(() => null);
    const user = typeof body?.user === 'string' ? body.user.trim().toLowerCase() : '';
    const action = body?.action;
    if (!isName(user)) return reply(422, { error: 'name' });
    const password = action === 'create' || action === 'reset' ? initialPassword() : undefined;

    if (action === 'create') {
      if (!/^[^@]+@[^@]+\.[^@]+$/.test(user)) return reply(422, { error: 'name' });
      const made = { ...(await record(password, true)), role: body.role === 'admin' ? 'admin' : 'member', createdAt: Date.now(), createdBy: who.user, passwordAt: Date.now() };
      const { modified } = listedNames().includes(user) ? { modified: false } : await store.setJSON(user, made, { onlyIfNew: true });
      if (!modified) return reply(409, { error: (await store.get(user, { type: 'json', consistency: 'strong' }))?.removedAt ? 'removed' : 'exists' });
    } else {
      if (!Object.hasOwn(ACTIONS, action)) return reply(422, { error: 'action' });
      // whoever acts stays an administrator with access, so there is always at least one
      if (user === who.user) return reply(409, { error: 'self' });
      let error;
      await update(store, user, (r) => {
        error = !r && !listedNames().includes(user) ? 'unknown' : r?.removedAt && action !== 'restore' ? 'removed' : undefined;
        return error ? null : ACTIONS[action](r || {}, who.user, password);
      });
      if (error) return reply(error === 'unknown' ? 404 : 409, { error });
      if (ENDS.includes(action)) await ended(activity, user, 'revoked');
    }
    await logged(activity, who.user, action, user);
    return reply(200, { user, password });
  } catch (error) {
    console.error('users:', error.message);
    return reply(503, { error: 'unavailable' });
  }
};

export default (req) => handle(req, getStore({ name: STORE, consistency: 'strong' }), getStore({ name: ACTIVITY, consistency: 'strong' }));

export const config = {
  path: '/api/users',
  method: ['GET', 'POST'],
};
