import * as THREE from 'three';

// Shared pieces for the chapter instruments: the 3D machines the strategy, simulator and venue chapters show.
// Each instrument lives in a local box about [-1, 1] wide; world.ts places and scales it next to its panel.

export type Readout = Record<string, number | string | boolean>;

export interface Instrument {
  group: THREE.Group;
  // dt in seconds (0 in reduced motion), time in seconds, act 0..1: how close the camera is to the chapter
  update: (dt: number, time: number, act: number, camera: THREE.Camera) => void;
  set?: (key: string, value: number | string) => void;
  // horizontal and vertical drag, as a fraction of the screen; return true when the instrument used it
  drag?: (dx: number, dy: number) => boolean;
  // pointer in normalized device coordinates; return true when something was hit
  tap?: (x: number, y: number, camera: THREE.Camera) => boolean;
  hover?: (x: number, y: number, camera: THREE.Camera) => void;
  readout: () => Readout;
  dispose: () => void;
  // false: the instrument turns itself on drag (the globe); true: world gives it a yaw that springs back
  tilts: boolean;
}

// One accent, one neutral, and green and red only for gains and losses.
export const CY = new THREE.Color('#36e0ee');
export const MG = new THREE.Color('#f0616d');
export const LM = new THREE.Color('#3ddc97');
export const VI = new THREE.Color('#6b7680');
export const INK = new THREE.Color('#f2f4f5');

