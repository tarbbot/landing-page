import * as THREE from 'three';
import { Instrument, LM, MG, VI, clamp, disposeGroup, fader, fmt, glowSprite, label, pointCloud, ribbon } from './inst';
import { cycleMath } from './tri';

// The simulator's instrument: the triangular cycle as a 3D waterfall in basis points. Three glass columns step
// down by the fee of each leg (USDT to BTC, BTC to ETH, ETH to USDT), the distortion steps back up, and the last
// column is the net result against the zero line. A packet of capital walks the cascade; fee dust drips off
// the fee steps. The reader drives it from the console or by dragging up and down. The chart frames itself so
// any setting fits. Same maths as the console, nothing here is market data.

const XS = [-0.76, -0.38, 0, 0.38, 0.76];
const BW = 0.16; // column width and depth
const TICK = ['USDT→BTC', 'BTC→ETH', 'ETH→USDT', 'Δ', 'Σ'];
const TOP = 0.66; // the chart's frame, in local units
const BOT = -0.62;
const BASE_Y = -0.86; // where the tickers sit

const GLASS_VS = /* glsl */ `
  varying vec2 v_uv;
  varying float v_y;
  void main() {
    v_uv = uv;
    v_y = position.y + 0.5;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const GLASS_FS = /* glsl */ `
  uniform vec3 u_col;
  uniform float u_on;
  uniform float u_glow;
  varying vec2 v_uv;
  varying float v_y;
  void main() {
    vec2 e = min(v_uv, 1.0 - v_uv);
    vec2 aa = fwidth(v_uv) * 1.3;
    vec2 w = aa * 1.4;
    vec2 edge2 = 1.0 - smoothstep(w, w + aa, e);
    float edge = max(edge2.x, edge2.y);
    float fill = 0.06 + 0.14 * v_y;
    float a = max(edge * 0.95, fill) + u_glow * 0.25;
    gl_FragColor = vec4(u_col * (1.0 + edge * 0.4), a * u_on);
  }
