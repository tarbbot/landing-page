import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { reducedMotion } from '../landing/fx';
import { wordZ, zMetrics } from '../cinema/glyphs';
import { LEVELS, watchBook, type Slice } from './book';

// The page's particles, one point cloud behind the content, positioned in the vertex shader in screen pixels:
//   start    spores pour out of the centre of the Z in the header logo, and some keep flowing out of it
//   hero     most of them draw the live order book: a bar per price level, buyers on the left and sellers on the
//            right, the spread between them; every second a new reading enters and the older ones recede as faint lines
//   scroll   the relief comes apart and they drift across the page, with parallax, around the cursor
//   footer   at the end of the page they fly in and fill the Z of the ZNIT.IO wordmark
// The scroll says where they should be; they get there at their own pace (chase, below), so a fast scroll, or a jump
// to the end of the page, still shows the whole flight. The page's scroll itself is never slowed down.
const ROWS = 32; // readings kept, about half a minute of the book

const VERT = /* glsl */ `
attribute vec4 a_seed;
attribute vec2 a_z;
uniform vec2 u_res, u_L, u_Zc, u_mouse;
uniform float u_time, u_dpr, u_f, u_zs, u_scroll;
uniform sampler2D u_book;   // one row per slice, a ring: bids in the left half, asks in the right, spread outwards
uniform vec4 u_stage;       // the relief's box on screen: centre x and y, width, height
uniform vec2 u_look;        // the cursor, -1 to 1, turning the relief a little
uniform float u_form, u_head;
varying vec3 v_col;
varying float v_a;
const float TAU = 6.2831853;
const float PI = 3.14159265;

vec2 arcTo(vec2 a, vec2 b, float q, float bend) {
  vec2 d = b - a;
  return mix(a, b, q) + vec2(-d.y, d.x) * sin(q * PI) * bend;
}

const float LV = ${LEVELS}.0;
const float ROWS = ${ROWS}.0;
const float LINES = 12.0;

// a spore's place in the chart: xy on screen, z how far back (0 front, 1 back), w its brightness. In front, the book
// right now as bars, one per price level, filled from the ground up; behind it, its last half minute as faint lines.
vec4 relief(vec4 sd) {
  float front = step(sd.y, 0.55);
  float side = sd.x < 0.5 ? -1.0 : 1.0;
  float out01 = abs(sd.x - 0.5) * 2.0;
  float lv = min(floor(out01 * LV), LV - 1.0);
  float bar = (lv + 0.5 + (fract(out01 * LV) - 0.5) * 0.62) / LV;
  float line = mix((1.0 + floor((sd.y - 0.55) / 0.45 * LINES)) / LINES, 0.0, front);
  float x = mix(out01, bar, front);
  float col = (0.5 + mix(out01 * (LV - 1.0), lv, front)) / (2.0 * LV) + (side > 0.0 ? 0.5 : 0.0);
  float row = (u_head - line * (ROWS - 3.0) + 0.5) / ROWS;
  float h = max(0.03, texture2D(u_book, vec2(col, row)).r);
  // more of a bar's spores near its top, so its edge reads
  float up = mix(1.0, 1.0 - pow(fract(sd.y * 91.7), 1.7), front);
  vec3 q = vec3(side * (0.045 + x * 0.955), h * up * 0.62 - 0.3, line * 1.1 - 0.3);
  float yaw = -0.16 + sin(u_time * 0.13) * 0.03 + u_look.x * 0.12;
  float pitch = 0.3 + u_look.y * 0.05;
  float cy = cos(yaw), syw = sin(yaw), cp = cos(pitch), sp = sin(pitch);
  q = vec3(q.x * cy + q.z * syw, q.y, q.z * cy - q.x * syw);
  q = vec3(q.x, q.y * cp + q.z * sp, q.z * cp - q.y * sp);
  float persp = 1.0 / (1.0 + 0.32 * q.z);
  float k = min(u_stage.z / 2.2, u_stage.w / 1.0);
  return vec4(u_stage.xy + vec2(q.x, -q.y) * k * persp, line, mix(0.3 * (1.0 - 0.75 * line), 0.55 + 0.45 * up, front));
}

void main() {
  // where each spore lives: spread over the screen, rising slowly, nearer ones moving more with the scroll
  float span = u_res.y + 160.0;
  float depth = 0.25 + a_seed.z * 0.75;
  float sy = mod(a_seed.y * span - u_scroll * 0.14 * depth - u_time * (4.0 + 10.0 * a_seed.w), span) - 80.0;
  float sx = a_seed.x * u_res.x + sin(u_time * 0.15 + a_seed.w * TAU) * 40.0 * depth + sin(sy * 0.004 + a_seed.z * TAU) * 30.0;
  vec2 ps = vec2(sx, sy);

  // the ones that build the relief: all but the stream that keeps leaving the logo; they let go one by one
  float member = step(a_seed.w, 0.68) * step(1.0, u_stage.w);
  float qf = member * smoothstep(0.0, 1.0, clamp(u_form * 1.6 - a_seed.z * 0.6, 0.0, 1.0));
  vec4 rl = relief(a_seed);
  ps = mix(ps, arcTo(ps, rl.xy, qf, (a_seed.w - 0.34) * 0.8), step(0.0001, qf));

  // they come out of the centre of the Z in the header logo. Most leave once, in the first seconds, and stay;
  // a quarter keep flowing out of it, in a loop, and fade as they arrive.
  float stream = step(0.68, a_seed.w);
  float flight = 1.4 + 1.8 * a_seed.x;
  float birth = a_seed.y * 3.2;
  float qOnce = clamp((u_time - birth) / flight, 0.0, 1.0);
  float T = 5.0 + 5.0 * a_seed.x;
  float ph = fract((u_time + a_seed.y * T) / T);
  float qLoop = clamp(ph / 0.7, 0.0, 1.0);
  float qb = mix(qOnce, qLoop, stream);
  float eb = 1.0 - pow(1.0 - qb, 2.2);
  vec2 jet = u_L + vec2(cos(a_seed.z * TAU), sin(a_seed.z * TAU)) * 4.0;
  vec2 p = arcTo(jet, ps, eb, (a_seed.z - 0.5) * 0.7);
  float born = mix(step(birth, u_time), 1.0, stream);
  float fadeLoop = mix(1.0, smoothstep(1.0, 0.7, ph) * smoothstep(0.0, 0.05, ph), stream);

  // the Z of the footer wordmark, filled from the bottom up
  vec2 zp = u_Zc + vec2(a_z.x, -a_z.y) * u_zs + vec2(sin(u_time * 0.9 + a_seed.x * TAU), cos(u_time * 0.8 + a_seed.y * TAU)) * 0.8;
  float order = (a_z.y * 0.5 + 0.5) * 0.75 + a_seed.x * 0.25;
  float qz = smoothstep(0.0, 1.0, clamp(u_f * 1.9 - order * 0.9, 0.0, 1.0));
  p = mix(p, arcTo(p, zp, qz, (a_seed.w - 0.5) * 0.6), step(0.0001, qz));

  // cursor: a pull with a swirl
  vec2 dm = p - u_mouse;
  float d2 = dot(dm, dm);
  float f = exp(-d2 / (2.0 * 110.0 * 110.0)) * (1.0 - qz * 0.85) * eb;
  vec2 dn = dm / (sqrt(d2) + 0.001);
  p += -dn * f * 22.0 + vec2(-dn.y, dn.x) * f * 16.0;

  gl_Position = vec4(p.x / u_res.x * 2.0 - 1.0, 1.0 - p.y / u_res.y * 2.0, 0.0, 1.0);
  float size = (2.0 + 3.2 * a_seed.z * a_seed.z) * mix(1.25, 1.0, eb) * mix(1.0, 1.15, max(qz, qf));
  gl_PointSize = size * u_dpr * (1.0 + 0.5 * f);

  // one accent, white as they leave the logo, some grey dust
  vec3 acc = vec3(0.21, 0.88, 0.93);
  vec3 col = mix(vec3(1.0), acc, smoothstep(0.0, 0.5, eb));
  col = mix(col, vec3(0.55, 0.6, 0.64), step(0.55, a_seed.w) * (1.0 - stream) * 0.85 * eb * (1.0 - qz));
  // bids in the accent, asks in white: green and red stay for gains and losses
  col = mix(col, a_seed.x < 0.5 ? acc : vec3(0.86, 0.93, 0.96), qf);
  col = mix(col, mix(acc, vec3(1.0), 0.2), qz);
  v_col = col;
  float tw = 0.4 + 0.6 * (0.5 + 0.5 * sin(u_time * (1.0 + 3.0 * a_seed.x) + a_seed.y * TAU));
  float edge = mix(1.0, smoothstep(-80.0, 40.0, sy) * smoothstep(u_res.y + 80.0, u_res.y - 40.0, sy), step(0.999, eb) * (1.0 - qf));
  // drifting, they are dust behind the text: dim, and the relief's extra ones rest until the footer calls them
  float rest = 0.36 * mix(1.0, step(0.3, a_seed.w), member);
  float aS = mix(1.0, mix(rest, rl.w, qf), smoothstep(0.0, 0.6, eb)) * edge * born * fadeLoop;
  v_a = mix(aS, 0.7, qz) * mix(tw, 1.0, max(qz * 0.6, qf * 0.75));
}
`;

