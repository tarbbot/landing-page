import * as THREE from 'three';
import { CY, Instrument, LM, MG, VI, clamp, disposeGroup, dynLine, fader, glowSprite, label, randn } from './inst';

// Simple arbitrage as two order books facing each other: exchange A on the left, B on the right, sharing one
// price axis. Now and then one book jumps; the gap between A's best ask and B's best bid (or the reverse) opens
// and closes again on its own. Past the fee cost the bot sends both legs. Latency is the reader's control: a
// slow bot arrives after the gap is gone. Everything moves smoothly in a fixed price frame. All simulated.

const LV = 9; // levels per side
const SY = 0.06; // world units per bps
const COST = 4; // bps: two taker fees
const HALF = 0.9; // seconds for a gap to halve on its own
const XA = -0.16;
const XB = 0.16;

interface Beam {
  a: THREE.Vector3;
  b: THREE.Vector3;
  age: number;
  ok: boolean;
}

export const makeArbitrage = (): Instrument => {
  const group = new THREE.Group();
  const fade = fader();
  let fadeA = 1;

  // ---------- market ----------
  // each book's mid against fair value, in bps, with a velocity so every move is smooth
  const off = [0, 0];
  const vel = [0, 0];
  const kick = [0, 0]; // a jump in progress, applied over a few frames
  const dip = [0, 1].map(() => new Float32Array(LV * 2)); // liquidity taken by a trade, refilling
  const seed = [0, 1].map(() => Array.from({ length: LV * 2 }, () => Math.random() * 10));
  let frame = 0; // the price frame: follows the books slowly, so they never shiver
  let nextShock = 0.8;
  let simT = 0;
  let pending: { at: number; dir: number } | null = null;
  let latency = 40; // ms
  let caught = 0;
  let missed = 0;
  let captured = 0;
  const beams: Beam[] = [];

  const ask = (b: number, k: number) => off[b] + 0.5 + k;
  const bid = (b: number, k: number) => off[b] - 0.5 - k;
  // positive dir: buy on A, sell on B; negative: buy on B, sell on A
  const gapOf = () => {
    const ab = bid(1, 0) - ask(0, 0);
    const ba = bid(0, 0) - ask(1, 0);
    return ab >= ba ? { g: ab, dir: 1 } : { g: ba, dir: -1 };
  };
  const sizeOf = (b: number, k: number, t: number) => {
    const lvl = k < LV ? LV - 1 - k : k - LV;
    const base = 0.35 + 0.08 * lvl + 0.18 * Math.sin(t * 0.7 + seed[b][k]);
    return clamp(base - dip[b][k], 0.06, 1.2);
  };

  // ---------- books ----------
  const barMat = fade.add(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), barMat, LV * 4);
  bars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(LV * 4 * 3), 3);
  bars.frustumCulled = false;
  group.add(bars);
  [XA, XB].forEach((x) => {
    const l = dynLine(2, VI, 0.45);
    l.pos.set([x, -0.75, 0, x, 0.75, 0]);
    l.commit();
    fade.add(l.mat);
    group.add(l.line);
  });
  const la = label(0.11, { weight: 700 });
  const lb = label(0.11, { weight: 700 });
  la.set('A', '#22e6ff');
  lb.set('B', '#ff3ccf');
  la.sprite.position.set(XA - 0.32, 0.86, 0);
  lb.sprite.position.set(XB + 0.32, 0.86, 0);
  [la, lb].forEach((l) => {
    fade.add(l.mat);
    group.add(l.sprite);
  });

  // the gap: a bracket between the two best prices, lime once it clears the cost (the magenta tick beside it)
  const bracket = dynLine(6, VI, 0.8);
  const costTick = dynLine(2, MG, 0.9);
  group.add(bracket.line, costTick.line);
  const gapLabel = label(0.07, { weight: 700 });
  fade.add(gapLabel.mat);
  group.add(gapLabel.sprite);

  // beams: the trade crossing between the books, or a short fizzle when the gap was gone
  const beamLines = Array.from({ length: 4 }, () => {
    const l = dynLine(2, LM, 0);
    group.add(l.line);
    return l;
  });
  const beamDots = Array.from({ length: 4 }, () => {
    const s = glowSprite(LM, 0.12, 0);
    group.add(s);
    return s;
  });

  const step = (dt: number) => {
    simT += dt;
    const k = Math.log(2) / HALF;
    for (let b = 0; b < 2; b++) {
      // a damped spring back to fair value, with a gentle drift
      vel[b] += (-k * k * off[b] - 2 * k * vel[b]) * dt + randn() * 0.6 * Math.sqrt(dt);
      // a jump is spread over ~120 ms
      const j = kick[b] * Math.min(1, dt / 0.12);
      kick[b] -= j;
      off[b] += vel[b] * dt + j;
      for (let i = 0; i < LV * 2; i++) dip[b][i] *= Math.exp(-dt * 2.5);
    }
    if (simT > nextShock) {
      const b = Math.random() < 0.5 ? 0 : 1;
      kick[b] += (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 10);
      nextShock = simT + 1.8 + Math.random() * 1.6;
    }
    frame += ((off[0] + off[1]) / 2 - frame) * (1 - Math.exp(-dt * 1.2));

    const { g, dir } = gapOf();
    if (!pending && g > COST) pending = { at: simT + latency / 1000, dir };
    if (pending && simT >= pending.at) {
      const now = gapOf();
      const buyB = pending.dir === 1 ? 0 : 1;
      const sellB = 1 - buyB;
      const yOf = (p: number) => (p - frame) * SY;
      const a = new THREE.Vector3(buyB === 0 ? XA : XB, yOf(ask(buyB, 0)), 0.03);
      const bb = new THREE.Vector3(sellB === 0 ? XA : XB, yOf(bid(sellB, 0)), 0.03);
      const ok = now.dir === pending.dir && now.g > COST;
      if (ok) {
        caught += 1;
        captured += now.g - COST;
        // both legs take the top of the books and pull the two prices together
        dip[buyB][LV - 1] = 0.5;
        dip[sellB][LV] = 0.5;
        const m = (off[0] + off[1]) / 2;
        kick[0] += (m - off[0]) * 0.85;
        kick[1] += (m - off[1]) * 0.85;
      } else missed += 1;
      beams.push({ a, b: bb, age: 0, ok });
      if (beams.length > 4) beams.shift();
      pending = null;
    }
    beams.forEach((b) => (b.age += dt));
  };
  for (let i = 0; i < 90; i++) step(1 / 30);
  caught = missed = 0;
  captured = 0;

  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  const draw = () => {
    const yOf = (p: number) => (p - frame) * SY;
    for (let b = 0; b < 2; b++) {
      for (let k = 0; k < LV * 2; k++) {
        const isAsk = k < LV;
        const lvl = isAsk ? LV - 1 - k : k - LV;
        const p = isAsk ? ask(b, lvl) : bid(b, lvl);
        const len = 0.05 + sizeOf(b, k, simT) * 0.42;
        const x = b === 0 ? XA - 0.02 - len / 2 : XB + 0.02 + len / 2;
        m4.makeScale(len, SY * 0.72, 0.05);
        m4.setPosition(x, yOf(p), 0);
        bars.setMatrixAt(b * LV * 2 + k, m4);
        const top = lvl === 0;
        col.copy(isAsk ? MG : CY).multiplyScalar(top ? 1.2 : 0.75 - lvl * 0.06);
        bars.setColorAt(b * LV * 2 + k, col);
      }
    }
    bars.instanceMatrix.needsUpdate = true;
    if (bars.instanceColor) bars.instanceColor.needsUpdate = true;

    const { g, dir } = gapOf();
    const buyP = dir === 1 ? ask(0, 0) : ask(1, 0);
    const sellP = dir === 1 ? bid(1, 0) : bid(0, 0);
    const y0 = yOf(Math.min(buyP, sellP));
    const y1 = yOf(Math.max(buyP, sellP));
    const open = g > COST;
    bracket.mat.color.copy(open ? LM : VI);
    bracket.mat.opacity = (open ? 1 : 0.55) * fadeA;
    bracket.pos.set([-0.06, y0, 0.02, 0.06, y0, 0.02, 0, y0, 0.02, 0, y1, 0.02, -0.06, y1, 0.02, 0.06, y1, 0.02]);
    bracket.commit();
    costTick.pos.set([0.09, y0, 0.02, 0.09, y0 + COST * SY, 0.02]);
    costTick.commit();
    costTick.mat.opacity = 0.9 * fadeA;
    gapLabel.set(`${g >= 0 ? '+' : ''}${g.toFixed(1)} bps`, open ? '#b6ff3b' : '#a9a6c6');
    gapLabel.sprite.position.set(0, Math.max(y1, y0 + COST * SY) + 0.08, 0.05);

    beamLines.forEach((l, i) => {
      const b = beams[i];
      const dot = beamDots[i];
      const dm = dot.material as THREE.SpriteMaterial;
      if (!b || b.age > 1) {
        l.mat.opacity = 0;
        dm.opacity = 0;
        return;
      }
      const t = clamp(b.age / 0.3);
      const end = b.ok ? b.b : b.a.clone().lerp(b.b, 0.4);
      const tip = b.a.clone().lerp(end, t * (2 - t));
      l.pos.set([b.a.x, b.a.y, b.a.z, tip.x, tip.y, tip.z]);
      l.commit();
      const a = 1 - clamp((b.age - 0.3) / 0.7);
      l.mat.color.copy(b.ok ? LM : MG);
      l.mat.opacity = a * fadeA;
      dot.position.copy(tip);
      dm.color.copy(b.ok ? LM : MG);
      dm.opacity = a * fadeA;
      dot.scale.setScalar(b.ok ? 0.18 : 0.1);
    });
  };
  draw();

  return {
    group,
    tilts: true,
    update: (dt, _time, act) => {
      fade.set(act);
      fadeA = act;
      group.visible = act > 0.01;
      if (!group.visible) return;
      if (dt > 0) {
        // small steps keep a latency of a few milliseconds honest
        const n = Math.min(8, Math.ceil(dt / 0.005));
        for (let i = 0; i < n; i++) step(dt / n);
      }
      draw();
    },
    set: (k, v) => {
      if (k === 'latency') {
        latency = clamp(Number(v), 1, 500);
        caught = missed = 0;
        captured = 0;
      }
    },
    readout: () => {
      const { g } = gapOf();
      return { latency, gap: Math.round(g * 10) / 10, cost: COST, caught, missed, captured: Math.round(captured * 10) / 10 };
    },
    dispose: () => disposeGroup(group),
  };
};
