import * as THREE from 'three';
import { CY, Instrument, LM, MG, VI, clamp, disposeGroup, dynLine, fader, glowSprite, label, pointCloud } from './inst';

// The venues as a dotted globe: land drawn in dots, five exchanges marked on it, and the Znit core on an orbit
// above, sending orders down. Arcs carry each strategy's traffic: market making (cyan) and triangular cycles
// (lime) go to one exchange and back; simple arbitrage (magenta) jumps between two. Drag turns the globe;
// hovering or picking an exchange turns it to face the reader. Marker positions and traffic are illustrative.

export const VENUES = [
  { name: 'Binance', lat: 35.7, lon: 139.7 },
  { name: 'OKX', lat: 22.3, lon: 114.2 },
  { name: 'Bybit', lat: 1.35, lon: 103.8 },
  { name: 'Coinbase', lat: 39, lon: -77.5 },
  { name: 'Bitfinex', lat: 51.5, lon: -0.1 },
];
export type Strat = 'mm' | 'arb' | 'tri';
const SC: Record<Strat, THREE.Color> = { mm: CY, arb: MG, tri: LM };

// coarse continents, [lon, lat]: enough for a dotted silhouette
const LAND: number[][][] = [
  [[-165, 65], [-160, 71], [-140, 70], [-120, 72], [-95, 73], [-80, 70], [-65, 62], [-56, 52], [-67, 45], [-70, 42], [-76, 35], [-81, 30], [-80, 25], [-83, 29], [-90, 29], [-97, 26], [-97, 21], [-90, 18], [-87, 21], [-83, 15], [-78, 9], [-80, 8], [-85, 11], [-92, 15], [-105, 20], [-110, 24], [-114, 30], [-117, 33], [-124, 40], [-125, 49], [-135, 58], [-150, 60], [-165, 60]],
  [[-50, 60], [-42, 60], [-20, 70], [-18, 80], [-40, 83], [-65, 80], [-72, 77], [-55, 70]],
  [[-80, 8], [-75, 11], [-62, 11], [-50, 2], [-35, -5], [-39, -14], [-41, -22], [-48, -26], [-53, -34], [-58, -38], [-65, -41], [-68, -50], [-70, -55], [-75, -50], [-73, -40], [-71, -30], [-70, -18], [-76, -14], [-81, -5], [-80, 1]],
  [[-10, 36], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54], [8, 57], [5, 62], [12, 66], [20, 70], [30, 71], [42, 67], [40, 64], [30, 60], [28, 56], [20, 55], [14, 54], [28, 46], [30, 45], [28, 41], [23, 40], [22, 37], [16, 38], [18, 40], [12, 44], [8, 44], [3, 43], [-1, 37]],
  [[-6, 50], [2, 51], [0, 53], [-2, 56], [-5, 59], [-6, 56], [-5, 54], [-4, 51]],
  [[-24, 64], [-14, 64], [-15, 66], [-22, 66]],
  [[-17, 21], [-16, 28], [-10, 30], [-6, 36], [10, 37], [11, 33], [20, 31], [30, 31], [33, 28], [35, 24], [38, 18], [43, 12], [51, 12], [44, 2], [40, -5], [40, -15], [35, -24], [33, -27], [27, -34], [20, -35], [17, -29], [12, -18], [13, -7], [9, -1], [9, 4], [5, 5], [-4, 5], [-8, 4], [-13, 8], [-17, 13]],
  [[44, -25], [47, -25], [50, -15], [49, -12], [44, -17]],
  [[28, 41], [36, 36], [35, 31], [39, 22], [43, 13], [52, 16], [59, 22], [57, 25], [66, 25], [72, 21], [77, 8], [80, 13], [80, 16], [87, 22], [92, 22], [94, 17], [98, 16], [98, 8], [103, 1], [104, 10], [109, 12], [106, 20], [110, 21], [117, 23], [121, 28], [122, 31], [119, 35], [121, 40], [125, 40], [129, 35], [130, 43], [135, 44], [141, 48], [141, 53], [137, 55], [143, 59], [156, 61], [163, 60], [163, 67], [180, 66], [180, 70], [160, 70], [140, 72], [115, 74], [105, 78], [95, 76], [80, 73], [70, 73], [60, 70], [55, 68], [42, 67], [40, 64], [30, 60], [28, 56], [33, 50], [40, 47], [48, 44], [50, 40], [53, 37], [47, 38], [42, 41]],
  [[130, 31], [132, 34], [136, 35], [140, 36], [141, 40], [140, 45], [143, 44], [145, 43], [141, 41], [141, 38], [140, 35], [135, 33]],
  [[95, 5], [98, 4], [104, -2], [106, -6], [101, -3]],
  [[109, 2], [117, 7], [119, 1], [116, -4], [110, -3]],
  [[105, -6], [114, -8], [106, -7.5]],
  [[120, 18], [122, 18], [126, 8], [122, 7], [120, 13]],
  [[131, -1], [141, -3], [150, -10], [141, -9], [137, -5]],
  [[114, -22], [114, -34], [118, -35], [124, -34], [131, -31], [135, -35], [139, -36], [141, -38], [148, -38], [150, -37], [153, -31], [153, -25], [146, -19], [142, -11], [141, -17], [136, -12], [130, -12], [126, -14], [122, -17]],
  [[172, -35], [175, -37], [178, -38], [174, -42], [171, -44], [167, -46], [170, -41]],
];
const inPoly = (lon: number, lat: number, poly: number[][]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const onLand = (lon: number, lat: number) => LAND.some((p) => inPoly(lon, lat, p));
export const toXYZ = (lat: number, lon: number, r = 1) => {
  const p = THREE.MathUtils.degToRad(lat);
  const l = THREE.MathUtils.degToRad(lon);
  return new THREE.Vector3(Math.cos(p) * Math.sin(l) * r, Math.sin(p) * r, Math.cos(p) * Math.cos(l) * r);
};

const DOT_VS = /* glsl */ `
  uniform float u_px;
  uniform float u_dpr;
  uniform float u_size;
  varying float v_face;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(mat3(modelViewMatrix) * position);
    v_face = clamp(-dot(n, normalize(mv.xyz)), 0.0, 1.0);
    gl_Position = projectionMatrix * mv;
    float sc = length(modelMatrix[0].xyz);
    gl_PointSize = max(1.0, u_size * sc * u_px / -mv.z) * u_dpr;
  }
`;
const DOT_FS = /* glsl */ `
  uniform float u_on;
  varying float v_face;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.25, d);
    vec3 col = mix(vec3(0.33, 0.22, 0.7), vec3(0.62, 0.55, 1.0), v_face);
    gl_FragColor = vec4(col, a * (0.12 + 0.88 * v_face) * u_on);
  }
`;
const HALO_FS = /* glsl */ `
  uniform float u_on;
  varying vec3 v_n;
  varying vec3 v_v;
  void main() {
    float f = pow(1.0 - clamp(dot(normalize(v_n), normalize(v_v)), 0.0, 1.0), 4.0);
    gl_FragColor = vec4(vec3(0.5, 0.35, 1.0) * f, f * 0.9 * u_on);
  }
`;
const HALO_VS = /* glsl */ `
  varying vec3 v_n;
  varying vec3 v_v;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    v_n = normalize(normalMatrix * normal);
    v_v = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

interface Packet {
  from: THREE.Vector3; // in globe space, or the core
  to: THREE.Vector3;
  fromCore: boolean;
  toCore: boolean;
  s: Strat;
  t: number;
  dur: number;
  venue: number;
}

export const makeGlobe = (px: () => number, dpr: () => number, small: boolean): Instrument => {
  const group = new THREE.Group();
  const spin = new THREE.Group(); // the globe turns inside the group; the core orbit does not
  group.add(spin);
  const fade = fader();
  let fadeA = 1;

  // ---------- land dots on a Fibonacci sphere ----------
  const N = small ? 9000 : 16000;
  const land: number[] = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = ga * i;
    const x = Math.cos(th) * r;
    const z = Math.sin(th) * r;
    const lat = THREE.MathUtils.radToDeg(Math.asin(y));
    const lon = THREE.MathUtils.radToDeg(Math.atan2(x, z));
    if (lat > -58 && onLand(lon, lat)) land.push(x, y, z);
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.Float32BufferAttribute(land, 3));
  const dMat = fade.add(
    new THREE.ShaderMaterial({
      vertexShader: DOT_VS,
      fragmentShader: DOT_FS,
      uniforms: { u_px: { value: px() }, u_dpr: { value: dpr() }, u_size: { value: 0.016 }, u_on: { value: 1 } },
      transparent: true,
      depthWrite: false,
    })
  );
  const dots = new THREE.Points(dGeo, dMat);
  spin.add(dots);

  // dark body that hides the far side, and a rim of light
  const bodyMat = fade.add(new THREE.MeshBasicMaterial({ color: 0x07051a, transparent: true, opacity: 0.92 }));
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.985, 48, 32), bodyMat);
  spin.add(body);
  const haloMat = fade.add(
    new THREE.ShaderMaterial({
      vertexShader: HALO_VS,
      fragmentShader: HALO_FS,
      uniforms: { u_on: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  group.add(new THREE.Mesh(new THREE.SphereGeometry(1.03, 48, 32), haloMat));
  // latitude rings, faint
  [-30, 0, 30].forEach((lat) => {
    const l = dynLine(97, VI, lat === 0 ? 0.35 : 0.18);
    for (let k = 0; k <= 96; k++) l.pos.set(toXYZ(lat, (k / 96) * 360 - 180, 1.002).toArray(), k * 3);
    l.commit();
    fade.add(l.mat);
    spin.add(l.line);
  });

  // ---------- exchanges ----------
  const venuePos = VENUES.map((v) => toXYZ(v.lat, v.lon, 1.0));
  const markers = VENUES.map((v, i) => {
    const p = venuePos[i];
    const dot = glowSprite(new THREE.Color('#ffffff'), 0.09, 1);
    dot.position.copy(p).multiplyScalar(1.01);
    const ringMat = new THREE.MeshBasicMaterial({ color: LM, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.042, 40), ringMat);
    ring.position.copy(p).multiplyScalar(1.004);
    ring.lookAt(p.clone().multiplyScalar(2));
    const spike = dynLine(2, LM, 0.8);
    spike.pos.set([...p.clone().multiplyScalar(1.0).toArray(), ...p.clone().multiplyScalar(1.12).toArray()]);
    spike.commit();
    const name = label(0.07, { weight: 700, align: 'left' });
    name.set(v.name.toUpperCase(), '#eef0ff');
    name.sprite.position.copy(p).multiplyScalar(1.16);
    spin.add(dot, ring, spike.line, name.sprite);
    return { dot, ring, ringMat, spike, name, pulse: Math.random() };
  });

  // ---------- the core on its orbit ----------
  const orbitR = 1.38;
  const orbit = new THREE.Group();
  orbit.rotation.set(0.5, 0, -0.32);
  group.add(orbit);
  const oLine = dynLine(129, VI, 0.45);
  for (let k = 0; k <= 128; k++) {
    const a = (k / 128) * Math.PI * 2;
    oLine.pos.set([Math.cos(a) * orbitR, 0, Math.sin(a) * orbitR], k * 3);
  }
  oLine.commit();
  fade.add(oLine.mat);
  orbit.add(oLine.line);
  const core = glowSprite(LM, 0.22, 1);
  const coreRing = new THREE.Mesh(
    new THREE.RingGeometry(0.06, 0.068, 6),
    fade.add(new THREE.MeshBasicMaterial({ color: LM, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }))
  );
  fade.add(core.material as THREE.SpriteMaterial);
  const coreLabel = label(0.065, { weight: 700, align: 'left' });
  coreLabel.set('ZNIT', '#b6ff3b');
  fade.add(coreLabel.mat);
  orbit.add(core, coreRing, coreLabel.sprite);
  let coreA = 0;

  // ---------- traffic ----------
  const ARCS = 18;
  const arcs = Array.from({ length: ARCS }, () => {
    const l = dynLine(40, CY, 0);
    group.add(l.line);
    return l;
  });
  const heads = pointCloud(ARCS, px, dpr);
  fade.add(heads.mat);
  group.add(heads.points);
  const packets: Packet[] = [];
  let nextAt = 0;
  let filter: Strat | 'all' = 'all';
  let active = 0;
  let hovered = -1;
  const latency = VENUES.map(() => 8 + Math.random() * 30);
  const counts: Record<Strat, number> = { mm: 0, arb: 0, tri: 0 };

  // orientation: yaw (drag and focus) and a fixed tilt
  let yaw = -THREE.MathUtils.degToRad(VENUES[0].lon);
  let yawV = 0;
  let focusYaw: number | null = yaw;
  const tilt = 0.32;

  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const corePos = new THREE.Vector3();
  const toGroup = (p: THREE.Vector3, out: THREE.Vector3) => out.copy(p).applyQuaternion(spin.quaternion);

  const spawn = (now: number) => {
    const kinds: Strat[] = filter === 'all' ? ['mm', 'arb', 'tri'] : [filter];
    const s = kinds[Math.floor(Math.random() * kinds.length)];
    const v = Math.random() < 0.45 ? active : Math.floor(Math.random() * VENUES.length);
    if (s === 'arb') {
      let w = Math.floor(Math.random() * VENUES.length);
      if (w === v) w = (w + 1) % VENUES.length;
      packets.push({ from: venuePos[v], to: venuePos[w], fromCore: false, toCore: false, s, t: 0, dur: 1.1, venue: v });
    } else {
      packets.push({ from: corePos, to: venuePos[v], fromCore: true, toCore: false, s, t: 0, dur: 0.9, venue: v });
    }
    counts[s] += 1;
    if (packets.length > ARCS) packets.shift();
    nextAt = now + 0.08 + Math.random() * 0.2;
  };

  // a lifted arc between two points (globe space for venues, group space for the core)
  const arcPoint = (p: Packet, t: number, out: THREE.Vector3) => {
    const a = p.fromCore ? tmp.copy(corePos) : toGroup(p.from, tmp);
    const b = p.toCore ? tmp2.copy(corePos) : toGroup(p.to, tmp2);
    const lift = p.fromCore || p.toCore ? 0.15 : 0.35 + a.distanceTo(b) * 0.25;
    const m = a.clone().add(b).multiplyScalar(0.5);
    const mlen = m.length() || 1;
    m.multiplyScalar((Math.max(mlen, 1) + lift) / mlen);
    const u = 1 - t;
    return out.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(m, 2 * u * t).addScaledVector(b, t * t);
  };

  let simT = 0;
  const step = (dt: number) => {
    simT += dt;
    coreA += dt * 0.25;
    if (simT > nextAt) spawn(simT);
    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      p.t += dt / p.dur;
      if (p.t >= 1) {
        markers[p.venue].pulse = 1;
        packets.splice(i, 1);
        // market making and triangular orders come back with the fill
        if (p.fromCore && p.s !== 'arb') packets.push({ from: venuePos[p.venue], to: corePos, fromCore: false, toCore: true, s: p.s, t: 0, dur: 0.9, venue: p.venue });
      }
    }
    markers.forEach((m) => (m.pulse = Math.max(0, m.pulse - dt * 1.6)));
    latency.forEach((l, i) => (latency[i] = clamp(l + (Math.random() - 0.5) * dt * 20, 4, 48)));

    if (focusYaw !== null) {
      let d = focusYaw - yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += d * (1 - Math.exp(-dt * 3));
      if (Math.abs(d) < 0.002) focusYaw = null;
    } else {
      yaw += yawV * dt + dt * 0.05;
      yawV *= Math.exp(-dt * 2);
    }
  };

  const camLocal = new THREE.Vector3();
  const gq = new THREE.Quaternion();
  const draw = (time: number, camera?: THREE.Camera) => {
    spin.quaternion.setFromEuler(new THREE.Euler(tilt, yaw, 0, 'XYZ'));
    // the core rides its orbit
    const a = coreA;
    corePos.set(Math.cos(a) * orbitR, 0, Math.sin(a) * orbitR).applyEuler(orbit.rotation);
    core.position.set(Math.cos(a) * orbitR, 0, Math.sin(a) * orbitR);
    coreRing.position.copy(core.position);
    coreLabel.sprite.position.copy(core.position).add(new THREE.Vector3(0.1, 0.02, 0));
    if (camera) {
      group.getWorldQuaternion(gq);
      coreRing.quaternion.copy(orbit.quaternion).invert().multiply(gq.clone().invert()).multiply(camera.quaternion);
      coreRing.rotation.z = time * 0.8;
      camLocal.copy(camera.position);
      group.worldToLocal(camLocal);
    }

    markers.forEach((m, i) => {
      const on = i === active || i === hovered;
      // hide what is behind the globe
      toGroup(venuePos[i], tmp);
      const facing = camera ? tmp.clone().normalize().dot(camLocal.clone().sub(tmp).normalize()) : 1;
      const vis = clamp(facing * 4 + 0.4);
      m.ring.scale.setScalar(1 + m.pulse * 1.6 + (on ? 0.4 + Math.sin(time * 4) * 0.12 : 0));
      m.ringMat.opacity = (on ? 1 : 0.55) * (0.4 + m.pulse * 0.6) * vis * fadeA;
      m.ringMat.color.copy(on ? LM : CY);
      (m.dot.material as THREE.SpriteMaterial).opacity = vis * fadeA;
      m.spike.mat.opacity = (on ? 0.9 : 0.35) * vis * fadeA;
      m.name.mat.opacity = (on ? 1 : 0.55) * vis * fadeA;
    });

    arcs.forEach((l, i) => {
      const p = packets[i];
      if (!p) {
        l.mat.opacity = 0;
        heads.alpha[i] = 0;
        return;
      }
      const t0 = Math.max(0, p.t - 0.45);
      for (let k = 0; k < 40; k++) {
        arcPoint(p, t0 + ((p.t - t0) * k) / 39, tmp);
        l.pos.set([tmp.x, tmp.y, tmp.z], k * 3);
      }
      l.commit();
      const show = filter === 'all' || filter === p.s;
      l.mat.color.copy(SC[p.s]);
      l.mat.opacity = (show ? 0.9 : 0.08) * fadeA;
      arcPoint(p, p.t, tmp);
      heads.pos.set([tmp.x, tmp.y, tmp.z], i * 3);
      heads.col.set([SC[p.s].r, SC[p.s].g, SC[p.s].b], i * 3);
      heads.size[i] = 0.05;
      heads.alpha[i] = show ? 1 : 0.1;
    });
    heads.commit();
  };
  for (let i = 0; i < 60; i++) step(1 / 30);
  draw(0);

  const nearest = (x: number, y: number, camera: THREE.Camera) => {
    let best = -1;
    let bd = 0.07;
    group.updateMatrixWorld();
    markers.forEach((m, i) => {
      m.dot.getWorldPosition(tmp).project(camera);
      const d = Math.hypot(tmp.x - x, (tmp.y - y) * 0.6);
      if (tmp.z < 1 && d < bd && (m.dot.material as THREE.SpriteMaterial).opacity > 0.3) {
        bd = d;
        best = i;
      }
    });
    return best;
  };

  return {
    group,
    tilts: false,
    update: (dt, time, act, camera) => {
      fade.set(act);
      fadeA = act;
      group.visible = act > 0.01;
      if (!group.visible) return;
      dMat.uniforms.u_px.value = px();
      dMat.uniforms.u_dpr.value = dpr();
      heads.sync();
      if (dt > 0) step(dt);
      draw(time, camera);
    },
    set: (k, v) => {
      if (k === 'filter') filter = (v as Strat | 'all') || 'all';
      if (k === 'focus') {
        active = clamp(Number(v), 0, VENUES.length - 1);
        focusYaw = -THREE.MathUtils.degToRad(VENUES[active].lon);
      }
    },
    drag: (dx) => {
      focusYaw = null;
      yaw += dx * 5;
      yawV = dx * 140;
      return true;
    },
    hover: (x, y, camera) => {
      hovered = nearest(x, y, camera);
    },
    tap: (x, y, camera) => {
      const i = nearest(x, y, camera);
      if (i < 0) return false;
      active = i;
      focusYaw = -THREE.MathUtils.degToRad(VENUES[i].lon);
      return true;
    },
    readout: () => ({
      active,
      hovered,
      l0: Math.round(latency[0]),
      l1: Math.round(latency[1]),
      l2: Math.round(latency[2]),
      l3: Math.round(latency[3]),
      l4: Math.round(latency[4]),
      mm: counts.mm,
      arb: counts.arb,
      tri: counts.tri,
    }),
    dispose: () => disposeGroup(group),
  };
};