const FRAG = /* glsl */ `
precision mediump float;
varying vec3 v_col;
varying float v_a;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = (1.0 - smoothstep(0.0, 1.0, d)) * v_a;
  gl_FragColor = vec4(v_col * a * 1.3, 1.0);
}
`;

const BG = 0x08090b;

// A value that follows its target with inertia: it eases in and out, and never moves faster than `max` a second.
const chase = (smooth: number) => {
  let v = 0;
  return (x: number, target: number, max: number, dt: number) => {
    if (dt <= 0) return x;
    const w = 2 / smooth;
    const e = 1 / (1 + w * dt + 0.48 * (w * dt) ** 2 + 0.235 * (w * dt) ** 3);
    const d = Math.max(-max * smooth, Math.min(max * smooth, x - target));
    const k = (v + w * d) * dt;
    v = (v - w * k) * e;
    const next = x - d + (d + k) * e;
    if (target > x !== next > target) return next;
    v = 0; // it would run past the target: stop on it
    return target;
  };
};
const DRIFT_MAX = 3500; // px of scroll a second the dust follows; faster than that it would only flicker

const Spores: React.FC = () => {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let gl: THREE.WebGLRenderer;
    try {
      gl = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
    } catch {
      return;
    }
    const calm = reducedMotion();
    const small = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900;
    const count = small ? 4200 : 10000;
    gl.setClearColor(BG, 1);
    gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
    gl.domElement.setAttribute('aria-hidden', 'true');
    el.appendChild(gl.domElement);

    const geo = new THREE.BufferGeometry();
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    const zz = new Float32Array(count * 2);
    const zAttr = new THREE.BufferAttribute(zz, 2);
    const fillZ = () => {
      const pts = wordZ();
      for (let i = 0; i < count; i++) {
        const z = pts[(Math.random() * pts.length) | 0];
        zz[i * 2] = z.x;
        zz[i * 2 + 1] = z.y;
      }
      zAttr.needsUpdate = true;
    };
    fillZ();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('a_seed', new THREE.BufferAttribute(seed, 4));
    geo.setAttribute('a_z', zAttr);

    const v2 = (x = 0, y = 0) => ({ value: new THREE.Vector2(x, y) });
    const f = (value = 0) => ({ value });
    const u = {
      u_res: v2(1, 1), u_L: v2(40, 40), u_Zc: v2(-1e4, -1e4), u_mouse: v2(-1e5, -1e5),
      u_time: f(), u_dpr: f(1), u_f: f(), u_zs: f(60), u_scroll: f(),
      u_book: { value: null as THREE.DataTexture | null }, u_stage: { value: new THREE.Vector4() }, u_look: v2(), u_form: f(), u_head: f(ROWS - 1),
    };

    // ---------- the order book as a texture: a ring of slices, the newest at `rows` ----------
    const cells = new Uint8Array(ROWS * LEVELS * 2);
    const book = new THREE.DataTexture(cells, LEVELS * 2, ROWS, THREE.RedFormat, THREE.UnsignedByteType);
    book.wrapT = THREE.RepeatWrapping;
    book.magFilter = book.minFilter = THREE.LinearFilter;
    let rows = ROWS - 1;
    const put = (row: number, s: Slice) => {
      const at = (row % ROWS) * LEVELS * 2;
      for (let i = 0; i < LEVELS; i++) {
        cells[at + i] = Math.round(s.bids[i] * 255);
        cells[at + LEVELS + i] = Math.round(s.asks[i] * 255);
      }
      book.needsUpdate = true;
    };
    // until the real book arrives, a plain even valley: a shape, not a claim about the market (no caption shows)
    for (let k = 0; k < ROWS; k++) {
      const side = (ph: number) => Array.from({ length: LEVELS }, (_, i) => Math.pow((i + 1) / LEVELS, 1.3) * (0.78 + 0.16 * Math.sin(k * 0.45 + i * 0.3 + ph)));
      put(k, { bids: side(0), asks: side(2) });
    }
    u.u_book.value = book;
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(points);
    const camera = new THREE.Camera();

    // ---------- measures: the header logo on screen, the Z of the footer wordmark in page coordinates ----------
    let W = 1;
    let H = 1;
    let zm = zMetrics();
    const foot = { ok: false, x: 0, pageY: 0, half: 0 };
    // the box the hero leaves for the relief (.zs-hero-stage), in page coordinates; too small a box, no relief
    const stageEl = document.querySelector<HTMLElement>('.zs-hero-stage');
    const panel = stageEl?.parentElement; // .zs-book, with the labels
    const stage = { ok: false, x: 0, pageY: 0, w: 0, h: 0 };
    const measure = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      gl.setSize(W, H);
      u.u_res.value.set(W, H);
      u.u_dpr.value = gl.getPixelRatio();
      // the header is sticky: the centre of its logo stays put on screen
      const lr = document.querySelector('.nav-logo')?.getBoundingClientRect();
      if (lr && lr.width) u.u_L.value.set(lr.left + lr.width / 2, Math.max(0, lr.top) + lr.height / 2);
      const sr = stageEl?.getBoundingClientRect();
      stage.ok = !!sr && sr.width > 200 && sr.height > 80;
      if (sr) Object.assign(stage, { x: sr.left + sr.width / 2, pageY: sr.top + window.scrollY + sr.height / 2, w: sr.width, h: sr.height });
      panel?.classList.toggle('is-off', !stage.ok);
      const word = document.querySelector('.zs-foot-word');
      const ch = word?.firstChild;
      foot.ok = !!zm && !!word && !!ch && ch.nodeType === 3;
      if (!foot.ok || !zm || !word || !ch) return;
      const rg = document.createRange();
      rg.setStart(ch, 0);
      rg.setEnd(ch, 1);
      const r = rg.getBoundingClientRect();
      const fs = parseFloat(getComputedStyle(word).fontSize);
      foot.x = r.left + (zm.left + zm.w / 2) * fs;
      foot.pageY = r.top + window.scrollY + (zm.asc - zm.top + zm.h / 2) * fs;
      foot.half = (zm.h * fs) / 2;
    };
    measure();
    // the Z is sampled from Space Grotesk: sample and measure again once the font is in
    document.fonts
      ?.load('700 100px "Space Grotesk"')
      .then(() => {
        zm = zMetrics();
        fillZ();
        measure();
        need = true;
      })
      .catch(() => undefined);
    // the page changes height (a strategy opens, the language changes): the footer moves with it
    const ro = new ResizeObserver(() => {
      measure();
      need = true;
    });
    ro.observe(document.body);
    if (stageEl) ro.observe(stageEl);

    // ---------- the live book, only while the hero is on screen ----------
    let stopFeed: (() => void) | null = null;
    const feed = (on: boolean) => {
      if (calm || !stage.ok) on = false;
      if (on === !!stopFeed) return;
      if (on) {
        stopFeed = watchBook(
          (s) => put(++rows, s),
          (live) => panel?.classList.toggle('is-live', live)
        );
      } else {
        stopFeed?.();
        stopFeed = null;
        panel?.classList.remove('is-live');
      }
    };

    // ---------- loop ----------
    let raf = 0;
    let need = true;
    const mouse = { x: -1e5, y: -1e5, tx: -1e5, ty: -1e5 };
    const t0 = performance.now();
    let last = t0;
    let fz = 0; // the Z's fill, as shown
    let form = -1; // the chart's, as shown; -1 until the first frame, which takes it as it is
    const chaseZ = chase(0.14);
    const chaseForm = chase(0.14);
    let lastY = window.scrollY;
    let drift = lastY; // the scroll the dust has followed
    let driftV = 0;
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const y = window.scrollY;
      // with reduced motion, one still frame with every spore already out
      u.u_time.value = calm ? 30 : (now - t0) / 1000;
      // the dust takes the scroll's speed, up to a limit, and coasts to a stop
      if (dt > 0) driftV += (Math.max(-DRIFT_MAX, Math.min(DRIFT_MAX, (y - lastY) / dt)) - driftV) * (1 - Math.exp(-dt / 0.12));
      lastY = y;
      drift = calm ? y : drift + driftV * dt;
      u.u_scroll.value = drift;
      const maxY = Math.max(1, document.documentElement.scrollHeight - H);
      const span = Math.min(H * 0.8, maxY);
      const target = foot.ok ? Math.min(1, Math.max(0, (y - (maxY - span)) / span)) : 0;
      // at the fastest, about 1.5 s to fill and 1 s to let go
      fz = calm ? target : chaseZ(fz, target, target > fz ? 0.65 : 1, dt);
      u.u_f.value = fz;
      // a fast scroll takes the Z far off screen while its spores still hold it: they leave from just past the edge
      u.u_Zc.value.set(foot.x, Math.min(foot.pageY - y, H + foot.half * 1.2));
      u.u_zs.value = foot.half;
      mouse.x += (mouse.tx - mouse.x) * 0.15;
      mouse.y += (mouse.ty - mouse.y) * 0.15;
      u.u_mouse.value.set(mouse.x, mouse.y);
      // the relief: whole at the top of the page, gone by the time the hero has scrolled away
      const whole = stage.ok ? Math.min(1, Math.max(0, 1 - (y - H * 0.06) / (H * 0.62))) : 0;
      form = calm || form < 0 ? whole : chaseForm(form, whole, 0.85, dt);
      u.u_form.value = form;
      // same as the Z: never further than just above the screen
      u.u_stage.value.set(stage.x, Math.max(stage.pageY - y, -stage.h * 0.6), stage.w, stage.ok ? stage.h : 0);
      const seen = mouse.x > -1e4;
      const look = u.u_look.value;
      look.x += ((seen ? (mouse.x / W) * 2 - 1 : 0) - look.x) * 0.05;
      look.y += ((seen ? (mouse.y / H) * 2 - 1 : 0) - look.y) * 0.05;
      // a new reading slides in over about a second
      u.u_head.value += Math.min(rows - u.u_head.value, dt * Math.max(1, rows - u.u_head.value));
      feed(y < H && !document.hidden);
      gl.render(scene, camera);
      need = false;
      if (!calm && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && (need || !calm)) raf = requestAnimationFrame(frame);
    };
    const onScroll = () => {
      need = true;
      if (document.hidden) feed(false);
      kick();
    };
    const onResize = () => {
      measure();
      onScroll();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (mouse.x < -1e4) {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
      }
      mouse.tx = e.clientX;
      mouse.ty = e.clientY;
    };
    const onLeave = () => {
      mouse.tx = mouse.ty = mouse.x = mouse.y = -1e5;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    if (!calm) {
      window.addEventListener('pointermove', onMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
    }
    document.addEventListener('visibilitychange', onScroll);
    kick();

    return () => {
      if (raf) cancelAnimationFrame(raf);
      feed(false);
      ro.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onScroll);
      book.dispose();
      geo.dispose();
      mat.dispose();
      gl.dispose();
      gl.domElement.remove();
    };
  }, []);

  return <div ref={host} className="zs-spores" aria-hidden="true" />;
};

export default Spores;
