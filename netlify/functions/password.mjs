import { getStore } from '@netlify/blobs';
import { STORE, check, goodPassword, isJson, openSession, readBody, record, reply, secret } from '../lib/access.mjs';

// First sign-in: the initial password is traded for one that only its owner knows, and the session opens.
export const handle = async (req, store) => {
  const key = secret();
  if (!key) return reply(503, { error: 'unavailable' });
  if (!isJson(req)) return reply(415, { error: 'json' });
  const body = await readBody(req);
  if (!body) return reply(401, { error: 'invalid' });
  try {
    const found = await check(store, body.name, body.password);
    if (!found?.first) return reply(401, { error: 'invalid' });
    if (!goodPassword(body.next, body.password)) return reply(422, { error: 'weak' });
    // written only over the record just checked: of two attempts at once, one wins and the other is told
    const { modified } = await store.setJSON(body.name, await record(body.next, false), { onlyIfMatch: found.etag });
    if (!modified) return reply(401, { error: 'invalid' });
    return openSession(req, found.user, key);
  } catch (error) {
    console.error('password:', error.message);
    return reply(503, { error: 'unavailable' });
  }
};

export default (req) => handle(req, getStore(STORE));

export const config = {
  path: '/api/password',
  method: 'POST',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
