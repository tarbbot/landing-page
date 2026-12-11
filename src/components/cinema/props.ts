import * as THREE from 'three';

// ---------- candle rain: candlesticks drifting down in columns, all motion in the vertex shader ----------
const CANDLE_VERT = /* glsl */ `
attribute vec4 a_c;   // x, z (unit disk), phase, speed
attribute vec4 a_k;   // body height, wick height, bull (1) / bear (0), yaw
attribute vec4 a_col; // column centre xyz, column index
uniform float u_time, u_S, u_on;
uniform vec4 u_cols[8]; // radius, height, visibility, unused
varying vec3 v_col;
varying float v_a;
void main() {
  vec4 C = u_cols[int(a_col.w)];
  float h = C.y;
  float y = mod(a_c.z * h - u_time * a_c.w * u_S * 0.05, h) - h * 0.5;
  vec3 pos = position;
  // body and wick share a unit box: instances alternate body, wick
  float wick = mod(float(gl_InstanceID), 2.0);
  float bw = u_S * mix(0.016, 0.0022, wick);
  float bh = u_S * mix(a_k.x, a_k.y, wick);
  pos *= vec3(bw, bh, bw);
  float cy = cos(a_k.w), sy = sin(a_k.w);
  pos.xz = vec2(cy * pos.x - sy * pos.z, sy * pos.x + cy * pos.z);
  vec3 world = a_col.xyz + vec3(a_c.x * C.x, y, a_c.y * C.x) + pos;
  vec4 mv = modelViewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  vec3 up = vec3(0.13, 0.9, 1.0);
  vec3 dn = vec3(1.0, 0.24, 0.81);
  v_col = mix(dn, up, a_k.z) * mix(1.0, 0.7, wick);
  // fade at the ends of the column and when it is far from the shot
  float ends = 1.0 - smoothstep(0.36, 0.5, abs(y / h));
  v_a = ends * C.z * u_on * (0.55 + 0.45 * a_k.z);
}
`;
const CANDLE_FRAG = /* glsl */ `
varying vec3 v_col;
varying float v_a;
void main() { gl_FragColor = vec4(v_col * v_a * 0.9, 1.0); }
`;

export const makeCandles = (perColumn: number, columns: number) => {
  const count = perColumn * columns * 2; // body + wick per candle
  const geo = new THREE.InstancedBufferGeometry();
  const box = new THREE.BoxGeometry(1, 1, 1);
  geo.index = box.index;
  geo.setAttribute('position', box.getAttribute('position'));
  const c = new Float32Array(count * 4);
  const k = new Float32Array(count * 4);
  const col = new Float32Array(count * 4);
  for (let ci = 0; ci < columns; ci++) {
    let price = 0;
    for (let j = 0; j < perColumn; j++) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random());
      const phase = j / perColumn + Math.random() * 0.01;
      const speed = 0.6 + Math.random() * 0.25;
      const move = (Math.random() - 0.5) * 2;
      price += move;
      const body = 0.012 + Math.abs(move) * 0.03;
      const wickH = body + 0.01 + Math.random() * 0.03;
      const bull = move > 0 ? 1 : 0;
      const yaw = Math.random() * Math.PI;
      for (let w = 0; w < 2; w++) {
        const i = ((ci * perColumn + j) * 2 + w) * 4;
        c.set([Math.cos(a) * rr, Math.sin(a) * rr, phase, speed], i);
        k.set([body, wickH, bull, yaw], i);
        col.set([0, 0, 0, ci], i);
      }
    }
  }
  const colAttr = new THREE.InstancedBufferAttribute(col, 4);
  geo.setAttribute('a_c', new THREE.InstancedBufferAttribute(c, 4));
  geo.setAttribute('a_k', new THREE.InstancedBufferAttribute(k, 4));
  geo.setAttribute('a_col', colAttr);
  geo.instanceCount = count;
  const cols = Array.from({ length: 8 }, () => new THREE.Vector4());
  const uniforms = { u_time: { value: 0 }, u_S: { value: 1 }, u_on: { value: 1 }, u_cols: { value: cols } };
  const mesh = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      vertexShader: CANDLE_VERT,
      fragmentShader: CANDLE_FRAG,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const place = (list: { center: THREE.Vector3; radius: number; height: number }[]) => {
    for (let i = 0; i < count; i++) {
      const ci = col[i * 4 + 3];
      const L = list[ci];
      if (!L) continue;
      col[i * 4] = L.center.x;
      col[i * 4 + 1] = L.center.y;
      col[i * 4 + 2] = L.center.z;
    }
    colAttr.needsUpdate = true;
    list.forEach((L, i) => cols[i].set(L.radius, L.height, 1, 0));
  };
  return { mesh, uniforms, place, cols };
};

