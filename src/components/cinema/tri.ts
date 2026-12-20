import * as THREE from 'three';
import { CY, Instrument, LM, MG, VI, clamp, disposeGroup, fader, fmt, glowSprite, label, pointCloud, ribbon, sdfRing, sstep } from './inst';

// Triangular arbitrage as three assets in space, USDT, BTC and ETH, on an equilateral loop. A packet of capital
// runs the loop and leaves a comet trail; each arrival takes a fee bite (magenta dust) and sends a shockwave
// round the asset. The closing edge, ETH back to USDT, carries the price distortion the cycle exploits: it
// burns lime when the loop beats its fees and magenta when it does not. The ring in the middle fills as the
// cycle runs and shows the result. It plays scenarios by itself. Every line and ring is drawn by a shader with
// antialiased edges. Prices are illustrative and the maths matches the simulator's.

const BTC_USDT = 60000;
const ETH_BTC = 0.05;
const R = 0.66;
const CY0 = -0.165; // centres the loop with its rings vertically
const V = [90, -30, 210].map((d) => new THREE.Vector3(R * Math.cos((d * Math.PI) / 180), CY0 + R * Math.sin((d * Math.PI) / 180), 0));
const CENTER = new THREE.Vector3(0, CY0, 0);
const NAMES = ['USDT', 'BTC', 'ETH'];
const COLS = [LM, CY, MG];
const LEG = 1.05; // seconds per leg
const REST = 1.3;
const SCENARIOS = [35, 14, 58, 22];
const EP = 72; // points per edge
const TN = 40; // points in the comet trail
const BOW = 0.07; // every edge bows outward by the same amount

export const cycleMath = (notional: number, gap: number, fee: number) => {
  const f = 1 - fee / 1e4;
  const btc = (notional * f) / BTC_USDT;
  const eth = (btc * f) / ETH_BTC;
  const out = eth * f * (BTC_USDT * ETH_BTC) * (1 + gap / 1e4);
  return { btc, eth, out, net: out - notional, breakeven: (1 / Math.pow(f, 3) - 1) * 1e4 };
};

// a point on edge e (from asset e to asset e+1) at t in 0..1
const along = (e: number, t: number, out: THREE.Vector3) => {
  const a = V[e];
  const b = V[(e + 1) % 3];
  const m = a.clone().add(b).multiplyScalar(0.5);
  const c = m.addScaledVector(m.clone().sub(CENTER).normalize(), BOW * 2);
  const u = 1 - t;
  return out.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(c, 2 * u * t).addScaledVector(b, t * t);
};
// a point on the whole loop at s in 0..3, eased inside each leg like the packet
const loopAt = (s: number, out: THREE.Vector3) => {
  const c = clamp(s, 0, 3);
  const e = Math.min(2, Math.floor(c));
  return along(e, sstep(0.04, 0.96, c - e), out);
};