export const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
export const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const randn = () => {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

// Fades a set of materials together, from the opacity each was made with.
export const fader = () => {
  const list: { m: THREE.Material & { opacity: number }; base: number; u?: { value: number } }[] = [];
  return {
    add<T extends THREE.Material>(m: T): T {
      const mm = m as unknown as THREE.Material & { opacity: number; uniforms?: Record<string, { value: number }> };
      list.push({ m: mm, base: mm.opacity, u: mm.uniforms?.u_on });
      return m;
    },
    set(a: number) {
      list.forEach((e) => {
        if (e.u) e.u.value = a;
        else e.m.opacity = e.base * a;
      });
    },
  };
};

let glowTex: THREE.Texture | null = null;
// A soft round dot for sprites and glows.
export const glow = () => {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.18, 'rgba(255,255,255,0.75)');
    r.addColorStop(0.45, 'rgba(255,255,255,0.18)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  }
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
};

export const glowSprite = (color: THREE.Color, size: number, opacity = 1) => {
  const m = new THREE.SpriteMaterial({ map: glow(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  return s;
};

// A text sprite drawn on a canvas. Numbers and tickers only: words a reader needs stay in the DOM.
export const label = (height: number, opts: { weight?: number; align?: 'left' | 'center' | 'right'; font?: 'mono' | 'sans'; glow?: number; maxWidth?: number } = {}) => {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 10;
  const PX = 64;
  const family = opts.font === 'sans' ? '"Space Grotesk", sans-serif' : '"JetBrains Mono", "SF Mono", Menlo, monospace';
  let last = '';
  const set = (text: string, color = '#eef0ff') => {
    const key = text + color;
    if (key === last || !g) return;
    last = key;
    g.font = `${opts.weight || 600} ${PX}px ${family}`;
    const w = Math.max(8, Math.ceil(g.measureText(text).width) + 16);
    c.width = w;
    c.height = PX + 24;
    g.font = `${opts.weight || 600} ${PX}px ${family}`;
    g.fillStyle = color;
    g.textBaseline = 'middle';
    g.shadowColor = color;
    g.shadowBlur = opts.glow ?? 14;
    g.fillText(text, 8, c.height / 2 + 2);
    tex.dispose();
    tex.image = c;
    tex.needsUpdate = true;
    const aspect = c.width / c.height;
    // a long text shrinks to maxWidth (world units) instead of spilling past whatever frames it
    const h = opts.maxWidth ? Math.min(height, opts.maxWidth / aspect) : height;
    sprite.scale.set(h * aspect, h, 1);
    const a = opts.align || 'center';
    sprite.center.set(a === 'left' ? 0 : a === 'right' ? 1 : 0.5, 0.5);
  };
  return { sprite, set, mat, tex };
};

// Points with per-point size and color, drawn as soft dots; sizes are in world units at the instrument's scale.
export const POINT_VS = /* glsl */ `
  attribute float a_size;
  attribute vec3 a_col;
  attribute float a_alpha;
  uniform float u_px;
  uniform float u_dpr;
  varying vec3 v_col;
  varying float v_a;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float sc = length(modelMatrix[0].xyz);
    gl_PointSize = max(1.0, a_size * sc * u_px / -mv.z) * u_dpr;
    v_col = a_col;
    v_a = a_alpha;
  }
`;
export const POINT_FS = /* glsl */ `
  uniform float u_on;
  varying vec3 v_col;
  varying float v_a;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float d = length(q);
    float a = smoothstep(0.5, 0.0, d);
    a = a * a;
    gl_FragColor = vec4(v_col * (0.6 + 0.8 * smoothstep(0.25, 0.0, d)), a * v_a * u_on);
  }
`;

// A dynamic cloud of soft points; fill the arrays, then call commit().
export const pointCloud = (n: number, px: () => number, dpr: () => number) => {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const alpha = new Float32Array(n);
  const geo = new THREE.BufferGeometry();
  const attr = (a: Float32Array, k: number) => new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr(pos, 3));
  geo.setAttribute('a_col', attr(col, 3));
  geo.setAttribute('a_size', attr(size, 1));
  geo.setAttribute('a_alpha', attr(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader: POINT_VS,
    fragmentShader: POINT_FS,
    uniforms: { u_px: { value: px() }, u_dpr: { value: dpr() }, u_on: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return {
    points,
    mat,
    pos,
    col,
    size,
    alpha,
    commit() {
      (['position', 'a_col', 'a_size', 'a_alpha'] as const).forEach((k) => (geo.getAttribute(k).needsUpdate = true));
    },
    sync() {
      mat.uniforms.u_px.value = px();
      mat.uniforms.u_dpr.value = dpr();
    },
  };
};

// A polyline whose points change every frame.
export const dynLine = (n: number, color: THREE.Color, opacity = 1, additive = true) => {
  const pos = new Float32Array(n * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  return {
    line,
    mat,
    pos,
    commit(count = n) {
      geo.setDrawRange(0, count);
      geo.getAttribute('position').needsUpdate = true;
    },
  };
};

// Gives every texture and geometry of a group back to the GPU.
export const disposeGroup = (g: THREE.Object3D) => {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) as THREE.Material[];
    mats.forEach((mt) => {
      const map = (mt as THREE.SpriteMaterial).map;
      if (map && map !== glowTex) map.dispose();
      Object.values((mt as THREE.ShaderMaterial).uniforms || {}).forEach((u) => {
        if (u && (u.value as THREE.Texture)?.isTexture) (u.value as THREE.Texture).dispose();
      });
      mt.dispose();
    });
  });
};

// Number formatting shared by 3D labels: the page's locale, fixed decimals.
export const fmt = (locale: string, v: number, d = 2) =>
  v.toLocaleString(locale, { maximumFractionDigits: d, minimumFractionDigits: d });

// A flat ribbon along a path in the instrument's XY plane, drawn by a shader with an antialiased core and a soft
// glow, so curves stay smooth without MSAA. Fill it point by point with put(), then commit(count).
const RIB_VS = /* glsl */ `
  attribute float a_v;
  attribute float a_a;
  attribute vec3 a_col;
  varying float v_v;
  varying float v_a;
  varying vec3 v_col;
  void main() {
    v_v = a_v;
    v_a = a_a;
    v_col = a_col;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const RIB_FS = /* glsl */ `
  uniform float u_on;
  uniform float u_core;
  varying float v_v;
  varying float v_a;
  varying vec3 v_col;
  void main() {
    float d = abs(v_v);
    float aa = fwidth(v_v) * 1.2;
    float core = 1.0 - smoothstep(u_core - aa, u_core + aa, d);
    float halo = exp(-d * d * 5.0) * 0.4 * (1.0 - smoothstep(0.7, 1.0, d));
    gl_FragColor = vec4(v_col * (1.0 + core * 0.35), (core + halo) * v_a * u_on);
  }
`;
export const ribbon = (n: number, core = 0.3) => {
  const pos = new Float32Array(n * 2 * 3);
  const col = new Float32Array(n * 2 * 3);
  const vv = new Float32Array(n * 2);
  const aa = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    vv[i * 2] = -1;
    vv[i * 2 + 1] = 1;
  }
  const idx: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  const attr = (a: Float32Array, k: number) => new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr(pos, 3));
  geo.setAttribute('a_col', attr(col, 3));
  geo.setAttribute('a_v', new THREE.BufferAttribute(vv, 1));
  geo.setAttribute('a_a', attr(aa, 1));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    vertexShader: RIB_VS,
    fragmentShader: RIB_FS,
    uniforms: { u_on: { value: 1 }, u_core: { value: core } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  const pts: THREE.Vector3[] = Array.from({ length: n }, () => new THREE.Vector3());
  const ws = new Float32Array(n);
  const side = new THREE.Vector3();
  const tan = new THREE.Vector3();
  return {
    mesh,
    mat,
    // point i of the path, its half-width, opacity and color
    put(i: number, p: THREE.Vector3, w: number, a: number, c: THREE.Color) {
      pts[i].copy(p);
      ws[i] = w;
      aa[i * 2] = aa[i * 2 + 1] = a;
      for (let s = 0; s < 2; s++) {
        col[(i * 2 + s) * 3] = c.r;
        col[(i * 2 + s) * 3 + 1] = c.g;
        col[(i * 2 + s) * 3 + 2] = c.b;
      }
    },
    commit(count = n) {
      for (let i = 0; i < count; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[Math.min(count - 1, i + 1)];
        tan.subVectors(p1, p0);
        side.set(-tan.y, tan.x, 0);
        if (side.lengthSq() < 1e-12) side.set(0, 1, 0);
        side.normalize().multiplyScalar(ws[i]);
        const p = pts[i];
        pos.set([p.x - side.x, p.y - side.y, p.z, p.x + side.x, p.y + side.y, p.z], i * 6);
      }
      geo.setDrawRange(0, Math.max(0, count - 1) * 6);
      (['position', 'a_col', 'a_a'] as const).forEach((k) => (geo.getAttribute(k).needsUpdate = true));
    },
  };
};

// A ring drawn by a shader on a square: antialiased at any size, with an optional arc, tick marks and glow.
const RING_FS = /* glsl */ `
  uniform vec3 u_col;
  uniform float u_on;
  uniform float u_alpha;
  uniform float u_r;
  uniform float u_w;
  uniform float u_arc;
  uniform float u_rot;
  uniform float u_ticks;
  uniform float u_glow;
  varying vec2 v_uv;
  void main() {
    vec2 q = v_uv * 2.0 - 1.0;
    float r = length(q);
    float aa = fwidth(r) * 1.2;
    float band = 1.0 - smoothstep(u_w - aa, u_w + aa, abs(r - u_r));
    float ang = fract((u_rot - atan(q.y, q.x)) / 6.2831853 + 1.0); // clockwise from u_rot
    float fa = fwidth(ang) * 1.5;
    float arc = u_arc >= 1.0 ? 1.0 : 1.0 - smoothstep(u_arc - fa, u_arc + fa, ang);
    float tk = 1.0;
    if (u_ticks > 0.0) {
      float f = fract(ang * u_ticks);
      float ft = fwidth(ang * u_ticks) * 1.2;
      tk = smoothstep(0.0, ft, f) * (1.0 - smoothstep(0.55 - ft, 0.55, f));
    }
    float g = exp(-pow((r - u_r) / max(u_w * 2.5, 0.001), 2.0)) * u_glow;
    float a = (band * tk + g) * arc * (1.0 - smoothstep(0.96, 1.0, r));
    gl_FragColor = vec4(u_col, a * u_alpha * u_on);
  }
`;
const RING_VS = /* glsl */ `
  varying vec2 v_uv;
  void main() {
    v_uv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
// size: the square's side in local units; r and w are fractions of its half-side
export const sdfRing = (size: number, color: THREE.Color, o: { r?: number; w?: number; alpha?: number; ticks?: number; glow?: number; arc?: number } = {}) => {
  const mat = new THREE.ShaderMaterial({
    vertexShader: RING_VS,
    fragmentShader: RING_FS,
    uniforms: {
      u_col: { value: color.clone() },
      u_on: { value: 1 },
      u_alpha: { value: o.alpha ?? 1 },
      u_r: { value: o.r ?? 0.8 },
      u_w: { value: o.w ?? 0.02 },
      u_arc: { value: o.arc ?? 1 },
      u_rot: { value: 0 },
      u_ticks: { value: o.ticks ?? 0 },
      u_glow: { value: o.glow ?? 0.25 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  return { mesh, mat, u: mat.uniforms };
};
