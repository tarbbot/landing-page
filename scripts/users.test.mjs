// npm run test:login
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { beforeEach, mock, test } from 'node:test';
import { fakeStore } from './blobs.fake.mjs';
import { hash, record } from '../netlify/lib/access.mjs';
import { device } from '../netlify/lib/activity.mjs';
import { handle as login } from '../netlify/functions/login.mjs';
import { handle as setPassword } from '../netlify/functions/password.mjs';
import { handle as session } from '../netlify/functions/session.mjs';
import { handle as me } from '../netlify/functions/me.mjs';
import { handle as users } from '../netlify/functions/users.mjs';

const SECRET = 'test-secret-test-secret-test-secret!';
const MIN = 60_000;
const boss = 'boss@znit.io';
const ana = 'ana@znit.io';
const PASS = { [boss]: 'the boss knows it', [ana]: 'only ana knows it' };
const records = { [boss]: { ...(await record(PASS[boss], false)), role: 'admin' }, [ana]: await record(PASS[ana], false) };
let store, activity;

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  store = fakeStore(records);
  activity = fakeStore();
  process.env.SESSION_SECRET = SECRET;
  process.env.DASHBOARD_USERS = `old:aa11:${hash('from before 123', 'aa11').toString('hex')}`;
});

const json = { 'content-type': 'application/json' };
const enter = (user, password = PASS[user]) => login(new Request('https://znit.io/api/login', { method: 'POST', headers: { ...json, 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Chrome/130 Safari/537' }, body: JSON.stringify({ user, password }) }), store, activity, (w) => w());
const cookieOf = (res) => res.headers.getSetCookie()[0].split(';')[0];
const signIn = async (user, password) => cookieOf(await enter(user, password));
const ask = async (cookie, method = 'GET') => {
  const res = await session(new Request('https://znit.io/api/session', { method, headers: { cookie } }), store, activity);
  return [res.status, await res.json()];
};
const act = async (cookie, body, headers = json) => {
  const res = await users(new Request('https://znit.io/api/users', { method: 'POST', headers: { ...headers, cookie }, body: JSON.stringify(body) }), store, activity);
  return [res.status, await res.json()];
};
const list = async (cookie) => {
  const res = await users(new Request('https://znit.io/api/users', { headers: { cookie } }), store, activity);
  return { status: res.status, text: await res.clone().text(), ...(await res.json()) };
};
const mine = async (cookie, body, headers = json) => {
  const res = await me(new Request('https://znit.io/api/me', body ? { method: 'POST', headers: { ...headers, cookie }, body: JSON.stringify(body) } : { headers: { cookie } }), store, activity);
  return [res.status, await res.json()];
};
const person = async (cookie, name) => (await list(cookie)).people.find((p) => p.user === name);

test('a session says whose it is and with which role', async () => {
  assert.deepEqual(await ask(await signIn(boss)), [200, { user: boss, role: 'admin' }]);
  assert.deepEqual(await ask(await signIn(ana)), [200, { user: ana, role: 'member' }]);
  assert.equal((await ask(''))[0], 401);
});

test('only an administrator sees or changes people', async () => {
  const cookie = await signIn(ana);
  assert.equal((await list(cookie)).status, 403);
  assert.equal((await list('')).status, 401);
  for (const body of [{ action: 'promote', user: ana }, { action: 'create', user: 'x@znit.io' }, { action: 'reset', user: boss }]) assert.equal((await act(cookie, body))[0], 403);
  assert.deepEqual(await store.get(ana), records[ana]);
});

test('a cookie with another signature, or that says admin by itself, is worth nothing', async () => {
  const payload = Buffer.from(JSON.stringify({ u: boss, role: 'admin', iat: Date.now(), exp: Date.now() / 1000 + 99 })).toString('base64url');
  assert.equal((await list(`znit_session=${payload}.${createHmac('sha256', 'x'.repeat(40)).update(payload).digest('base64url')}`)).status, 401);
});

test('the list carries no hash, and says who never signed in', async () => {
  const cookie = await signIn(boss);
  await act(cookie, { action: 'create', user: 'New@znit.io' });
  const all = await list(cookie);
  for (const r of Object.values(records)) assert.ok(!all.text.includes(r.hash) && !all.text.includes(r.salt));
  assert.deepEqual(all.people.map((p) => p.user), [ana, boss, 'new@znit.io', 'old']);
  const [a, b, n] = all.people;
  assert.deepEqual([a.entered, a.sessions.length], [true, 0]); // has a password of their own, from before sessions were recorded
  assert.deepEqual([b.entered, b.sessions.length, b.sessions[0].device], [true, 1, 'Chrome, macOS']);
  assert.deepEqual([n.entered, n.pending, n.role, n.createdBy], [false, true, 'member', boss]);
});

test('from sign-in to sign-out: how long, and how much of it in use', async () => {
  const cookie = await signIn(ana);
  for (let i = 0; i < 3; i++) (mock.timers.tick(MIN), await ask(cookie));
  mock.timers.tick(60 * MIN); // the tab was left behind
  await ask(cookie);
  mock.timers.tick(MIN);
  assert.equal((await ask(cookie, 'DELETE'))[0], 200);
  const [s] = (await person(await signIn(boss), ana)).sessions;
  assert.deepEqual([(s.end - s.start) / MIN, s.active / MIN, s.how], [64, 4, 'logout']);
  assert.equal((await ask(cookie))[0], 401); // a copy of the cookie is over too
});

test('deactivating ends the open session and refuses the password, until activated again', async () => {
  const cookie = await signIn(ana);
  const admin = await signIn(boss);
  mock.timers.tick(MIN);
  assert.equal((await act(admin, { action: 'disable', user: ana }))[0], 200);
  assert.equal((await ask(cookie))[0], 401);
  assert.equal((await enter(ana)).status, 423);
  assert.equal((await enter(ana, 'wrong')).status, 401);
  assert.equal((await person(admin, ana)).sessions[0].how, 'revoked');
  await act(admin, { action: 'enable', user: ana });
  assert.equal((await ask(cookie))[0], 401); // the old session does not come back
  assert.equal((await ask(await signIn(ana)))[0], 200);
});

test('an administrator ends only what was still open, and it lasted until it was last used', async () => {
  await signIn(ana);
  mock.timers.tick(9 * 60 * MIN); // expired by itself
  const cookie = await signIn(ana);
  mock.timers.tick(MIN);
  await ask(cookie);
  mock.timers.tick(30 * MIN);
  const admin = await signIn(boss);
  await act(admin, { action: 'signout', user: ana });
  const [open, expired] = (await person(admin, ana)).sessions;
  assert.deepEqual([open.how, (open.end - open.start) / MIN, expired.how], ['revoked', 1, undefined]);
});

test('a reset gives a random password that only leads to choosing another', async () => {
  const cookie = await signIn(ana);
  const admin = await signIn(boss);
  mock.timers.tick(MIN);
  const [, { password }] = await act(admin, { action: 'reset', user: ana });
  assert.match(password, /^(\w{4}-){3}\w{4}$/);
  assert.equal((await ask(cookie))[0], 401);
  assert.equal((await enter(ana)).status, 401);
  assert.equal((await enter(ana, password)).status, 403);
  const p = await person(admin, ana);
  assert.deepEqual([p.pending, p.entered], [true, true]);
  const change = await setPassword(new Request('https://znit.io/api/password', { method: 'POST', headers: json, body: JSON.stringify({ user: ana, password, newPassword: 'ana chose another' }) }), store, activity);
  assert.equal((await ask(cookieOf(change)))[0], 200);
  assert.equal((await enter(ana, 'ana chose another')).status, 200);
  assert.ok(!JSON.stringify([...store.kept, ...activity.kept]).includes(password));
});

test('a removed person is refused like an unknown one, and can be restored', async () => {
  const cookie = await signIn(ana);
  const admin = await signIn(boss);
  mock.timers.tick(MIN);
  await act(admin, { action: 'remove', user: ana });
  assert.equal((await ask(cookie))[0], 401);
  assert.equal((await enter(ana)).status, 401);
  assert.ok((await person(admin, ana)).removedAt);
  assert.deepEqual(await act(admin, { action: 'create', user: ana }), [409, { error: 'removed' }]);
  assert.deepEqual(await act(admin, { action: 'reset', user: ana }), [409, { error: 'removed' }]);
  await act(admin, { action: 'restore', user: ana });
  assert.equal((await enter(ana)).status, 200);
});

test('an administrator cannot shut themselves out', async () => {
  const admin = await signIn(boss);
  for (const action of ['disable', 'remove', 'demote', 'reset', 'signout']) assert.deepEqual(await act(admin, { action, user: boss }), [409, { error: 'self' }]);
});

test('a role counts from the next request on', async () => {
  const [cookie, admin] = [await signIn(ana), await signIn(boss)];
  await act(admin, { action: 'promote', user: ana });
  assert.equal((await list(cookie)).status, 200);
  await act(cookie, { action: 'demote', user: boss });
  assert.equal((await list(admin)).status, 403);
});

test('people from DASHBOARD_USERS can be managed as well', async () => {
  const admin = await signIn(boss);
  const cookie = await signIn('old', 'from before 123');
  assert.deepEqual(await ask(cookie), [200, { user: 'old', role: 'member' }]);
  mock.timers.tick(MIN);
  await act(admin, { action: 'disable', user: 'old' });
  assert.equal((await ask(cookie))[0], 401);
  assert.equal((await enter('old', 'from before 123')).status, 423);
  await act(admin, { action: 'enable', user: 'old' });
  assert.equal((await enter('old', 'from before 123')).status, 200);
  const [, { password }] = await act(admin, { action: 'reset', user: 'old' });
  assert.equal((await enter('old', 'from before 123')).status, 401);
  assert.equal((await enter('old', password)).status, 403);
  await act(admin, { action: 'remove', user: 'old' });
  assert.equal((await enter('old', 'from before 123')).status, 401);
});

test('odd requests change nothing', async () => {
  const admin = await signIn(boss);
  assert.equal((await act(admin, { action: 'toString', user: ana }))[0], 422);
  assert.equal((await act(admin, { action: 'disable', user: 'nobody@znit.io' }))[0], 404);
  assert.equal((await act(admin, { action: 'create', user: 'not an e-mail' }))[0], 422);
  assert.equal((await act(admin, { action: 'create', user: 'noat' }))[0], 422);
  assert.equal((await act(admin, { action: 'create', user: 'old' }))[0], 422);
  assert.equal((await act(admin, { action: 'create', user: ana }))[0], 409);
  assert.equal((await act(admin, { action: 'disable', user: ana }, { 'content-type': 'text/plain' }))[0], 415);
  assert.deepEqual(await store.get(ana), records[ana]);
  assert.deepEqual((await list(admin)).log, []);
});

test('failed tries are counted for who exists, and the log says who did what', async () => {
  await enter(ana, 'wrong');
  await enter(ana, 'wrong');
  await enter('nobody@znit.io', 'wrong');
  const admin = await signIn(boss);
  assert.equal((await person(admin, ana)).fails, 2);
  assert.ok(!activity.kept.has('nobody@znit.io'));
  await signIn(ana);
  assert.equal((await person(admin, ana)).fails, 0);
  await act(admin, { action: 'signout', user: ana });
  assert.deepEqual((await list(admin)).log, [{ at: Date.now(), by: boss, action: 'signout', user: ana }]);
});

test('a session from before this was recorded goes on, and is noted', async () => {
  const exp = Math.floor(Date.now() / 1000) + 7 * 3600;
  const payload = Buffer.from(JSON.stringify({ u: ana, exp })).toString('base64url');
  const cookie = `znit_session=${payload}.${createHmac('sha256', SECRET).update(payload).digest('base64url')}`;
  assert.equal((await ask(cookie))[0], 200);
  const [s] = (await person(await signIn(boss), ana)).sessions;
  assert.equal(s.start, (exp - 8 * 3600) * 1000);
});

test('the device is told by name only', () => {
  assert.equal(device('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Version/17 Mobile Safari/604'), 'Safari, iPhone');
  assert.equal(device('Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537 Edg/130'), 'Edge, Windows');
  assert.equal(device(null), null);
});

test('each one sees only their own account, and which session is this one', async () => {
  const first = await signIn(ana);
  mock.timers.tick(MIN);
  const second = await signIn(ana);
  const [status, a] = await mine(second);
  assert.deepEqual([status, a.user, a.role, a.sessions.map((s) => s.here)], [200, ana, 'member', [true, false]]);
  assert.ok(!JSON.stringify(a).includes(records[ana].hash) && !('id' in a.sessions[0]));
  assert.equal((await mine(''))[0], 401);
  await ask(first, 'DELETE');
  assert.equal((await mine(first))[0], 401);
});

test('someone changes their own password: the current one is asked, and the other devices leave', async () => {
  const other = await signIn(ana);
  const cookie = await signIn(ana);
  const change = (password, newPassword) => mine(cookie, { action: 'password', password, newPassword });
  assert.deepEqual(await change('wrong', 'ana chose another'), [403, { error: 'wrong' }]);
  assert.deepEqual(await change(PASS[ana], 'short'), [422, { error: 'weak' }]);
  assert.deepEqual(await change(PASS[ana], PASS[ana]), [422, { error: 'weak' }]);
  assert.equal((await ask(other))[0], 200);
  assert.equal((await change(PASS[ana], 'ana chose another'))[0], 200);
  assert.deepEqual([(await ask(cookie))[0], (await ask(other))[0]], [200, 401]);
  assert.deepEqual([(await enter(ana)).status, (await enter(ana, 'ana chose another')).status], [401, 200]);
});

test('the role stays when the password changes', async () => {
  const admin = await signIn(boss);
  await mine(admin, { action: 'password', password: PASS[boss], newPassword: 'the boss has another' });
  assert.equal((await list(admin)).status, 200);
});

test('after ten wrong tries the current password is not checked for a while', async () => {
  const cookie = await signIn(ana);
  const change = (password) => mine(cookie, { action: 'password', password, newPassword: 'ana chose another' });
  for (let i = 0; i < 10; i++) await change('wrong');
  assert.deepEqual(await change(PASS[ana]), [429, { error: 'tooMany' }]);
  mock.timers.tick(16 * MIN);
  assert.equal((await change(PASS[ana]))[0], 200);
});

test('leaving the other devices keeps this one', async () => {
  const other = await signIn(ana);
  const cookie = await signIn(ana);
  assert.equal((await mine(cookie, { action: 'signout' }, { 'content-type': 'text/plain' }))[0], 415);
  assert.equal((await mine(cookie, { action: 'promote' }))[0], 422);
  assert.equal((await mine(cookie, { action: 'signout' }))[0], 200);
  assert.deepEqual([(await ask(cookie))[0], (await ask(other))[0]], [200, 401]);
  assert.equal((await mine(cookie))[1].sessions[1].how, 'self');
});

test('an administrator who signed out cannot be impersonated with the old cookie', async () => {
  const admin = await signIn(boss);
  await ask(admin, 'DELETE');
  assert.equal((await list(admin)).status, 401);
});