export const makeTriangle = (opts: { px: () => number; dpr: () => number; locale: () => string }): Instrument => {
  const group = new THREE.Group();
  const fade = fader();
  const notional = 10000;
  const fee = 10;
  let gap = SCENARIOS[0];
  let scen = 0;
  let phase = 0; // 0..3 legs, then rest
  let shown = 1; // how far the amounts have been revealed this cycle (1..4)
  let flash = [0, 0, 0];
  let resultPulse = 0;

  // ---------- edges: an antialiased ribbon per edge, colored from one asset to the next, with a flowing pulse ----------
  const rails = [0, 1, 2].map(() => {
    const r = ribbon(EP, 0.26);
    fade.add(r.mat);
    group.add(r.mesh);
    return r;
  });
  // a few sparks riding each edge
  const SP = 5;
  const sparks = pointCloud(SP * 3, opts.px, opts.dpr);
  fade.add(sparks.mat);
  group.add(sparks.points);

  // ---------- nodes ----------
  const nodes = V.map((p, i) => {
    const core = glowSprite(COLS[i], 0.3, 0.9);
    core.position.copy(p);
    const inner = sdfRing(0.3, COLS[i], { r: 0.62, w: 0.035, alpha: 0.95, glow: 0.35 });
    const ticks = sdfRing(0.42, COLS[i], { r: 0.82, w: 0.03, alpha: 0.55, ticks: 24, glow: 0 });
    const shock = sdfRing(0.9, COLS[i], { r: 0.3, w: 0.018, alpha: 0, glow: 0.5 });
    [inner, ticks, shock].forEach((r) => {
      r.mesh.position.copy(p);
      fade.add(r.mat);
    });
    // names and amounts beside each asset, outward, so the loop stays short and fits a wide stage
    const side = i === 2 ? -1 : 1;
    const align = side < 0 ? 'right' : 'left';
    const name = label(0.085, { weight: 700, align });
    name.set(NAMES[i], `#${COLS[i].getHexString()}`);
    const amt = label(0.068, { align });
    name.sprite.position.copy(p).add(new THREE.Vector3(side * 0.23, 0.045, 0));
    amt.sprite.position.copy(p).add(new THREE.Vector3(side * 0.23, -0.05, 0));
    fade.add(core.material as THREE.SpriteMaterial);
    fade.add(name.mat);
    fade.add(amt.mat);
    group.add(core, inner.mesh, ticks.mesh, shock.mesh, name.sprite, amt.sprite);
    return { core, inner, ticks, shock, shockT: 9, name, amt };
  });

  // ---------- the packet of capital and its comet trail ----------
  const packet = glowSprite(new THREE.Color('#ffffff'), 0.2, 1);
  const packetCore = glowSprite(LM, 0.1, 1);
  fade.add(packet.material as THREE.SpriteMaterial);
  fade.add(packetCore.material as THREE.SpriteMaterial);
  const trail = ribbon(TN, 0.35);
  fade.add(trail.mat);
  group.add(trail.mesh, packet, packetCore);

  // ---------- fee bites: dust that leaves the packet at each asset ----------
  const NB = 42;
  const dust = pointCloud(NB, opts.px, opts.dpr);
  const du = Array.from({ length: NB }, () => ({ p: new THREE.Vector3(0, 0, -99), v: new THREE.Vector3(), age: 9 }));
  let duk = 0;
  fade.add(dust.mat);
  group.add(dust.points);

  // ---------- the verdict, in the middle of the loop: a ring that fills as the cycle runs ----------
  const track = sdfRing(0.56, VI, { r: 0.86, w: 0.012, alpha: 0.4, glow: 0 });
  const prog = sdfRing(0.56, LM, { r: 0.86, w: 0.03, alpha: 1, glow: 0.4, arc: 0 });
  const dial = sdfRing(0.7, VI, { r: 0.9, w: 0.012, alpha: 0.35, ticks: 60, glow: 0 });
  [track, prog, dial].forEach((r) => {
    r.mesh.position.copy(CENTER);
    fade.add(r.mat);
    group.add(r.mesh);
  });
  prog.u.u_rot.value = Math.PI / 2; // the arc starts at the top, where USDT is
  // both lines stay inside the ring (inner radius about 0.24). On a phone the whole loop is small, so the
  // center keeps only the result, larger: the spread and the breakeven are in the readouts right below it
  const phone = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;
  const res = label(phone ? 0.15 : 0.11, { weight: 700, font: 'sans', maxWidth: 0.44 });
  res.sprite.position.copy(CENTER).add(new THREE.Vector3(0, phone ? 0 : 0.02, 0));
  // the spread and the breakeven under the result: larger, brighter and with almost no glow, so the small type stays sharp
  const resSub = label(0.065, { weight: 600, glow: 3, maxWidth: 0.36 });
  resSub.sprite.position.copy(CENTER).add(new THREE.Vector3(0, -0.11, 0));
  resSub.sprite.visible = !phone;
  fade.add(res.mat);
  fade.add(resSub.mat);
  group.add(res.sprite, resSub.sprite);

  const bite = (at: THREE.Vector3) => {
    for (let k = 0; k < 10; k++) {
      const d = du[duk];
      d.p.copy(at);
      const a = Math.random() * Math.PI * 2;
      d.v.set(Math.cos(a), Math.sin(a), (Math.random() - 0.5) * 0.4).multiplyScalar(0.18 + Math.random() * 0.3);
      d.age = 0;
      duk = (duk + 1) % NB;
    }
  };

  const tmp = new THREE.Vector3();
  const amtText = (i: number, v: number) => (i === 1 ? v.toFixed(6) : i === 2 ? v.toFixed(5) : fmt(opts.locale(), v, i === 0 ? 0 : 2));

  const draw = (time: number) => {
    const m = cycleMath(notional, gap, fee);
    const win = m.net > 0;
    const close = win ? LM : MG;
    const col = new THREE.Color();
    for (let e = 0; e < 3; e++) {
      const a = COLS[e];
      const b = e === 2 ? close : COLS[(e + 1) % 3];
      // the closing edge is wider the larger the distortion
      const wBase = e === 2 ? 0.012 + clamp(Math.abs(gap) / 60, 0, 1) * 0.012 : 0.012;
      for (let k = 0; k < EP; k++) {
        const t = k / (EP - 1);
        along(e, t, tmp);
        const flow = Math.pow(0.5 + 0.5 * Math.sin((t * 3 - time * 0.9) * Math.PI * 2), 8);
        col.copy(a).lerp(b, t);
        const ends = sstep(0, 0.12, t) * sstep(1, 0.88, t); // fade under the node rings
        rails[e].put(k, tmp, wBase * (1 + flow * 0.6), (0.4 + 0.6 * flow) * (0.35 + 0.65 * ends), col);
      }
      rails[e].commit();
      for (let s = 0; s < SP; s++) {
        const t = (s / SP + time * 0.16 + e * 0.13) % 1;
        along(e, t, tmp);
        const i = e * SP + s;
        sparks.pos.set([tmp.x, tmp.y, tmp.z], i * 3);
        col.copy(a).lerp(b, t);
        sparks.col.set([col.r, col.g, col.b], i * 3);
        sparks.size[i] = 0.035;
        sparks.alpha[i] = 0.75 * Math.sin(t * Math.PI);
      }
    }
    sparks.commit();

    // the packet, its worth in USDT growing and shrinking a little with fees and distortion
    const inLeg = phase < 3;
    const s = inLeg ? phase : 3;
    loopAt(s, tmp);
    const leg = Math.min(2, Math.floor(s));
    const lt = inLeg ? sstep(0.04, 0.96, s - leg) : 1;
    const worth = [notional, m.btc * BTC_USDT, m.eth * BTC_USDT * ETH_BTC, m.out];
    const rel = (inLeg ? worth[leg] + (worth[leg + 1] - worth[leg]) * lt : worth[3]) / notional;
    const grow = clamp(1 + (rel - 1) * 60, 0.6, 1.5);
    const vis = inLeg ? 1 : 1 - sstep(0, 0.5, (phase - 3) * LEG);
    packet.position.copy(tmp);
    packetCore.position.copy(tmp);
    packet.scale.setScalar(0.22 * grow * Math.max(vis, 0.001));
    packetCore.scale.setScalar(0.1 * grow * Math.max(vis, 0.001));
    const pc = rel >= 1 ? LM : MG;
    (packetCore.material as THREE.SpriteMaterial).color.copy(pc);
    // the trail is sampled along the loop behind the packet, so it bends with the edges at any frame rate
    for (let i = 0; i < TN; i++) {
      const back = i / (TN - 1);
      loopAt(s - back * 0.38, tmp);
      const fadeT = (1 - back) * (1 - back);
      trail.put(i, tmp, 0.028 * (1 - back * 0.85), fadeT * vis, pc);
    }
    trail.commit();

    nodes.forEach((n, i) => {
      n.ticks.u.u_rot.value = time * (0.25 + i * 0.08) * (i % 2 ? -1 : 1);
      const f = flash[i];
      n.core.scale.setScalar(0.3 * (1 + f * 0.7));
      n.inner.u.u_glow.value = 0.35 + f * 0.8;
      const st = clamp(n.shockT / 0.8);
      n.shock.u.u_r.value = 0.25 + st * 0.7;
      n.shock.u.u_alpha.value = n.shockT < 0.8 ? (1 - st) * 0.9 : 0;
      const reveal = shown > i;
      n.amt.set(reveal ? amtText(i, [notional, m.btc, m.eth][i]) : '·', reveal ? '#f2f4f5' : '#4a525a');
    });

    const done = shown >= 4;
    prog.u.u_arc.value = done ? 1 : clamp(phase / 3);
    (prog.u.u_col.value as THREE.Color).copy(done ? close : VI).lerp(new THREE.Color('#ffffff'), resultPulse * 0.4);
    prog.u.u_glow.value = 0.4 + resultPulse * 0.9;
    dial.u.u_rot.value = -time * 0.05;
    // while the legs run, the center counts them (1/3, 2/3, 3/3) instead of showing a faint ellipsis
    res.set(done ? `${win ? '+' : ''}${fmt(opts.locale(), m.net)} USDT` : `${Math.min(shown, 3)}/3`, done ? (win ? '#3ddc97' : '#f0616d') : '#d5dbe0');
    // spread / breakeven, one unit for both so the line stays short
    resSub.set(`${gap >= 0 ? '+' : ''}${gap} / ${fmt(opts.locale(), m.breakeven, 1)} bps`, '#d5dbe0');

    du.forEach((d, i) => {
      dust.pos.set([d.p.x, d.p.y, d.p.z], i * 3);
      dust.col.set([MG.r, MG.g, MG.b], i * 3);
      dust.size[i] = 0.03;
      dust.alpha[i] = clamp(1 - d.age / 1.1);
    });
    dust.commit();
  };

  const advance = (dt: number) => {
    const before = phase;
    phase += dt / LEG;
    for (let k = 1; k <= 3; k++) {
      if (before < k && phase >= k) {
        flash[k % 3] = 1;
        nodes[k % 3].shockT = 0;
        shown = k + 1;
        bite(V[k % 3]);
        if (k === 3) resultPulse = 1;
      }
    }
    if (phase >= 3 + REST / LEG) {
      phase = 0;
      shown = 1;
      scen = (scen + 1) % SCENARIOS.length;
      gap = SCENARIOS[scen];
      flash[0] = 0.6;
      nodes[0].shockT = 0;
    }
    flash = flash.map((f) => Math.max(0, f - dt * 2.2));
    nodes.forEach((n) => (n.shockT += dt));
    resultPulse = Math.max(0, resultPulse - dt * 1.2);
    du.forEach((d) => {
      d.age += dt;
      d.p.addScaledVector(d.v, dt);
      d.v.multiplyScalar(Math.exp(-dt * 1.5));
      d.v.y -= dt * 0.25;
    });
  };

  return {
    group,
    tilts: true,
    update: (dt, time, act) => {
      fade.set(act);
      group.visible = act > 0.01;
      if (!group.visible) return;
      sparks.sync();
      dust.sync();
      if (dt > 0) advance(dt);
      else {
        shown = 4; // reduced motion: the finished cycle
        phase = 3;
      }
      draw(time);
    },
    readout: () => {
      const m = cycleMath(notional, gap, fee);
      return { gap, fee, notional, breakeven: Math.round(m.breakeven * 10) / 10, net: m.net };
    },
    dispose: () => disposeGroup(group),
  };
};
