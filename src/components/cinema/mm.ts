import * as THREE from 'three';
import { CY, Instrument, LM, MG, clamp, disposeGroup, dynLine, fader, pointCloud, randn } from './inst';

// Market making as a liquidity canyon: the order book over time as a heat terrain (price up, time to the right,
// resting size as height and heat), the bot's bid and ask quotes as two rails around the mid price, and a spark
// on every fill. The spread is the reader's control: tighter quotes fill more often, earn less per fill and get
// run over more often when the price jumps. Everything here is simulated.

const COLS = 110;
const ROWS = 60;
const TICK = 1 / 12; // seconds per column
const X0 = -1.0;
const X1 = 0.72;
const YH = 0.8; // half height of the price axis
const ZH = 0.3; // height of the tallest liquidity

const rowY = (r: number) => (r / (ROWS - 1) - 0.5) * 2 * YH;
const colX = (c: number) => X0 + ((X1 - X0) * c) / (COLS - 1);

const TERRAIN_VS = /* glsl */ `
  uniform sampler2D u_tex;
  uniform float u_head;
  uniform float u_shift;
  varying float v_l;
  varying float v_age;
  varying float v_row;
  varying float v_col;
  void main() {
    float c = floor(uv.x * ${COLS - 1}.0 + 0.5);
    float r = floor(uv.y * ${ROWS - 1}.0 + 0.5);
    float tc = mod(u_head + 1.0 + c, ${COLS}.0);
    float l = texture2D(u_tex, vec2((tc + 0.5) / ${COLS}.0, (r + 0.5) / ${ROWS}.0)).r;
    vec3 p = position;
    p.x -= u_shift;
    p.z += l * ${ZH};
    v_l = l;
    v_age = uv.x;
    v_row = r;
    v_col = c - u_shift / ${((X1 - X0) / (COLS - 1)).toFixed(6)};
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const TERRAIN_FS = /* glsl */ `
  uniform float u_on;
  uniform float u_mid;
  varying float v_l;
  varying float v_age;
  varying float v_row;
  varying float v_col;
  vec3 heat(float x) {
    vec3 a = vec3(0.04, 0.03, 0.12);
    vec3 b = vec3(0.33, 0.16, 0.72);
    vec3 c = vec3(0.13, 0.78, 0.95);
    vec3 d = vec3(0.96, 0.98, 1.0);
    if (x < 0.35) return mix(a, b, x / 0.35);
    if (x < 0.72) return mix(b, c, (x - 0.35) / 0.37);
    return mix(c, d, (x - 0.72) / 0.28);
  }
  void main() {
    vec3 col = heat(clamp(v_l, 0.0, 1.0));
    // price ticks and time slices etched into the terrain
    float rl = smoothstep(0.08, 0.0, abs(fract(v_row / 5.0) - 0.5) - 0.42);
    float cl = smoothstep(0.06, 0.0, abs(fract(v_col / 10.0) - 0.5) - 0.44);
    col += vec3(0.12, 0.1, 0.25) * max(rl, cl) * 0.5;
    // bids under the mid lean cyan, asks above lean magenta
    float side = clamp((v_row - u_mid) * 0.25, -1.0, 1.0);
    col = mix(col, col * vec3(0.8, 1.05, 1.1), clamp(-side, 0.0, 1.0) * 0.4);
    col = mix(col, col * vec3(1.15, 0.8, 1.05), clamp(side, 0.0, 1.0) * 0.4);
    float a = smoothstep(0.0, 0.22, v_age) * (0.5 + 0.5 * smoothstep(0.02, 0.4, v_l));
    gl_FragColor = vec4(col, a * u_on);
  }
