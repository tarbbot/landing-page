import { getStore } from '@netlify/blobs';
import { STORE, authorise, readSession, reply, secret } from '../lib/access.mjs';
import { ACTIVITY, ended, touched } from '../lib/activity.mjs';

// What the dashboard asks about the session in the visitor's cookie:
//   GET      does it still count, and whose is it? Also notes that it is in use.
//   DELETE   the person is leaving
export const handle = async (req, store, activity) => {
  const key = secret();
  if (!key) return reply(503, { error: 'unavailable' });
  try {
    if (req.method === 'DELETE') {
      const session = readSession(req, key);
      if (session) await ended(activity, session.user, 'logout', { id: session.id });
      return reply(200, {});
    }
    const who = await authorise(req, store, key);
    if (!who || !(await touched(activity, who, req.headers.get('user-agent')))) return reply(401, { error: 'session' });
    return reply(200, { user: who.user, role: who.role });
  } catch (error) {
    console.error('session:', error.message);
    return reply(503, { error: 'unavailable' });
  }
};

export default (req) => handle(req, getStore({ name: STORE, consistency: 'strong' }), getStore({ name: ACTIVITY, consistency: 'strong' }));

export const config = { path: '/api/session', method: ['GET', 'DELETE'] };
