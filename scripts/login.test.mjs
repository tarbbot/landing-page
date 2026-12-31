// npm run test:login
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { beforeEach, test } from 'node:test';
import login, { hash } from '../netlify/functions/login.mjs';

const SECRET = 'test-secret-test-secret-test-secret!';
const post = (body, url = 'https://znit.io/api/login', type = 'application/json') =>
  login(new Request(url, { method: 'POST', headers: { 'Content-Type': type }, body: typeof body === 'string' ? body : JSON.stringify(body) }));

beforeEach(() => {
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

test('without its variables nobody gets in', async () => {
  for (const [k, v] of [['SESSION_SECRET', ''], ['SESSION_SECRET', 'short'], ['DASHBOARD_USERS', '']]) {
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