// ---------- stars: a far, static shell for a sense of motion ----------
export const makeStars = (count: number) => {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    pos.set([s * Math.cos(a), u, s * Math.sin(a)], i * 3);
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('a_s', new THREE.BufferAttribute(seed, 1));
  const uniforms = { u_R: { value: 1 }, u_C: { value: new THREE.Vector3() }, u_time: { value: 0 }, u_dpr: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float a_s;
      uniform float u_R, u_time, u_dpr;
      uniform vec3 u_C;
      varying float v_a;
      varying vec3 v_c;
      void main() {
        vec4 mv = modelViewMatrix * vec4(u_C + position * u_R, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = u_dpr * (1.0 + 2.2 * a_s * a_s);
        v_a = 0.35 + 0.5 * (0.5 + 0.5 * sin(u_time * (0.5 + a_s * 2.0) + a_s * 40.0));
        v_c = mix(vec3(0.75, 0.8, 1.0), vec3(0.55, 0.9, 1.0), step(0.8, a_s));
      }`,
    fragmentShader: /* glsl */ `
      varying float v_a;
      varying vec3 v_c;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(v_c * (1.0 - smoothstep(0.0, 1.0, d)) * v_a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 0;
  return { points: pts, uniforms };
};

// ---------- warp: streaks wrapped around the camera, stretched along its motion ----------
export const makeWarp = (count: number) => {
  const pos = new Float32Array(count * 2 * 3);
  const end = new Float32Array(count * 2);
  const seed = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const p = [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1];
    const s = Math.random();
    for (let e = 0; e < 2; e++) {
      pos.set(p, (i * 2 + e) * 3);
      end[i * 2 + e] = e;
      seed[i * 2 + e] = s;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('a_end', new THREE.BufferAttribute(end, 1));
  geo.setAttribute('a_s', new THREE.BufferAttribute(seed, 1));
  const uniforms = {
    u_cam: { value: new THREE.Vector3() },
    u_dir: { value: new THREE.Vector3(0, 0, -1) },
    u_box: { value: 1 },
    u_len: { value: 0 },
    u_on: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float a_end, a_s;
      uniform vec3 u_cam, u_dir;
      uniform float u_box, u_len, u_on;
      varying float v_a;
      varying vec3 v_c;
      void main() {
        vec3 rel = position * u_box;
        vec3 wp = u_cam + mod(rel - u_cam + u_box, 2.0 * u_box) - u_box;
        // keep a clear tube around the lens axis
        wp -= u_dir * a_end * u_len * (0.5 + a_s);
        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = length(wp - u_cam) / u_box;
        v_a = u_on * (1.0 - a_end * 0.9) * (1.0 - smoothstep(0.35, 1.0, dist)) * smoothstep(0.03, 0.12, dist);
        v_c = mix(vec3(0.13, 0.9, 1.0), vec3(1.0, 0.24, 0.81), step(0.7, a_s));
        v_c = mix(v_c, vec3(1.0), step(0.93, a_s));
      }`,
    fragmentShader: /* glsl */ `
      varying float v_a;
      varying vec3 v_c;
      void main() { gl_FragColor = vec4(v_c * v_a, 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.renderOrder = 4;
  return { lines, uniforms };
};

// ---------- the ring's core: a slowly turning lattice the strategies orbit ----------
export const makeCore = () => {
  const group = new THREE.Group();
  const mk = (geo: THREE.BufferGeometry, color: number, opacity: number) =>
    new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })
    );
  const outer = mk(new THREE.IcosahedronGeometry(1, 1), 0x22e6ff, 0.55);
  const inner = mk(new THREE.OctahedronGeometry(0.55, 0), 0xff3ccf, 0.7);
  const ringGeo = new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 129 }, (_, i) => {
      const a = (i / 128) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    })
  );
  const orbit = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  group.add(outer, inner, orbit);
  group.children.forEach((c) => (c.renderOrder = 2));
  const mats = [outer, inner, orbit].map((o) => (o as THREE.Line).material as THREE.LineBasicMaterial);
  const base = mats.map((m) => m.opacity);
  return {
    group,
    orbit,
    update: (t: number, on: number, spin: number) => {
      outer.rotation.set(t * 0.13, t * 0.21 + spin, 0);
      inner.rotation.set(-t * 0.3, -t * 0.17 - spin * 1.5, t * 0.1);
      mats.forEach((m, i) => (m.opacity = base[i] * on));
      group.visible = on > 0.01;
    },
  };
};
