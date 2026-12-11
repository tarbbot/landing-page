import * as THREE from 'three';
import { CY, Instrument, LM, MG, VI, clamp, disposeGroup, dynLine, fader, fmt, glowSprite, label, pointCloud, sstep } from './inst';

// Triangular arbitrage as three assets in space, USDT, BTC and ETH, with a packet of capital running the loop.
// Each leg takes a fee bite off the packet (magenta dust); the last edge bends with the price distortion the
// cycle exploits. Back at USDT the ring turns lime when the loop beat its fees and magenta when it did not.
// In the strategy chapter it runs scenarios by itself; in the simulator the reader drives it. Prices are
// illustrative and the maths matches the simulator's.

const BTC_USDT = 60000;
const ETH_BTC = 0.05;
const V = [new THREE.Vector3(0, 0.68, 0), new THREE.Vector3(0.62, -0.38, 0), new THREE.Vector3(-0.62, -0.38, 0)];
const NAMES = ['USDT', 'BTC', 'ETH'];
const COLS = [LM, CY, MG];
const LEG = 0.95; // seconds per leg
const REST = 0.9;
const SCENARIOS = [35, 14, 58, 22];
const EP = 48; // points per edge

export const cycleMath = (notional: number, gap: number, fee: number) => {
  const f = 1 - fee / 1e4;
  const btc = (notional * f) / BTC_USDT;
  const eth = (btc * f) / ETH_BTC;
  const out = eth * f * (BTC_USDT * ETH_BTC) * (1 + gap / 1e4);
  return { btc, eth, out, net: out - notional, breakeven: (1 / Math.pow(f, 3) - 1) * 1e4 };
};