`;

export const makeWaterfall = (opts: { px: () => number; dpr: () => number; locale: () => string }): Instrument => {
  const group = new THREE.Group();
  const fade = fader();
  let notional = 10000;
  let gap = 35;
  let fee = 10;

  // levels after each step, in bps against the starting notional; shown eases toward target
  const target = [0, 0, 0, 0, 0];
  const shown = [0, 0, 0, 0, 0];
  let scale = 0.005;
  let mid = 0;
  const levels = () => {
    const f = 1 - fee / 1e4;
    return [0, (f - 1) * 1e4, (f * f - 1) * 1e4, (f * f * f - 1) * 1e4, (f * f * f * (1 + gap / 1e4) - 1) * 1e4];
  };
  const yOf = (bps: number) => (bps - mid) * scale;

  // ---------- columns ----------
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const cols = XS.map(() => {
    const mat = new THREE.ShaderMaterial({
      vertexShader: GLASS_VS,
      fragmentShader: GLASS_FS,
      uniforms: { u_col: { value: MG.clone() }, u_on: { value: 1 }, u_glow: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    fade.add(mat);
    const mesh = new THREE.Mesh(geo, mat);
    const val = label(0.05, { weight: 700 });
    const tick = label(0.04);
    fade.add(val.mat);
    fade.add(tick.mat);
    group.add(mesh, val.sprite, tick.sprite);
    return { mesh, mat, val, tick, glow: 0 };
  });
  TICK.forEach((t, i) => {
    cols[i].tick.set(t, '#a9a6c6');
    cols[i].tick.sprite.position.set(XS[i], BASE_Y, 0);
  });

  // ---------- the zero line, steps between columns, and a faint grid ----------
  const zero = ribbon(2, 0.3);
  fade.add(zero.mat);
  const steps = [0, 1, 2, 3].map(() => {
    const r = ribbon(2, 0.3);
    fade.add(r.mat);
    group.add(r.mesh);
    return r;
  });
  const GRID = 7;
  const grid = Array.from({ length: GRID }, () => {
    const r = ribbon(2, 0.25);
    fade.add(r.mat);
    group.add(r.mesh);
    return r;
  });
  group.add(zero.mesh);
  const zeroLabel = label(0.036);
  fade.add(zeroLabel.mat);
  group.add(zeroLabel.sprite);
  zeroLabel.set('0 bps', '#8b5cf6');

  // ---------- the packet walking the cascade, and fee dust ----------
  const packet = glowSprite(new THREE.Color('#ffffff'), 0.16, 1);
  const packetCore = glowSprite(LM, 0.08, 1);
  fade.add(packet.material as THREE.SpriteMaterial);
  fade.add(packetCore.material as THREE.SpriteMaterial);
  group.add(packet, packetCore);
  let walk = 0; // 0..5 across the columns, then a pause
  const NB = 48;
  const dust = pointCloud(NB, opts.px, opts.dpr);
  const du = Array.from({ length: NB }, () => ({ p: new THREE.Vector3(0, 0, -99), v: new THREE.Vector3(), age: 9 }));
  let duk = 0;
  fade.add(dust.mat);
  group.add(dust.points);
  const drip = (x: number, y: number) => {
    for (let k = 0; k < 8; k++) {
      const d = du[duk];
      d.p.set(x + (Math.random() - 0.5) * BW, y, (Math.random() - 0.5) * BW);
      d.v.set((Math.random() - 0.5) * 0.08, -0.05 - Math.random() * 0.12, 0);
      d.age = 0;
      duk = (duk + 1) % NB;
    }
  };

  const put2 = (r: ReturnType<typeof ribbon>, x0: number, y0: number, x1: number, y1: number, w: number, a: number, c: THREE.Color, z = 0) => {
    r.put(0, new THREE.Vector3(x0, y0, z), w, a, c);
    r.put(1, new THREE.Vector3(x1, y1, z), w, a, c);
    r.commit();
  };

  const tmp = new THREE.Vector3();
  const draw = () => {
    const loc = opts.locale();
    const net = shown[4] >= 0;
    // column i spans from the level before it to the level after it; the last one from zero to the result
    const span = (i: number): [number, number] => (i < 4 ? [shown[i], shown[i + 1]] : [0, shown[4]]);
    cols.forEach((c, i) => {
      const [a, b] = span(i);
      const y0 = yOf(Math.min(a, b));
      const y1 = yOf(Math.max(a, b));
      const h = Math.max(0.004, y1 - y0);
      c.mesh.scale.set(BW, h, BW);
      c.mesh.position.set(XS[i], (y0 + y1) / 2, 0);
      const up = b >= a;
      const color = i < 3 ? MG : i === 3 ? (up ? LM : MG) : net ? LM : MG;
      (c.mat.uniforms.u_col.value as THREE.Color).copy(color);
      c.mat.uniforms.u_glow.value = c.glow;
      const d = i < 4 ? b - a : b;
      const txt = i === 4 ? `${net ? '+' : ''}${fmt(loc, (shown[4] / 1e4) * notional)} USDT` : `${d >= 0 ? '+' : ''}${fmt(loc, d, 1)}`;
      c.val.set(txt, `#${color.getHexString()}`);
      c.val.sprite.position.set(XS[i], y1 + (i === 4 ? 0.075 : 0.055), BW / 2);
    });
    // steps: from the top of one column to the start of the next
    for (let i = 0; i < 4; i++) {
      const y = yOf(shown[i + 1]);
      put2(steps[i], XS[i] + BW / 2, y, XS[i + 1] - BW / 2, y, 0.006, 0.7, VI, BW / 2);
    }
    const yz = yOf(0);
    put2(zero, -0.98, yz, 0.98, yz, 0.007, 0.9, VI, 0);
    zeroLabel.sprite.position.set(-0.98, yz + 0.04, 0);
    zeroLabel.sprite.center.set(0, 0.5);
    // grid lines every round number of bps that falls inside the frame
    const stepBps = [5, 10, 20, 25, 50, 100].find((s) => s * scale > 0.16) || 100;
    let g = 0;
    for (let k = -10; k <= 10 && g < GRID; k++) {
      if (k === 0) continue;
      const y = yOf(k * stepBps);
      if (y < BOT - 0.05 || y > TOP + 0.05) continue;
      put2(grid[g++], -0.98, y, 0.98, y, 0.0035, 0.28, VI, -BW / 2);
    }
    for (; g < GRID; g++) put2(grid[g], 0, 0, 0, 0, 0, 0, VI);

    // the packet: along the steps, column top to column top
    const w = Math.min(walk, 5);
    const i = Math.min(4, Math.floor(w));
    const t = w - i;
    const yy = (k: number) => yOf(k < 4 ? shown[k + 1] : shown[4]);
    const from = i === 0 ? yOf(0) : yy(i - 1);
    tmp.set(XS[i] - BW / 2 + t * BW, from + (yy(i) - from) * (t * t * (3 - 2 * t)), BW / 2);
    const vis = walk < 5 ? 1 : 1 - clamp((walk - 5) / 0.4);
    packet.position.copy(tmp);
    packetCore.position.copy(tmp);
    packet.scale.setScalar(0.16 * Math.max(vis, 0.001));
    packetCore.scale.setScalar(0.08 * Math.max(vis, 0.001));
    (packetCore.material as THREE.SpriteMaterial).color.copy(yy(i) >= 0 ? LM : MG);

    du.forEach((d, k) => {
      dust.pos.set([d.p.x, d.p.y, d.p.z], k * 3);
      dust.col.set([MG.r, MG.g, MG.b], k * 3);
      dust.size[k] = 0.026;
      dust.alpha[k] = clamp(1 - d.age / 1.2);
    });
    dust.commit();
  };

  const advance = (dt: number) => {
    const lv = levels();
    lv.forEach((v, k) => (target[k] = v));
    const e = 1 - Math.exp(-dt * 7);
    for (let k = 0; k < 5; k++) shown[k] += (target[k] - shown[k]) * e;
    // frame: fit the lowest and highest level, zero included, between BOT and TOP
    const lo = Math.min(0, ...target);
    const hi = Math.max(0, ...target);
    const s = (TOP - BOT) / Math.max(hi - lo, 40);
    const m = (hi + lo) / 2 - ((TOP + BOT) / 2) / s;
    const f = 1 - Math.exp(-dt * 4);
    scale += (s - scale) * f;
    mid += (m - mid) * f;
    const before = walk;
    walk += dt * 1.6;
    for (let k = 1; k <= 5; k++) {
      if (before < k && walk >= k) {
        cols[k - 1].glow = 1;
        if (k <= 3) drip(XS[k - 1], yOf(shown[k]));
      }
    }
    if (walk > 6.2) walk = 0;
    cols.forEach((c) => (c.glow = Math.max(0, c.glow - dt * 2)));
    du.forEach((d) => {
      d.age += dt;
      d.p.addScaledVector(d.v, dt);
      d.v.y -= dt * 0.35;
    });
  };
  // start settled
  levels().forEach((v, k) => (shown[k] = target[k] = v));
  advance(0);
  for (let k = 0; k < 60; k++) advance(1 / 30);
  walk = 0;
  draw();

  return {
    group,
    tilts: true,
    update: (dt, _time, act) => {
      fade.set(act);
      group.visible = act > 0.01;
      if (!group.visible) return;
      dust.sync();
      if (dt > 0) advance(dt);
      else {
        // reduced motion: the settled chart, no packet
        levels().forEach((v, k) => (shown[k] = target[k] = v));
        advance(1);
        walk = 5.5;
      }
      draw();
    },
    set: (k, v) => {
      if (k === 'gap') gap = Math.round(clamp(Number(v), -50, 150));
      if (k === 'fee') fee = Math.round(clamp(Number(v), 0, 30));
      if (k === 'notional') notional = Number(v) || notional;
      walk = 0;
    },
    drag: (_dx, dy) => {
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
