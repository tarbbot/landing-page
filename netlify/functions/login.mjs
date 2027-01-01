import { getStore } from '@netlify/blobs';
import { STORE, check, isJson, openSession, readBody, reply, secret } from '../lib/access.mjs';
import { ACTIVITY, failed, started } from '../lib/activity.mjs';

// Sign-in for dashboard.znit.io. The password is checked here, on the server, and never reaches the page's code.
//
// Variables, set in Netlify:
//   SESSION_SECRET    at least 32 characters, the same value on both sites
//   DASHBOARD_USERS   optional: people from before the store, `user:salt:hash` each
//
// `later` does something after the answer went out.
export const handle = async (req, store, activity, later) => {
  const key = secret();
  if (!key) return reply(503, { error: 'unavailable' });
  if (!isJson(req)) return reply(415, { error: 'json' });
  const body = await readBody(req);
  if (!body) return reply(401, { error: 'invalid' });
  try {
    const found = await check(store, body.name, body.password);
    if (!found) {
      // after the answer, or its delay would tell that the user exists
      later(async () => (await store.get(body.name, { type: 'json' })) && failed(activity, body.name));
      return reply(401, { error: 'invalid' });
    }
    if (found.disabled) return reply(423, { error: 'disabled' });
    if (found.first) return reply(403, { error: 'change' }); // right, but only good for /api/password
    return openSession(req, { user: found.user, ...(await started(activity, found.user, req.headers.get('user-agent'))) }, key);
  } catch (error) {
    console.error('login:', error.message);
    return reply(503, { error: 'unavailable' });
  }
};

export default (req, context) =>
  handle(req, getStore({ name: STORE, consistency: 'strong' }), getStore({ name: ACTIVITY, consistency: 'strong' }), (work) => context.waitUntil(work().catch((error) => console.error('login:', error.message))));

export const config = {
  path: '/api/login',
  method: 'POST',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
