import * as THREE from 'three';

// The film's chapters: one camera stop each. Ids double as scroll targets for the header menu.
export const STOPS = [
  'top',
  'manifesto',
  'strategies',
  'strategy-2',
  'strategy-3',
  'strategy-4',
  'simulator',
  'venues',
  'process',
  'why',
  'start',
] as const;
export type StopId = (typeof STOPS)[number];
export const N_STOPS = STOPS.length;
// The header menu and the `znit:section` event speak in sections, not stops.
export const sectionOf = (id: string) => (id.startsWith('strategy') ? 'strategies' : id);

export const FOV = 40;
// Where the camera crosses the event horizon, between the manifesto (1) and the first strategy (2).
export const HORIZON_T = 1.46;
export const RING_FIRST = 2;
export const RING_LAST = 5;

export interface Node {
  t: number;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}

export interface Layout {
  W: number;
  H: number;
  S: number; // one screen height, the unit every distance is measured in
  D1: number; // camera distance at which 1 world unit is 1 CSS pixel
  narrow: boolean;
  stops: { look: THREE.Vector3; quat: THREE.Quaternion; cam: THREE.Vector3 }[];
  nodes: Node[];
  galaxy: { center: THREE.Vector3; rot: THREE.Matrix3; radius: number };
  hole: { center: THREE.Vector3; radius: number; rot: THREE.Matrix3 };
  ring: { center: THREE.Vector3; R: number };
  zmark: { center: THREE.Vector3; half: number; rot: THREE.Matrix3 };
  cloud: { center: THREE.Vector3; half: THREE.Vector3 };
  rain: { center: THREE.Vector3; radius: number; height: number }[];
  // where each chapter's 3D instrument sits: beside its panel, a little behind it
  slots: Record<number, { center: THREE.Vector3; quat: THREE.Quaternion; scale: number }>;
}

const quatOf = (yaw: number, pitch = 0, roll = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
const fwdOf = (q: THREE.Quaternion) => new THREE.Vector3(0, 0, -1).applyQuaternion(q);
const rotOf = (x: number, y: number, z: number) => new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, 'XYZ')));

