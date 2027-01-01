// What people did, for the administrators to see. Kept in its own Netlify Blobs store, apart from the passwords:
//   <e-mail>  { sessions: [{ id, start, seen, active, end, how, device }], count, fails, failedAt }
//   #log      { rows: [{ at, by, action, user }] }
// `seen` is the last sign of use and `active` the time (ms) the dashboard was in front of the person. `end` exists only
// when the session was ended, by leaving ('logout'), by an administrator ('revoked') or by the person from another
// device ('self'); closing the tab leaves none.
import { randomUUID } from 'node:crypto';
import { HOURS, authorise, update } from './access.mjs';

export const ACTIVITY = 'dashboard-activity';
const LOG = '#log'; // no e-mail starts like this
const KEEP = 200;
const TOUCH = 30_000; // one write in so long is enough
const GAP = 150_000; // the page calls every minute while it is in view: longer than this, nobody was there

const empty = (a) => ({ sessions: [], count: 0, ...a });

/** "Chrome, macOS": enough to recognise one's own, and nothing that identifies a machine. */
export const device = (agent) => {
  const a = agent || '';
  const of = (rows) => rows.find(([, re]) => re.test(a))?.[0];
  const browser = of([['Edge', /Edg/], ['Opera', /OPR\//], ['Samsung Internet', /SamsungBrowser/], ['Firefox', /Firefox|FxiOS/], ['Chrome', /Chrome|CriOS/], ['Safari', /Safari/]]);
  const system = of([['iPhone', /iPhone/], ['iPad', /iPad/], ['Android', /Android/], ['Windows', /Windows/], ['macOS', /Mac OS X/], ['Linux', /Linux/]]);
  return [browser, system].filter(Boolean).join(', ') || null;
};

export const started = async (store, user, agent) => {
  const now = Date.now();
  const session = { id: randomUUID(), start: now, seen: now, active: 0, device: device(agent) };
  await update(store, user, (a) => {
    const was = empty(a);
    return { ...was, sessions: [...was.sessions, session].slice(-KEEP), count: was.count + 1, fails: 0 };
  });
  return session;
};

export const failed = (store, user) => update(store, user, (a) => ({ ...empty(a), fails: (a?.fails || 0) + 1, failedAt: Date.now() }));

/** Notes that the session is in use. False when it had already ended. */
export const touched = async (store, { user, id, start }, agent) => {
  let open = true;
  await update(store, user, (a) => {
    const was = empty(a);
    const now = Date.now();
    const s = was.sessions.find((x) => x.id === id);
    if (s?.end) {
      open = false;
      return null;
    }
    // one from before sessions were recorded, or whose record failed at the login
    if (!s) return { ...was, sessions: [...was.sessions, { id, start, seen: now, active: 0, device: device(agent) }].slice(-KEEP), count: was.count + 1 };
    const gap = now - s.seen;
    if (gap < TOUCH) return null;
    return { ...was, sessions: was.sessions.map((x) => (x === s ? { ...s, seen: now, active: s.active + (gap <= GAP ? gap : 0) } : x)) };
  });
  return open;
};

/** Ends one session, or with no id every one that could still be used. One ended from elsewhere lasted
 *  until it was last used; those that expired on their own, and the one in `except`, are left as they are. */
export const ended = (store, user, how, { id, except } = {}) =>
  update(store, user, (a) => {
    const now = Date.now();
    const hit = (s) => !s.end && s.id !== except && (id ? s.id === id : s.start > now - HOURS * 3600_000);
    if (!a?.sessions?.some(hit)) return null;
    return { ...a, sessions: a.sessions.map((s) => (hit(s) ? { ...s, end: how === 'logout' ? now : s.seen, how, active: s.active + (how === 'logout' && now - s.seen <= GAP ? now - s.seen : 0) } : s)) };
  });

/** As `authorise`, and the session was not ended either. For what changes something or tells about people. */
export const whoIs = async (req, store, activity, key) => {
  const who = await authorise(req, store, key);
  return who && !(await readActivity(activity, who.user)).sessions.find((s) => s.id === who.id)?.end ? who : null;
};

export const logged = (store, by, action, user) => update(store, LOG, (l) => ({ rows: [{ at: Date.now(), by, action, user }, ...(l?.rows || [])].slice(0, KEEP) }));
export const readLog = async (store) => (await store.get(LOG, { type: 'json', consistency: 'strong' }))?.rows || [];
export const readActivity = async (store, user) => empty(await store.get(user, { type: 'json', consistency: 'strong' }));
