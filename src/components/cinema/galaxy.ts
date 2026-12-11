import * as THREE from 'three';
import { Pt } from './glyphs';

// One point cloud tells the whole story. Every position is computed in the vertex shader from a handful of
// uniforms, so the CPU cost is constant whatever the count:
//   u_h / u_g   the spiral disk of the hero is pulled into the black hole and swallowed, particle by particle
//   u_e         the hole gives them back: spores ejected along curved paths that fill the volume ahead
//   u_z         they fly in and fill a 3D Z, bottom first
//   u_l         a few of them draw the header logo while the page sits at the top
// Gravitational lensing and the cursor act in screen space, after projection.
const VERT = /* glsl */ `
attribute vec4 a_seed;
attribute vec3 a_z;
attribute vec2 a_l;
uniform float u_time, u_spin, u_gR, u_h, u_g, u_e, u_z, u_l, u_burst, u_px, u_dpr, u_hR, u_S, u_aspect, u_lens, u_zs, u_ls, u_near, u_f, u_zs2;
uniform vec3 u_G, u_B, u_Zc, u_cloudC, u_cloudH, u_lc, u_tint, u_Bn;
uniform mat3 u_Gm, u_Bm, u_Zm, u_lm, u_Zm2;
uniform vec3 u_Zc2;
uniform vec2 u_mouse;
uniform float u_Bd;
varying vec3 v_col;
varying float v_a;
const float TAU = 6.2831853;
const float PI = 3.14159265;

vec3 arcTo(vec3 from, vec3 to, float q, float bend) {
  vec3 d = to - from;
  vec3 side = cross(d, vec3(0.0, 1.0, 0.0));
  float sl = length(side);
  side = sl > 1e-3 ? side / sl : vec3(1.0, 0.0, 0.0);
  return mix(from, to, q) + side * length(d) * sin(q * PI) * bend;
}

void main() {
  // hero: a three armed spiral disk in its own tilted plane, turning
  float r = pow(a_seed.x, 0.55);
  float arm = floor(a_seed.y * 3.0);
  float ang = r * 5.5 + arm * TAU / 3.0 + (a_seed.z - 0.5) * 0.95 * (1.0 - 0.35 * r) + u_time * 0.12 / (0.35 + r) + u_spin / (0.5 + r);
  vec3 d = vec3(cos(ang) * r, (a_seed.w - 0.5) * 0.16 * (1.0 - r * 0.7), sin(ang) * r) * u_gR;
  vec3 p = u_G + u_Gm * d;

  // swallowed once: each particle starts on a wide ring around the hole and spirals in as u_g grows
  float R0 = u_hR * (2.2 + 6.5 * a_seed.x);
  float a0 = a_seed.w * 0.62;
  float pI = smoothstep(a0, a0 + 0.38, u_g);
  float rr = R0 * pow(1.0 - pI, 1.35);
  float th = a_seed.y * TAU + pI * (1.4 + 2.6 * a_seed.z) + u_time * 0.06 / (0.4 + (R0 / u_hR) * 0.15);
  vec3 ph = u_B + u_Bm * vec3(cos(th) * rr, (a_seed.z - 0.5) * rr * 0.05, sin(th) * rr);
  p = mix(p, ph, u_h);

  // spores: out of the hole, along curved paths, into the volume the camera flies through
  vec3 cloud = u_cloudC + (vec3(a_seed.x, fract(a_seed.y * 7.31), fract(a_seed.z * 5.17)) * 2.0 - 1.0) * u_cloudH;
  cloud += u_S * 0.04 * vec3(sin(u_time * 0.3 + a_seed.z * TAU), cos(u_time * 0.27 + a_seed.w * TAU), sin(u_time * 0.22 + a_seed.x * TAU));
  float qe = smoothstep(0.0, 1.0, clamp(u_e * 1.6 - a_seed.y * 0.6, 0.0, 1.0));
  vec3 pe = arcTo(u_B + (a_seed.xyz - 0.5) * u_hR * 0.2, cloud, qe, (a_seed.z - 0.5) * 0.5);
  p = mix(p, pe, smoothstep(0.0, 0.03, qe));

  // the brand mark: a point of the Z for each particle, filled from the bottom up
  vec3 zp = u_Zc + u_Zm * (vec3(a_z.xy, a_z.z * 0.16) * u_zs) + u_S * 0.004 * vec3(sin(u_time * 0.9 + a_seed.x * TAU), cos(u_time * 0.8 + a_seed.y * TAU), 0.0);
  // last scroll: the whole Z flies onto the Z of the ZNIT.IO wordmark in the footer and lies flat on it
  vec3 zf = u_Zc2 + u_Zm2 * vec3(a_z.xy * u_zs2, 0.0);
  float qf = smoothstep(0.0, 1.0, clamp(u_f * 1.7 - (0.5 - a_z.y * 0.5) * 0.45 - a_seed.y * 0.25, 0.0, 1.0));
  zp = mix(zp, arcTo(zp, zf, qf, (a_seed.w - 0.5) * 0.35), step(0.0001, qf));
  float order = (a_z.y * 0.5 + 0.5) * 0.75 + a_seed.x * 0.25;
  float qz = smoothstep(0.0, 1.0, clamp(u_z * 1.9 - order * 0.9, 0.0, 1.0));
  p = mix(p, arcTo(p, zp, qz, (a_seed.w - 0.5) * 0.6), step(0.0001, qz));
  float vis = max(1.0 - pI * u_h, smoothstep(0.0, 0.25, qe));

  // the header logo: the smallest particles draw the mark while the page sits at the top
  float isL = step(a_seed.z, 0.07);
  float ql = smoothstep(0.0, 1.0, clamp(u_l * 1.7 - a_seed.x * 0.7, 0.0, 1.0)) * isL;
  // the mark breathes: every point jitters a little, and some of them drift off as spores and come back
  vec2 jit = vec2(sin(u_time * 1.3 + a_seed.x * TAU), cos(u_time * 1.1 + a_seed.y * TAU)) * 0.035;
  float isSp = step(fract(a_seed.w * 13.7), 0.2);
  float spT = fract(u_time * (0.18 + 0.14 * a_seed.x) + a_seed.y);
  float spA = a_seed.z * 97.0 + a_seed.w * TAU;
  vec2 spore = vec2(cos(spA), sin(spA)) * (0.15 + 1.1 * spT) + vec2(0.0, 0.35 * spT * spT);
  vec3 lp = u_lc + u_lm * vec3((a_l + jit + spore * isSp) * u_ls, 0.0);
  p = mix(p, arcTo(p, lp, ql, (a_seed.w - 0.5) * 0.4), step(0.0001, ql));

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mv;
  float depth = -mv.z;
  vec2 ndc = clip.xy / clip.w;

  // lensing: whatever sits behind the hole is pushed out of its shadow and bunched into an Einstein ring
  if (u_lens > 0.001 && depth > u_Bd) {
    vec2 dh = (ndc - u_Bn.xy) * vec2(u_aspect, 1.0);
    float rl = max(length(dh), 1e-4);
    float Rs = u_Bn.z;
    ndc += (dh / rl) * (Rs * Rs / rl) * u_lens / vec2(u_aspect, 1.0);
  }

  // cursor: particles fall toward it with a swirl; a click scatters them
  vec2 dm = (ndc - u_mouse) * vec2(u_aspect, 1.0);
  float d2 = dot(dm, dm);
  float f = exp(-d2 / (2.0 * 0.13 * 0.13)) * (1.0 - 0.9 * ql) * (1.0 - qz * 0.7);
  vec2 dn = dm / (sqrt(d2) + 0.001);
  vec2 push = -dn * f * 0.06 + vec2(-dn.y, dn.x) * f * 0.04 + dn * u_burst * (0.15 + 0.6 * a_seed.x) * 0.5;
  ndc += push / vec2(u_aspect, 1.0);

  gl_Position = vec4(ndc * clip.w, clip.z, clip.w);
  float size = (2.0 + 3.4 * a_seed.z * a_seed.z) * mix(1.0, 0.9, ql) * mix(1.0, 1.9, qz) * mix(1.0, 0.5, qf);
  gl_PointSize = clamp(u_dpr * size * 1.35 * u_px / max(depth, 1.0) * (1.0 + 0.6 * f) * mix(0.45, 1.0, vis), 0.0, 26.0 * u_dpr);

  vec3 cy = vec3(0.13, 0.9, 1.0);
  vec3 vi = vec3(0.55, 0.36, 0.96);
  vec3 mg = vec3(1.0, 0.24, 0.81);
  vec3 lm = vec3(0.71, 1.0, 0.23);
  vec3 col = mix(mix(cy, vi, smoothstep(0.0, 0.7, r)), mg, smoothstep(0.55, 1.0, r) * 0.8);
  col = mix(col, lm, step(0.965, a_seed.w));
  col = mix(col, vec3(1.0), (1.0 - r) * 0.5 * (1.0 - qe));
  col = mix(col, u_tint, 0.18);
  // the header logo glows violet to pink like the Z at the end; dim per point, since the small mark packs its
  // points so densely that brighter ones add up to white
  float gt = clamp(0.5 + 0.3 * (a_l.x - a_l.y), 0.0, 1.0);
  vec3 lcol = mix(vi, mg, smoothstep(0.2, 0.8, gt));
  col = mix(col, lcol * 0.4, ql);
  float zt = clamp(0.5 + 0.3 * (a_z.x - a_z.y), 0.0, 1.0);
  vec3 zcol = zt < 0.55 ? mix(cy, vi, zt / 0.55) : mix(vi, mg, (zt - 0.55) / 0.45);
  col = mix(col, zcol * 1.6, qz * 0.9);
  col = mix(col, vec3(1.0), (1.0 - vis) * 0.7);
  v_col = col;
  float tw = 0.35 + 0.65 * (0.5 + 0.5 * sin(u_time * (1.0 + 3.0 * a_seed.x) + a_seed.y * TAU));
  // fade what comes too close to the lens, so nothing fills the screen as the camera flies through
  float nearFade = smoothstep(u_near * 0.15, u_near, depth);
  float spFade = mix(1.0, sin(spT * PI) * (1.0 - spT), isSp);
  v_a = mix(mix(tw, 1.0, qz * 0.5), mix(tw, 1.0, 0.55) * spFade, ql) * mix(1.0, 0.85, qe) * mix(vis, 1.0, ql) * mix(nearFade, 1.0, ql);
}
`;

