import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { reducedMotion } from '../landing/fx';
import { wordZ, zMetrics } from '../cinema/glyphs';

// The page's particles, one point cloud behind the content, positioned in the vertex shader in screen pixels:
//   start    spores pour out of the centre of the Z in the header logo, and some keep flowing out of it
//   scroll   they drift across the page, with parallax, around the cursor
//   footer   at the end of the page they fly in and fill the Z of the ZNIT.IO wordmark
const VERT = /* glsl */ `
attribute vec4 a_seed;
attribute vec2 a_z;
uniform vec2 u_res, u_L, u_Zc, u_mouse;
uniform float u_time, u_dpr, u_f, u_zs, u_scroll;
varying vec3 v_col;
varying float v_a;
const float TAU = 6.2831853;
const float PI = 3.14159265;

vec2 arcTo(vec2 a, vec2 b, float q, float bend) {
  vec2 d = b - a;
  return mix(a, b, q) + vec2(-d.y, d.x) * sin(q * PI) * bend;
}

void main() {
  // where each spore lives: spread over the screen, rising slowly, nearer ones moving more with the scroll
  float span = u_res.y + 160.0;
  float depth = 0.25 + a_seed.z * 0.75;
  float sy = mod(a_seed.y * span - u_scroll * 0.14 * depth - u_time * (4.0 + 10.0 * a_seed.w), span) - 80.0;
  float sx = a_seed.x * u_res.x + sin(u_time * 0.15 + a_seed.w * TAU) * 40.0 * depth + sin(sy * 0.004 + a_seed.z * TAU) * 30.0;
  vec2 ps = vec2(sx, sy);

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
  float size = (2.0 + 3.2 * a_seed.z * a_seed.z) * mix(1.25, 1.0, eb) * mix(1.0, 1.15, qz);
  gl_PointSize = size * u_dpr * (1.0 + 0.5 * f);

  // one accent, white as they leave the logo, some grey dust
  vec3 acc = vec3(0.21, 0.88, 0.93);
  vec3 col = mix(vec3(1.0), acc, smoothstep(0.0, 0.5, eb));
  col = mix(col, vec3(0.55, 0.6, 0.64), step(0.55, a_seed.w) * (1.0 - stream) * 0.85 * eb * (1.0 - qz));
  col = mix(col, mix(acc, vec3(1.0), 0.2), qz);
  v_col = col;
  float tw = 0.4 + 0.6 * (0.5 + 0.5 * sin(u_time * (1.0 + 3.0 * a_seed.x) + a_seed.y * TAU));
  float edge = mix(1.0, smoothstep(-80.0, 40.0, sy) * smoothstep(u_res.y + 80.0, u_res.y - 40.0, sy), step(0.999, eb));
  float aS = mix(1.0, 0.42, smoothstep(0.0, 0.6, eb)) * edge * born * fadeLoop;
  v_a = mix(aS, 1.0, qz) * mix(tw, 1.0, qz * 0.6);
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
    const count = small ? 2600 : 6500;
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
    };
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
    const measure = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      gl.setSize(W, H);
      u.u_res.value.set(W, H);
      u.u_dpr.value = gl.getPixelRatio();
      // the header is sticky: the centre of its logo stays put on screen
      const lr = document.querySelector('.nav-logo')?.getBoundingClientRect();
      if (lr && lr.width) u.u_L.value.set(lr.left + lr.width / 2, Math.max(0, lr.top) + lr.height / 2);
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

    // ---------- loop ----------
    let raf = 0;
    let need = true;
    const mouse = { x: -1e5, y: -1e5, tx: -1e5, ty: -1e5 };
    const t0 = performance.now();
    let last = t0;
    let fz = 0; // the Z's fill as shown: it chases the scroll at a capped pace, so a fast scroll still shows the flight
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const y = window.scrollY;
      // with reduced motion, one still frame with every spore already out
      u.u_time.value = calm ? 30 : (now - t0) / 1000;
      u.u_scroll.value = y;
      const maxY = Math.max(1, document.documentElement.scrollHeight - H);
      const span = Math.min(H * 0.8, maxY);
      const target = foot.ok ? Math.min(1, Math.max(0, (y - (maxY - span)) / span)) : 0;
      // about 1.5 s to fill from empty, about 0.8 s to let go
      const step = target > fz ? 0.65 * dt : 1.25 * dt;
      fz = calm ? target : fz + Math.max(-step, Math.min(step, target - fz));
      u.u_f.value = fz;
      u.u_Zc.value.set(foot.x, foot.pageY - y);
      u.u_zs.value = foot.half;
      mouse.x += (mouse.tx - mouse.x) * 0.15;
      mouse.y += (mouse.ty - mouse.y) * 0.15;
      u.u_mouse.value.set(mouse.x, mouse.y);
      gl.render(scene, camera);
      need = false;
      if (!calm && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && (need || !calm)) raf = requestAnimationFrame(frame);
    };
    const onScroll = () => {
      need = true;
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
      ro.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onScroll);
      geo.dispose();
      mat.dispose();
      gl.dispose();
      gl.domElement.remove();
    };
  }, []);

  return <div ref={host} className="zs-spores" aria-hidden="true" />;
};

export default Spores;