// World unit = 1 CSS pixel, so a DOM panel placed at a stop is exactly a screen when the camera rests there.
export const makeLayout = (W: number, H: number): Layout => {
  const S = H;
  const narrow = W / H < 0.9 || W <= 900;
  const D1 = H / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  const hole = v(narrow ? 0 : 0.27 * W, (narrow ? -0.3 : -0.12) * S, -6 * S);
  const ring = v(hole.x, hole.y, hole.z - 5.6 * S);
  const R = D1 + 0.55 * S;
  const stopDefs: { look: THREE.Vector3; quat: THREE.Quaternion }[] = [];
  // 0 hero
  stopDefs.push({ look: v(0, 0, 0), quat: quatOf(0) });
  // 1 manifesto, in front of the hole, looking slightly down onto its disk
  stopDefs.push({ look: v(0, -0.05 * S, hole.z + 1.35 * S), quat: quatOf(0, -0.05) });
  // 2..5 the strategy ring: the camera stands near the centre and turns a quarter per strategy
  for (let k = 0; k < 4; k++) {
    const q = quatOf(-k * (Math.PI / 2));
    stopDefs.push({ look: ring.clone().addScaledVector(fwdOf(q), R), quat: q });
  }
  // 6 simulator: up on a deck above the ring, finishing the turn
  const q6 = quatOf(-2 * Math.PI);
  const look6 = ring.clone().add(v(0, 2.3 * S, -R));
  stopDefs.push({ look: look6, quat: q6 });
  // 7 venues: a lateral dolly along the deck
  stopDefs.push({ look: look6.clone().add(v(1.18 * W, 0, 0)), quat: q6 });
  // 8 process: a turn and a drop
  const look8 = look6.clone().add(v(1.18 * W + 0.55 * W, -0.45 * S, -2.6 * S));
  stopDefs.push({ look: look8, quat: quatOf(0.42, 0.04) });
  // 9 why
  const look9 = look8.clone().add(v(-1.25 * W, 0.55 * S, -2.4 * S));
  stopDefs.push({ look: look9, quat: quatOf(-0.38, -0.03) });
  // 10 start: the Z gathers behind the call to action
  const look10 = look9.clone().add(v(0.35 * W, 0.15 * S, -3.1 * S));
  stopDefs.push({ look: look10, quat: quatOf(0) });

  const stops = stopDefs.map((s) => ({ ...s, cam: s.look.clone().addScaledVector(fwdOf(s.quat), -D1) }));

  // camera path: the stops, an intro shot before the hero, and the crossing through the hole
  const nodes: Node[] = [];
  nodes.push({ t: -1, pos: stops[0].cam.clone().add(v(-0.12 * W, 0.22 * S, 1.6 * S)), quat: quatOf(-0.12, -0.1, 0.04) });
  stops.forEach((s, i) => {
    nodes.push({ t: i, pos: s.cam.clone(), quat: s.quat.clone() });
    if (i === 1) nodes.push({ t: HORIZON_T, pos: hole.clone(), quat: quatOf(0, 0, -0.35) });
  });
  nodes.push({ t: N_STOPS, pos: stops[N_STOPS - 1].cam.clone().add(v(0, 0, 0.6 * S)), quat: stops[N_STOPS - 1].quat.clone() });

  // the Z sits behind the call to action, on its right on wide screens
  const zc = look10.clone().add(v(narrow ? 0 : 0.24 * W, narrow ? -0.02 * S : 0, -1.5 * S));

  // the spores fill the volume the camera travels through after the crossing
  const box = new THREE.Box3();
  for (let i = RING_FIRST; i < N_STOPS; i++) box.expandByPoint(stops[i].cam).expandByPoint(stops[i].look);
  box.expandByScalar(1.4 * S);
  const cloud = { center: box.getCenter(new THREE.Vector3()), half: box.getSize(new THREE.Vector3()).multiplyScalar(0.5) };

  // the two hero columns must not fall across the hero's text: the left one stays just outside the frame, so it
  // only passes by as the camera dives; the right one sits behind the console card, or outside the frame on
  // narrow screens where the text runs the full width.
  const offFrame = (depth: number, radius: number) => (0.5 * W) / (D1 / (D1 + depth)) + radius * 1.2;
  const rain = [
    { center: v(-offFrame(2.6 * S, 0.22 * S), -0.1 * S, -2.6 * S), radius: 0.22 * S, height: 2.6 * S },
    { center: v(narrow ? offFrame(3.4 * S, 0.25 * S) : 0.75 * W, 0.1 * S, -3.4 * S), radius: 0.25 * S, height: 2.8 * S },
    ...[0, 1, 2, 3].map((k) => {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      return { center: ring.clone().add(v(Math.sin(a) * R * 0.78, 0, -Math.cos(a) * R * 0.78)), radius: 0.2 * S, height: 3.2 * S };
    }),
    { center: look6.clone().add(v(0.6 * W, -0.2 * S, -1.6 * S)), radius: 0.3 * S, height: 3 * S },
    { center: look9.clone().add(v(-0.8 * W, 0, -1.4 * S)), radius: 0.3 * S, height: 3 * S },
  ];

  // instruments: on the right of the panel's text on wide screens, above it on narrow ones.
  // Offsets and sizes are given in screen pixels at rest and scaled to the slot's depth.
  const slot = (i: number, globe = false) => {
    const s = stops[i];
    const depth = 0.3 * S;
    const k = (D1 + depth) / D1;
    const ox = narrow ? 0 : 0.235 * W;
    const oy = narrow ? 0.2 * H : -0.02 * H;
    const half = narrow ? Math.min(0.4 * W, (globe ? 0.17 : 0.19) * H) : Math.min(0.23 * W, (globe ? 0.26 : 0.34) * H);
    const center = s.look
      .clone()
      .add(new THREE.Vector3(ox * k, oy * k, 0).applyQuaternion(s.quat))
      .addScaledVector(fwdOf(s.quat), depth);
    return { center, quat: s.quat.clone(), scale: half * k };
  };
  const slots: Layout['slots'] = {};
  [2, 3, 4, 5, 6].forEach((i) => (slots[i] = slot(i)));
  slots[7] = slot(7, true);

  return {
    slots,
    W,
    H,
    S,
    D1,
    narrow,
    stops,
    nodes,
    galaxy: {
      center: narrow ? v(0, 0.3 * S, -1.1 * S) : v(0.25 * W, 0.02 * S, -0.75 * S),
      rot: rotOf(-1.12, 0, -0.32),
      radius: narrow ? 0.55 * S : 0.72 * S,
    },
    hole: { center: hole, radius: 0.2 * S, rot: rotOf(0.16, 0, -0.12) },
    ring: { center: ring, R },
    zmark: { center: zc, half: (narrow ? 0.62 : 0.78) * S, rot: rotOf(0, -0.28, 0) },
    cloud,
    rain,
  };
};

// Uniform Catmull-Rom between nodes, with the nodes' own times as knots.
export const sampleCamera = (L: Layout, P: number, pos: THREE.Vector3, quat: THREE.Quaternion) => {
  const n = L.nodes;
  const t = Math.min(n[n.length - 1].t, Math.max(n[0].t, P));
  let k = 0;
  while (k < n.length - 2 && n[k + 1].t <= t) k++;
  const a = n[Math.max(0, k - 1)];
  const b = n[k];
  const c = n[k + 1];
  const d = n[Math.min(n.length - 1, k + 2)];
  const u = (t - b.t) / Math.max(1e-6, c.t - b.t);
  const u2 = u * u;
  const u3 = u2 * u;
  // tension 0.5 Catmull-Rom
  pos.set(0, 0, 0)
    .addScaledVector(a.pos, -0.5 * u3 + u2 - 0.5 * u)
    .addScaledVector(b.pos, 1.5 * u3 - 2.5 * u2 + 1)
    .addScaledVector(c.pos, -1.5 * u3 + 2 * u2 + 0.5 * u)
    .addScaledVector(d.pos, 0.5 * u3 - 0.5 * u2);
  // ease the turn inside each segment so the camera looks where it goes, then settles
  const e = u * u * (3 - 2 * u);
  quat.copy(b.quat).slerp(c.quat, e);
  return pos;
};