`;

export const makeMarketMaker = (px: () => number, dpr: () => number): Instrument => {
  const group = new THREE.Group();
  const scroller = new THREE.Group();
  group.add(scroller);
  const fade = fader();

  // ---------- book state ----------
  const data = new Uint8Array(COLS * ROWS * 4);
  const tex = new THREE.DataTexture(data, COLS, ROWS, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  const mids = new Float32Array(COLS);
  const bids = new Float32Array(COLS);
  const asks = new Float32Array(COLS);
  const liq = new Float32Array(ROWS); // the newest column, for the ladder
  let head = 0;
  let mid = ROWS / 2;
  let vel = 0;
  let walls: { r: number; s: number; life: number }[] = [];

  // ---------- bot state ----------
  let spread = 6; // bps, one price row is one bps
  let inv = 0;
  let cash = 0;
  let base = 0; // equity when the spread was last changed
  let fillTimes: number[] = [];
  let simT = 0;
  let acc = 0;
  let sinceQuote = 0;
  let filledBid = false;
  let filledAsk = false;

  const geo = new THREE.PlaneGeometry(X1 - X0, 2 * YH, COLS - 1, ROWS - 1);
  geo.translate((X0 + X1) / 2, 0, 0);
  const terrainMat = fade.add(
    new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VS,
      fragmentShader: TERRAIN_FS,
      uniforms: { u_tex: { value: tex }, u_head: { value: 0 }, u_shift: { value: 0 }, u_on: { value: 1 }, u_mid: { value: mid } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.frustumCulled = false;
  scroller.add(terrain);

  const midLine = dynLine(COLS, new THREE.Color('#ffffff'), 1);
  const bidLine = dynLine(COLS, CY, 0.9);
  const askLine = dynLine(COLS, MG, 0.9);
  [midLine, bidLine, askLine].forEach((l) => {
    fade.add(l.mat);
    scroller.add(l.line);
  });
  // glowing beads along the quote rails
  const rails = pointCloud(COLS * 2, px, dpr);
  fade.add(rails.mat);
  scroller.add(rails.points);

  // fills: sparks that ride the terrain into the past
  const NS = 48;
  const sparks = pointCloud(NS, px, dpr);
  const sp = Array.from({ length: NS }, () => ({ c: -1, r: 0, age: 9, buy: true }));
  let spk = 0;
  fade.add(sparks.mat);
  scroller.add(sparks.points);

  // the ladder: the current book at the right edge, one bar per price level
  const ladderMat = fade.add(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
  const ladder = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ladderMat, ROWS);
  ladder.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ROWS * 3), 3);
  ladder.frustumCulled = false;
  group.add(ladder);
  const nowLine = dynLine(2, new THREE.Color('#8b5cf6'), 0.6);
  fade.add(nowLine.mat);
  group.add(nowLine.line);
  nowLine.pos.set([X1 + 0.02, -YH, 0, X1 + 0.02, YH, 0]);
  nowLine.commit();

  const zAt = (c: number, r: number) => {
    const rr = Math.max(0, Math.min(ROWS - 1, Math.round(r)));
    const tc = (head + 1 + c) % COLS;
    return (data[(rr * COLS + tc) * 4] / 255) * ZH;
  };

  // ---------- one column of the simulation ----------
  const tick = () => {
    simT += TICK;
    const prev = mid;
    vel = vel * 0.88 + randn() * 0.2;
    let jump = 0;
    if (Math.random() < 0.014) jump = (Math.random() < 0.5 ? -1 : 1) * (2.5 + Math.random() * 3.5);
    if (mid < 14) vel += 0.06;
    if (mid > ROWS - 14) vel -= 0.06;
    mid = clamp(mid + vel + jump, 4, ROWS - 5);

    // quotes were resting at the start of the tick; a move through them is a fill
    const cBid = bids[head];
    const cAsk = asks[head];
    const lo = Math.min(prev, mid);
    const hi = Math.max(prev, mid);
    const t = simT;
    if (inv < 5 && lo <= cBid) {
      inv += 1;
      cash -= cBid;
      filledBid = true;
      fillTimes.push(t);
      sp[spk] = { c: COLS - 1, r: cBid, age: 0, buy: true };
      spk = (spk + 1) % NS;
    }
    if (inv > -5 && hi >= cAsk) {
      inv -= 1;
      cash += cAsk;
      filledAsk = true;
      fillTimes.push(t);
      sp[spk] = { c: COLS - 1, r: cAsk, age: 0, buy: false };
      spk = (spk + 1) % NS;
    }
    fillTimes = fillTimes.filter((x) => t - x < 60);

    // walls of resting size come and go; the price eats the ones it runs through
    if (walls.length < 6 && Math.random() < 0.08) {
      const side = Math.random() < 0.5 ? -1 : 1;
      walls.push({ r: mid + side * (3 + Math.random() * 18), s: 0.3 + Math.random() * 0.6, life: 60 + Math.random() * 120 });
    }
    walls = walls.filter((w) => {
      w.life -= 1;
      if (Math.abs(w.r - mid) < 1.2) w.s *= 0.55;
      return w.life > 0 && w.s > 0.05;
    });

    head = (head + 1) % COLS;
    for (let r = 0; r < ROWS; r++) {
      const d = Math.abs(r - mid);
      let l = 0.05 + 0.2 * clamp(d / 18) + Math.random() * 0.06;
      walls.forEach((w) => {
        const k = r - w.r;
        l += w.s * Math.exp(-k * k * 0.7);
      });
      if (d < 1.2) l *= 0.25;
      l = clamp(l);
      liq[r] = l;
      data[(r * COLS + head) * 4] = Math.round(l * 255);
    }
    tex.needsUpdate = true;

    // the bot re-quotes around the mid every few ticks, leaning against its inventory; a filled side re-quotes at once
    const prevHead = (head + COLS - 1) % COLS;
    const center = mid - inv * 0.55;
    mids[head] = mid;
    sinceQuote += 1;
    const requote = sinceQuote >= 7;
    if (requote) sinceQuote = 0;
    bids[head] = requote || filledBid ? center - spread / 2 : bids[prevHead];
    asks[head] = requote || filledAsk ? center + spread / 2 : asks[prevHead];
    filledBid = filledAsk = false;
  };

  // fill the past so the first look is a full canyon
  for (let i = 0; i < COLS; i++) tick();
  fillTimes = [];
  inv = 0;
  cash = 0;
  base = 0;

  const draw = (shiftCols: number) => {
    const sh = (shiftCols * (X1 - X0)) / (COLS - 1);
    terrainMat.uniforms.u_head.value = head;
    terrainMat.uniforms.u_shift.value = sh;
    terrainMat.uniforms.u_mid.value = mid;
    for (let c = 0; c < COLS; c++) {
      const k = (head + 1 + c) % COLS;
      const x = colX(c) - sh;
      midLine.pos[c * 3] = x;
      midLine.pos[c * 3 + 1] = rowY(mids[k]);
      midLine.pos[c * 3 + 2] = zAt(c, mids[k]) + 0.03;
      bidLine.pos[c * 3] = askLine.pos[c * 3] = x;
      bidLine.pos[c * 3 + 1] = rowY(bids[k]);
      askLine.pos[c * 3 + 1] = rowY(asks[k]);
      bidLine.pos[c * 3 + 2] = zAt(c, bids[k]) + 0.05;
      askLine.pos[c * 3 + 2] = zAt(c, asks[k]) + 0.05;
      const fadeIn = clamp(c / 18);
      for (let s = 0; s < 2; s++) {
        const i = c * 2 + s;
        rails.pos[i * 3] = x;
        rails.pos[i * 3 + 1] = s ? askLine.pos[c * 3 + 1] : bidLine.pos[c * 3 + 1];
        rails.pos[i * 3 + 2] = s ? askLine.pos[c * 3 + 2] : bidLine.pos[c * 3 + 2];
        const col = s ? MG : CY;
        rails.col[i * 3] = col.r;
        rails.col[i * 3 + 1] = col.g;
        rails.col[i * 3 + 2] = col.b;
        rails.size[i] = c % 2 === 0 ? 0.035 : 0;
        rails.alpha[i] = fadeIn * 0.9;
      }
    }
    midLine.commit();
    bidLine.commit();
    askLine.commit();
    rails.commit();

    sp.forEach((s, i) => {
      const live = s.c >= 0 && s.age < 6;
      const x = colX(s.c) - sh;
      sparks.pos[i * 3] = x;
      sparks.pos[i * 3 + 1] = rowY(s.r);
      sparks.pos[i * 3 + 2] = live ? zAt(Math.max(0, Math.round(s.c)), s.r) + 0.07 : -99;
      const pop = Math.exp(-s.age * 3);
      const col = pop > 0.3 ? LM : s.buy ? CY : MG;
      sparks.col[i * 3] = col.r;
      sparks.col[i * 3 + 1] = col.g;
      sparks.col[i * 3 + 2] = col.b;
      sparks.size[i] = 0.05 + 0.16 * pop;
      sparks.alpha[i] = live ? clamp(1 - s.age / 6) : 0;
    });
    sparks.commit();

    // ladder: bars grow toward the reader from the right edge
    const m = new THREE.Matrix4();
    const col = new THREE.Color();
    const qb = Math.round(bids[head]);
    const qa = Math.round(asks[head]);
    for (let r = 0; r < ROWS; r++) {
      const l = liq[r];
      const len = 0.03 + l * 0.2;
      m.makeScale(len, ((2 * YH) / ROWS) * 0.62, 0.02);
      m.setPosition(X1 + 0.06 + len / 2, rowY(r), 0);
      ladder.setMatrixAt(r, m);
      const mine = r === qb || r === qa;
      col.copy(mine ? LM : r < mid ? CY : MG).multiplyScalar(mine ? 1.2 : 0.25 + 0.75 * l);
      ladder.setColorAt(r, col);
    }
    ladder.instanceMatrix.needsUpdate = true;
    if (ladder.instanceColor) ladder.instanceColor.needsUpdate = true;
  };
  draw(0);

  const equity = () => cash + inv * mid;

  return {
    group,
    tilts: true,
    update: (dt, _time, act) => {
      fade.set(act);
      group.visible = act > 0.01;
      if (!group.visible) return;
      rails.sync();
      sparks.sync();
      if (dt > 0) {
        acc += dt;
        let n = 0;
        while (acc >= TICK && n < 4) {
          acc -= TICK;
          sp.forEach((s) => {
            if (s.c >= 0) s.c -= 1;
          });
          tick();
          n++;
        }
        if (n === 4) acc = 0;
        sp.forEach((s) => (s.age += dt));
      }
      draw(acc / TICK);
    },
    set: (k, v) => {
      if (k === 'spread') {
        spread = clamp(Number(v), 1, 24);
        base = equity();
        fillTimes = [];
      }
    },
    readout: () => ({
      spread,
      fills: fillTimes.length,
      inventory: inv,
      pnl: Math.round((equity() - base) * 10) / 10,
      edge: spread / 2,
    }),
    dispose: () => {
      disposeGroup(group);
      tex.dispose();
    },
  };
};