export const makeTriangle = (opts: { auto: boolean; px: () => number; dpr: () => number; locale: () => string }): Instrument => {
  const group = new THREE.Group();
  const fade = fader();
  let notional = 10000;
  let gap = 35;
  let fee = 10;
  let scen = 0;
  let phase = 0; // 0..3 legs, 3..3+REST/LEG rest
  let shown = 0; // how far the amounts have been revealed this cycle (0..4)
  let fadeA = 1;
  let flash = [0, 0, 0];
  let resultPulse = 0;

  const centroid = new THREE.Vector3().add(V[0]).add(V[1]).add(V[2]).divideScalar(3);
  const ctrl = (e: number) => {
    const a = V[e];
    const b = V[(e + 1) % 3];
    const m = a.clone().add(b).multiplyScalar(0.5);
    if (e !== 2) return m;
    const n = m.clone().sub(centroid).normalize();
    return m.addScaledVector(n, clamp(gap / 150, -0.6, 1) * 0.42);
  };
  const along = (e: number, t: number, out: THREE.Vector3) => {
    const a = V[e];
    const b = V[(e + 1) % 3];
    const c = ctrl(e);
    const u = 1 - t;
    return out.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(c, 2 * u * t).addScaledVector(b, t * t);
  };

  // edges: a faint rail and a stream of beads flowing in the loop's direction
  const rails = [0, 1, 2].map(() => {
    const l = dynLine(EP, VI, 0.55);
    fade.add(l.mat);
    group.add(l.line);
    return l;
  });
  const beads = pointCloud(EP * 3, opts.px, opts.dpr);
  fade.add(beads.mat);
  group.add(beads.points);

  // nodes
  const nodes = V.map((p, i) => {
    const g = glowSprite(COLS[i], 0.34, 0.85);
    g.position.copy(p);
    const ringMat = fade.add(new THREE.MeshBasicMaterial({ color: COLS[i], transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.112, 48), ringMat);
    ring.position.copy(p);
    const outerMat = fade.add(new THREE.MeshBasicMaterial({ color: COLS[i], transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.155, 6, 1, 0, Math.PI * 1.4), outerMat);
    outer.position.copy(p);
    const name = label(0.075, { weight: 700 });
    name.set(NAMES[i], `#${COLS[i].getHexString()}`);
    const amt = label(0.062);
    const up = i === 0 ? 1 : -1;
    name.sprite.position.copy(p).add(new THREE.Vector3(0, up * 0.25, 0));
    amt.sprite.position.copy(p).add(new THREE.Vector3(0, up * 0.34, 0));
    fade.add(g.material as THREE.SpriteMaterial);
    fade.add(name.mat);
    fade.add(amt.mat);
    group.add(g, ring, outer, name.sprite, amt.sprite);
    return { g, ring, outer, name, amt };
  });

  // the packet of capital
  const packet = glowSprite(new THREE.Color('#ffffff'), 0.2, 1);
  const packetCore = glowSprite(LM, 0.1, 1);
  fade.add(packet.material as THREE.SpriteMaterial);
  fade.add(packetCore.material as THREE.SpriteMaterial);
  group.add(packet, packetCore);
  const trail = dynLine(24, LM, 0.8);
  fade.add(trail.mat);
  group.add(trail.line);
  const trailPts: THREE.Vector3[] = [];

  // fee bites: dust that leaves the packet at each asset
  const NB = 36;
  const dust = pointCloud(NB, opts.px, opts.dpr);
  const du = Array.from({ length: NB }, () => ({ p: new THREE.Vector3(0, 0, -99), v: new THREE.Vector3(), age: 9 }));
  let duk = 0;
  fade.add(dust.mat);
  group.add(dust.points);

  // the verdict, in the middle of the loop
  const resMat = fade.add(new THREE.MeshBasicMaterial({ color: LM, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  const resRing = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.31, 64), resMat);
  resRing.position.copy(centroid);
  const res = label(0.1, { weight: 700, font: 'sans' });
  res.sprite.position.copy(centroid);
  const resSub = label(0.05);
  resSub.sprite.position.copy(centroid).add(new THREE.Vector3(0, -0.11, 0));
  fade.add(res.mat);
  fade.add(resSub.mat);
  group.add(resRing, res.sprite, resSub.sprite);

  const bite = (at: THREE.Vector3) => {
    for (let k = 0; k < 9; k++) {
      const d = du[duk];
      d.p.copy(at);
      const a = Math.random() * Math.PI * 2;
      d.v.set(Math.cos(a), Math.sin(a), (Math.random() - 0.5) * 0.6).multiplyScalar(0.25 + Math.random() * 0.35);
      d.age = 0;
      duk = (duk + 1) % NB;
    }
  };

  const tmp = new THREE.Vector3();
  const amounts = () => {
    const m = cycleMath(notional, gap, fee);
    return [notional, m.btc, m.eth, m.out];
  };
  const amtText = (i: number, v: number) => {
    const loc = opts.locale();
    return i === 1 ? v.toFixed(6) : i === 2 ? v.toFixed(5) : fmt(loc, v, i === 0 && v >= 1000 ? 0 : 2);
  };

  const draw = (time: number) => {
    // rails and beads
    for (let e = 0; e < 3; e++) {
      for (let k = 0; k < EP; k++) {
        const t = k / (EP - 1);
        along(e, t, tmp);
        rails[e].pos[k * 3] = tmp.x;
        rails[e].pos[k * 3 + 1] = tmp.y;
        rails[e].pos[k * 3 + 2] = tmp.z;
        const i = e * EP + k;
        beads.pos[i * 3] = tmp.x;
        beads.pos[i * 3 + 1] = tmp.y;
        beads.pos[i * 3 + 2] = tmp.z;
        const flow = Math.pow(0.5 + 0.5 * Math.sin((t * 6 - time * 2.2) * Math.PI), 6);
        const c = e === 2 ? (gap >= 0 ? LM : MG) : COLS[(e + 1) % 3];
        beads.col[i * 3] = c.r;
        beads.col[i * 3 + 1] = c.g;
        beads.col[i * 3 + 2] = c.b;
        beads.size[i] = 0.018 + 0.03 * flow;
        beads.alpha[i] = 0.25 + 0.75 * flow;
      }
      rails[e].commit();
    }
    beads.commit();

    const am = amounts();
    // packet position
    const leg = Math.min(2, Math.floor(phase));
    const inLeg = phase < 3;
    const lt = inLeg ? sstep(0.05, 0.95, phase - leg) : 1;
    if (inLeg) along(leg, lt, tmp);
    else tmp.copy(V[0]);
    packet.position.copy(tmp);
    packetCore.position.copy(tmp);
    // the packet's worth in USDT, so its size shows the fees going and the distortion paying back
    const worth = [am[0], am[1] * BTC_USDT, am[2] * BTC_USDT * ETH_BTC, am[3]];
    const rel = (inLeg ? worth[leg] + (worth[leg + 1] - worth[leg]) * lt : worth[3]) / notional;
    const grow = 1 + (rel - 1) * 60;
    const visible = phase < 3 + REST / LEG - 0.15;
    packet.scale.setScalar(0.2 * clamp(grow, 0.6, 1.5) * (visible ? 1 : 0.001));
    packetCore.scale.setScalar(0.09 * clamp(grow, 0.6, 1.5) * (visible ? 1 : 0.001));
    (packetCore.material as THREE.SpriteMaterial).color.copy(rel >= 1 ? LM : MG);
    trailPts.unshift(tmp.clone());
    if (trailPts.length > 24) trailPts.pop();
    trailPts.forEach((p, i) => trail.pos.set([p.x, p.y, p.z], i * 3));
    trail.commit(trailPts.length);
    trail.mat.color.copy(rel >= 1 ? LM : MG);

    nodes.forEach((n, i) => {
      n.ring.rotation.z = time * (0.4 + i * 0.15);
      n.outer.rotation.z = -time * 0.6 - i;
      const f = flash[i];
      n.g.scale.setScalar(0.34 * (1 + f * 0.8));
      const reveal = !opts.auto || shown > i;
      n.amt.set(reveal ? amtText(i, am[i]) : '·', reveal ? '#eef0ff' : '#5c5878');
    });

    const m = cycleMath(notional, gap, fee);
    const win = m.net > 0;
    const done = !opts.auto || shown >= 4;
    resMat.color.copy(done ? (win ? LM : MG) : VI);
    resMat.opacity = (done ? 0.55 + resultPulse * 0.45 : 0.25) * fadeA;
    resRing.scale.setScalar(1 + resultPulse * 0.25);
    res.set(done ? `${win ? '+' : ''}${fmt(opts.locale(), m.net)} USDT` : '···', done ? (win ? '#b6ff3b' : '#ff3ccf') : '#a9a6c6');
    resSub.set(`${gap >= 0 ? '+' : ''}${gap} bps · ${fmt(opts.locale(), m.breakeven, 1)} bps`, '#a9a6c6');

    du.forEach((d, i) => {
      dust.pos[i * 3] = d.p.x;
      dust.pos[i * 3 + 1] = d.p.y;
      dust.pos[i * 3 + 2] = d.p.z;
      dust.col[i * 3] = MG.r;
      dust.col[i * 3 + 1] = MG.g;
      dust.col[i * 3 + 2] = MG.b;
      dust.size[i] = 0.035;
      dust.alpha[i] = clamp(1 - d.age / 1.1);
    });
    dust.commit();
  };

  const advance = (dt: number) => {
    const before = phase;
    phase += dt / LEG;
    // arrivals at BTC, ETH and back at USDT
    for (let k = 1; k <= 3; k++) {
      if (before < k && phase >= k) {
        flash[k % 3] = 1;
        shown = k + 1;
        bite(V[k % 3]);
        if (k === 3) resultPulse = 1;
      }
    }
    if (phase >= 3 + REST / LEG) {
      phase = 0;
      shown = 1;
      if (opts.auto) {
        scen = (scen + 1) % SCENARIOS.length;
        gap = SCENARIOS[scen];
      }
    }
    flash = flash.map((f) => Math.max(0, f - dt * 2.5));
    resultPulse = Math.max(0, resultPulse - dt * 1.4);
    du.forEach((d) => {
      d.age += dt;
      d.p.addScaledVector(d.v, dt);
      d.v.y -= dt * 0.3;
    });
  };
  shown = 1;

  return {
    group,
    tilts: true,
    update: (dt, time, act) => {
      fade.set(act);
      fadeA = act;
      group.visible = act > 0.01;
      if (!group.visible) return;
      beads.sync();
      dust.sync();
      if (dt > 0) advance(dt);
      else shown = 4; // reduced motion: the finished cycle
      draw(time);
    },
    set: (k, v) => {
      if (k === 'gap') gap = Math.round(clamp(Number(v), -50, 150));
      if (k === 'fee') fee = Math.round(clamp(Number(v), 0, 30));
      if (k === 'notional') notional = Number(v) || notional;
      // a change restarts the run so the reader sees the new cycle from the start
      if (!opts.auto) {
        phase = 0;
        shown = 1;
      }
    },
    drag: (_dx, dy) => {
      if (opts.auto) return false;
      gap = Math.round(clamp(gap - dy * 260, -50, 150));
      return true;
    },
    readout: () => {
      const m = cycleMath(notional, gap, fee);
      return { gap, fee, notional, breakeven: Math.round(m.breakeven * 10) / 10, net: m.net, btc: m.btc, eth: m.eth, out: m.out };
    },
    dispose: () => disposeGroup(group),
  };
};
