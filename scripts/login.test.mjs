// npm run test:login
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { beforeEach, test } from 'node:test';
import { hash, record } from '../netlify/lib/access.mjs';
import { handle as login } from '../netlify/functions/login.mjs';
import { handle as setPassword } from '../netlify/functions/password.mjs';

const SECRET = 'test-secret-test-secret-test-secret!';
const request = (body, url, type) =>
  new Request(url, { method: 'POST', headers: { 'Content-Type': type }, body: typeof body === 'string' ? body : JSON.stringify(body) });

// Netlify Blobs, as far as the functions use it
let kept;
let n = 0;
const store = {
  getWithMetadata: async (k) => (kept.has(k) ? { data: JSON.parse(kept.get(k).text), etag: kept.get(k).etag } : null),
  setJSON: async (k, v, { onlyIfMatch }) => {
    if (kept.get(k)?.etag !== onlyIfMatch) return { modified: false };
    kept.set(k, { text: JSON.stringify(v), etag: `e${++n}` });
    return { modified: true };
  },
};
const post = (body, url = 'https://znit.io/api/login', type = 'application/json') => login(request(body, url, type), store);
const change = (body, type = 'application/json') => setPassword(request(body, 'https://znit.io/api/password', type), store);
const INITIAL = 'abcd-efgh-jkmn-pqrs';
const OWN = 'only i know this';

beforeEach(async () => {
  kept = new Map([['new@znit.io', { text: JSON.stringify(await record(INITIAL, true)), etag: 'e0' }]]);
  process.env.SESSION_SECRET = SECRET;
  process.env.DASHBOARD_USERS = `Ana:aa11:${hash('correct horse 1', 'aa11').toString('hex')}, bob:bb22:${hash('another pass 2', 'bb22').toString('hex')}`;
});

test('the right password gets a signed cookie for znit.io and its subdomains', async () => {
  const res = await post({ user: ' ANA ', password: 'correct horse 1' });
  assert.equal(res.status, 200);
  const [session, name] = res.headers.getSetCookie();
  for (const part of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Domain=znit.io', 'Max-Age=28800']) assert.ok(session.includes(part), part);
  assert.ok(name.startsWith('znit_user=Ana;') && !name.includes('HttpOnly'));
  const [payload, sig] = session.split(';')[0].slice('znit_session='.length).split('.');
  assert.equal(sig, createHmac('sha256', SECRET).update(payload).digest('base64url'));
  const { u, exp } = JSON.parse(Buffer.from(payload, 'base64url'));
  assert.equal(u, 'Ana');
  assert.ok(Math.abs(exp - Date.now() / 1000 - 28800) < 5);
});

test('every listed user gets in, only with their own password', async () => {
  assert.equal((await post({ user: 'bob', password: 'another pass 2' })).status, 200);
  assert.equal((await post({ user: 'bob', password: 'correct horse 1' })).status, 401);
});

test('wrong password, unknown user and odd bodies are refused alike, without cookies', async () => {
  for (const body of [{ user: 'ana', password: 'x' }, { user: 'eve', password: 'correct horse 1' }, { user: 'ana' }, { user: ['ana'], password: {} }, 'not json', 'null', { user: 'a', password: 'x'.repeat(5000) }]) {
    const res = await post(body);
    assert.equal(res.status, 401, JSON.stringify(body).slice(0, 60));
    assert.deepEqual(await res.json(), { error: 'invalid' });
    assert.equal(res.headers.getSetCookie().length, 0);
  }
});

test('a plain form post is refused', async () => {
  assert.equal((await post('user=ana&password=correct', undefined, 'application/x-www-form-urlencoded')).status, 415);
});

test('without the session secret nobody gets in', async () => {
  for (const [k, v] of [['SESSION_SECRET', ''], ['SESSION_SECRET', 'short']]) {
    const keep = process.env[k];
    process.env[k] = v;
    assert.equal((await post({ user: 'ana', password: 'correct horse 1' })).status, 503);
    process.env[k] = keep;
  }
  process.env.DASHBOARD_USERS = 'ana:aa11: ana ana::';
  assert.equal((await post({ user: 'ana', password: '' })).status, 401);
});

test('outside znit.io (previews) the cookie stays on its own host', async () => {
  for (const host of ['deploy-preview-1--x.netlify.app', 'evilznit.io']) {
    const res = await post({ user: 'ana', password: 'correct horse 1' }, `https://${host}/api/login`);
    assert.ok(!res.headers.getSetCookie()[0].includes('Domain='));
  }
});

test('the initial password opens no session, it only leads to choosing another', async () => {
  const res = await post({ user: 'New@znit.io', password: INITIAL });
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: 'change' });
  assert.equal(res.headers.getSetCookie().length, 0);
});

test('the chosen password signs in, and the initial one stops working', async () => {
  const res = await change({ user: ' NEW@znit.io', password: INITIAL, newPassword: OWN });
  assert.equal(res.status, 200);
  assert.ok(res.headers.getSetCookie()[0].startsWith('znit_session='));
  assert.equal((await post({ user: 'new@znit.io', password: OWN })).status, 200);
  assert.equal((await post({ user: 'new@znit.io', password: INITIAL })).status, 401);
  assert.equal((await change({ user: 'new@znit.io', password: INITIAL, newPassword: 'someone else now' })).status, 401);
  // only for a first sign-in: not even the right password changes it again
  assert.equal((await change({ user: 'new@znit.io', password: OWN, newPassword: 'someone else now' })).status, 401);
});

test('no password is kept, and equal passwords leave different records', async () => {
  await change({ user: 'new@znit.io', password: INITIAL, newPassword: OWN });
  const { text } = kept.get('new@znit.io');
  assert.deepEqual(Object.keys(JSON.parse(text)), ['salt', 'hash', 'first']);
  assert.ok(!text.includes(OWN) && !text.includes(INITIAL));
  assert.notEqual((await record(OWN, false)).hash, JSON.parse(text).hash);
});

test('a short, long, missing or unchanged new password is refused and changes nothing', async () => {
  for (const newPassword of ['short', 'x'.repeat(201), undefined, 12345678901234, INITIAL]) {
    assert.equal((await change({ user: 'new@znit.io', password: INITIAL, newPassword })).status, 422);
  }
  assert.equal((await post({ user: 'new@znit.io', password: INITIAL })).status, 403);
});

test('a new password is not taken from whoever lacks the initial one', async () => {
  for (const [user, password] of [['new@znit.io', 'wrong wrong wrong'], ['eve@znit.io', INITIAL], ['ana', 'correct horse 1']]) {
    const res = await change({ user, password, newPassword: OWN });
    assert.equal(res.status, 401);
    assert.equal(res.headers.getSetCookie().length, 0);
  }
  assert.equal((await change('user=new', 'application/x-www-form-urlencoded')).status, 415);
});

test('of two first sign-ins at once only one sets the password', async () => {
  const both = await Promise.all(['first of the two', 'second of the two'].map((newPassword) => change({ user: 'new@znit.io', password: INITIAL, newPassword })));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 401]);
});

test('when the store does not answer nobody gets in', async () => {
  const down = { getWithMetadata: async () => { throw new Error('down'); } };
  assert.equal((await login(request({ user: 'ana', password: 'correct horse 1' }, 'https://znit.io/api/login', 'application/json'), down)).status, 503);
});