const FRAG = /* glsl */ `
varying vec3 v_col;
varying float v_a;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = 1.0 - smoothstep(0.0, 1.0, d);
  gl_FragColor = vec4(v_col * 1.25 * a * v_a, 1.0);
}
`;

export const makeGalaxy = (count: number, zPts: Pt[], logoPts: Pt[]) => {
  const g = new THREE.BufferGeometry();
  const seed = new Float32Array(count * 4);
  const zz = new Float32Array(count * 3);
  const ll = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random();
    const l = logoPts[(Math.random() * logoPts.length) | 0];
    ll[i * 2] = l.x;
    ll[i * 2 + 1] = l.y;
  }
  const zAttr = new THREE.BufferAttribute(zz, 3);
  const fillZ = (pts: Pt[]) => {
    for (let i = 0; i < count; i++) {
      const z = pts[(Math.random() * pts.length) | 0];
      zz[i * 3] = z.x;
      zz[i * 3 + 1] = z.y;
      zz[i * 3 + 2] = Math.random() * 2 - 1;
    }
    zAttr.needsUpdate = true;
  };
  fillZ(zPts);
  // positions are computed in the shader; this attribute only gives three.js a vertex count
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('a_seed', new THREE.BufferAttribute(seed, 4));
  g.setAttribute('a_z', zAttr);
  g.setAttribute('a_l', new THREE.BufferAttribute(ll, 2));

  const v3 = () => ({ value: new THREE.Vector3() });
  const m3 = () => ({ value: new THREE.Matrix3() });
  const f = (value = 0) => ({ value });
  const uniforms = {
    u_time: f(), u_spin: f(), u_gR: f(1), u_h: f(), u_g: f(), u_e: f(), u_z: f(), u_l: f(), u_burst: f(), u_px: f(1), u_dpr: f(1),
    u_hR: f(1), u_S: f(1), u_aspect: f(1), u_lens: f(), u_zs: f(1), u_ls: f(1), u_f: f(), u_zs2: f(1), u_Zc2: v3(), u_Zm2: m3(), u_near: f(1), u_Bd: f(1e9),
    u_G: v3(), u_B: v3(), u_Zc: v3(), u_cloudC: v3(), u_cloudH: v3(), u_lc: v3(), u_tint: { value: new THREE.Vector3(0.55, 0.36, 0.96) }, u_Bn: v3(),
    u_Gm: m3(), u_Bm: m3(), u_Zm: m3(), u_lm: m3(),
    u_mouse: { value: new THREE.Vector2(9, 9) },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.renderOrder = 2;
  return { points, uniforms, fillZ };
};
