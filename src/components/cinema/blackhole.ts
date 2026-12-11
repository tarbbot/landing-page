import * as THREE from 'three';

// The black hole: two camera-facing quads at the same point.
//  1. the horizon, opaque and depth-writing, so particles behind it are hidden by the depth test;
//  2. the light around it, additive: photon ring, a tilted accretion disk in Keplerian motion with Doppler
//     brightening (its front crosses the shadow), and the back of the disk lensed into a halo over the top.
const BILLBOARD = /* glsl */ `
uniform float u_size;
varying vec2 v_uv;
void main() {
  vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  c.xy += position.xy * u_size;
  v_uv = position.xy;
  gl_Position = projectionMatrix * c;
}
`;

const HORIZON_FRAG = /* glsl */ `
uniform float u_on;
varying vec2 v_uv;
void main() {
  if (length(v_uv) > 1.0 || u_on < 0.02) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
}
`;

const DISK_FRAG = /* glsl */ `
uniform float u_time, u_on, u_pulse, u_squash, u_roll, u_span;
varying vec2 v_uv;
vec3 ramp(float q) {
  vec3 a = vec3(1.0), b = vec3(0.55, 0.96, 1.0), c = vec3(0.55, 0.36, 0.96), d = vec3(1.0, 0.24, 0.81);
  q = clamp(q, 0.0, 1.0);
  if (q < 0.22) return mix(a, b, q / 0.22);
  if (q < 0.55) return mix(b, c, (q - 0.22) / 0.33);
  return mix(c, d, (q - 0.55) / 0.45);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  // in horizon radii
  vec2 q = v_uv * u_span;
  float cr = cos(u_roll), sr = sin(u_roll);
  q = vec2(cr * q.x - sr * q.y, sr * q.x + cr * q.y);
  float r = length(q);
  float pulse = 1.0 + u_pulse * 1.4;

  // primary image of the disk: a flattened annulus, its near half drawn across the shadow
  vec2 dq = vec2(q.x, q.y / u_squash);
  float dr = length(dq);
  float phi = atan(dq.y, dq.x);
  float band = smoothstep(1.3, 1.75, dr) * (1.0 - smoothstep(2.6, 5.2, dr));
  float omega = 1.7 / pow(max(dr, 1.0), 1.5);
  float sw = phi + u_time * omega;
  float turb = noise(vec2(sw * 5.0, dr * 3.0)) * 0.6 + noise(vec2(sw * 13.0 + 3.0, dr * 7.0)) * 0.4;
  float dop = 1.0 + 0.75 * (dq.x / max(dr, 1e-3));
  float near = q.y < 0.0 ? 1.0 : step(1.0, r);
  vec3 disk = ramp((dr - 1.3) / 3.6) * band * (0.45 + 0.9 * turb) * dop * near;

  // the back of the disk, bent over the top and under the bottom of the hole
  float halo = smoothstep(1.04, 1.2, r) * (1.0 - smoothstep(1.45, 2.4, r));
  float vert = pow(abs(q.y) / max(r, 1e-3), 1.6);
  float hph = atan(q.y, q.x) + u_time * 0.9;
  float hturb = 0.55 + 0.45 * noise(vec2(hph * 6.0, r * 4.0));
  vec3 lensed = ramp((r - 1.0) / 1.6) * halo * (0.25 + 0.85 * vert) * (q.y > 0.0 ? 1.0 : 0.5) * hturb * (1.0 + 0.4 * q.x / max(r, 1e-3));

  // photon ring and a soft glow
  float ring = exp(-pow((r - 1.035) / 0.03, 2.0)) * 1.4;
  float glow = 0.22 * exp(-(r - 1.0) * 1.1) * step(1.0, r);
  vec3 col = disk * 1.25 + lensed * 1.1 + vec3(0.75, 0.95, 1.0) * ring + vec3(0.45, 0.3, 0.95) * glow;
  col *= pulse * u_on;
  // fade the quad's edge
  col *= 1.0 - smoothstep(0.82, 1.0, length(v_uv));
  gl_FragColor = vec4(col, 1.0);
}
`;

export const makeBlackHole = () => {
  const geo = new THREE.PlaneGeometry(2, 2);
  const shared = { u_size: { value: 1 }, u_on: { value: 1 } };
  const horizon = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({ vertexShader: BILLBOARD.replace(/u_size/g, 'u_hsize'), fragmentShader: HORIZON_FRAG, uniforms: { u_hsize: { value: 1 }, u_on: shared.u_on } })
  );
  horizon.frustumCulled = false;
  horizon.renderOrder = 1;
  const diskU = {
    u_size: shared.u_size,
    u_on: shared.u_on,
    u_time: { value: 0 },
    u_pulse: { value: 0 },
    u_squash: { value: 0.2 },
    u_roll: { value: -0.12 },
    u_span: { value: 5.4 },
  };
  const disk = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      vertexShader: BILLBOARD,
      fragmentShader: DISK_FRAG,
      uniforms: diskU,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    })
  );
  disk.frustumCulled = false;
  disk.renderOrder = 3;
  const group = new THREE.Group();
  group.add(horizon, disk);
  return {
    group,
    // radius: horizon radius in world units
    setRadius: (radius: number) => {
      (horizon.material as THREE.ShaderMaterial).uniforms.u_hsize.value = radius;
      shared.u_size.value = radius * diskU.u_span.value;
    },
    uniforms: diskU,
  };
};
