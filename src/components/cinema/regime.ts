import * as THREE from 'three';
import { CY, Instrument, LM, MG, VI, clamp, disposeGroup, dynLine, fader, pointCloud, randn } from './inst';

// Adaptive models as a feature space: every point is one reading of the market (volatility, trend, order flow
// imbalance), and readings gather into regimes: range (cyan), trend (lime), volatile (magenta). A probe marks
// the market now; beneath, a decision surface swells under the regime the model believes in, and the bot's
// parameters follow. A click, or the panel's button, injects a volatility shock. Simulated.

const N = 1500;
const CENTERS = [new THREE.Vector3(-0.5, -0.12, 0.15), new THREE.Vector3(0.48, 0.32, -0.2), new THREE.Vector3(0.12, -0.38, 0.5)];
const SPREADS = [0.13, 0.15, 0.24];
const COLORS = [CY, LM, MG];
// parameters per regime: spread multiplier, order size multiplier
export const REGIME_PARAMS = [
  [1.0, 1.0],
  [1.35, 0.75],
  [2.6, 0.35],
];
const GRID = 24;
const FLOOR = -0.78;

export const makeRegime = (px: () => number, dpr: () => number): Instrument => {
  const group = new THREE.Group();
  const fade = fader();
  let regime = 0;
  let nextSwitch = 4;
  let simT = 0;
  const belief = [1, 0, 0]; // the model's posterior, eased
  const probe = CENTERS[0].clone();
  const probeV = new THREE.Vector3();

  // ---------- readings ----------
  const cloud = pointCloud(N, px, dpr);
  const pts = Array.from({ length: N }, (_, i) => {
    const r = i % 3;
    const p = CENTERS[r].clone().add(new THREE.Vector3(randn(), randn(), randn()).multiplyScalar(SPREADS[r]));
    return { p, home: p.clone(), r, age: Math.random() * 30 };
  });
  let cursor = 0;
  fade.add(cloud.mat);
  group.add(cloud.points);

  // regime halos
  const halos = CENTERS.map((c, i) => {
    const m = fade.add(new THREE.MeshBasicMaterial({ color: COLORS[i], transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(SPREADS[i] * 1.4, SPREADS[i] * 1.4 + 0.006, 64), m);
    ring.position.copy(c);
    group.add(ring);
    return { ring, m };
  });

  // the probe and its trail
  const probeCloud = pointCloud(1, px, dpr);
  fade.add(probeCloud.mat);
  group.add(probeCloud.points);
  const trail = dynLine(70, new THREE.Color('#ffffff'), 0.8);
  fade.add(trail.mat);
  group.add(trail.line);
  const trailPts: THREE.Vector3[] = [];
  const drop = dynLine(2, VI, 0.6);
  fade.add(drop.mat);
  group.add(drop.line);

  // ---------- decision surface ----------
  const sGeo = new THREE.PlaneGeometry(2.2, 1.6, GRID, GRID);
  sGeo.rotateX(-Math.PI / 2);
  const sCol = new Float32Array(sGeo.attributes.position.count * 3);
  sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  const base = Float32Array.from(sGeo.attributes.position.array as Float32Array);
  const sMat = fade.add(new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending }));
  const surface = new THREE.Mesh(sGeo, sMat);
  surface.position.y = FLOOR;
  surface.frustumCulled = false;
  group.add(surface);

  const shapeSurface = (time: number) => {
    const pos = sGeo.attributes.position.array as Float32Array;
    const c = new THREE.Color();
    for (let i = 0; i < pos.length / 3; i++) {
      const x = base[i * 3];
      const z = base[i * 3 + 2];
      let h = 0;
      c.setRGB(0.09, 0.11, 0.13);
      for (let k = 0; k < 3; k++) {
        const dx = x - CENTERS[k].x * 1.1;
        const dz = z - CENTERS[k].z * 1.6;
        const g = Math.exp(-(dx * dx + dz * dz) / 0.12);
        h += g * belief[k] * 0.42;
        c.r += COLORS[k].r * g * (0.25 + belief[k] * 0.9);
        c.g += COLORS[k].g * g * (0.25 + belief[k] * 0.9);
        c.b += COLORS[k].b * g * (0.25 + belief[k] * 0.9);
      }
      h += Math.sin(x * 5 + time * 0.8) * Math.cos(z * 4 - time * 0.6) * 0.015;
      pos[i * 3 + 1] = h;
      sCol[i * 3] = c.r;
      sCol[i * 3 + 1] = c.g;
      sCol[i * 3 + 2] = c.b;
    }
    sGeo.attributes.position.needsUpdate = true;
    sGeo.attributes.color.needsUpdate = true;
  };

  const setRegime = (r: number) => {
    regime = r;
    nextSwitch = simT + 4.5 + Math.random() * 3;
  };

  const step = (dt: number) => {
    simT += dt;
    if (simT > nextSwitch) {
      // a Markov chain: range and trend trade places, volatility passes
      const r = regime === 2 ? 0 : Math.random() < 0.7 ? 1 - regime : 2;
      setRegime(r);
    }
    // the market state walks toward its regime with momentum
    const goal = CENTERS[regime];
    probeV.addScaledVector(goal.clone().sub(probe), dt * 2.2).multiplyScalar(Math.exp(-dt * 2.4));
    probeV.add(new THREE.Vector3(randn(), randn(), randn()).multiplyScalar(dt * (regime === 2 ? 0.9 : 0.35)));
    probe.addScaledVector(probeV, dt);

    // the model's belief: likelihood of the probe under each regime, eased
    const lik = CENTERS.map((c, k) => Math.exp(-probe.distanceToSquared(c) / (2 * SPREADS[k] * SPREADS[k] * 3)));
    const sum = lik.reduce((a, b) => a + b, 0) || 1;
    for (let k = 0; k < 3; k++) belief[k] += (lik[k] / sum - belief[k]) * (1 - Math.exp(-dt * 3));

    // fresh readings land near the probe and settle into its regime
    const fresh = Math.round(dt * 160);
    for (let n = 0; n < fresh; n++) {
      const pt = pts[cursor];
      cursor = (cursor + 1) % N;
      pt.p.copy(probe).add(new THREE.Vector3(randn(), randn(), randn()).multiplyScalar(0.05));
      pt.r = regime;
      pt.home.copy(CENTERS[regime]).add(new THREE.Vector3(randn(), randn(), randn()).multiplyScalar(SPREADS[regime]));
      pt.age = 0;
    }
    pts.forEach((pt) => {
      pt.age += dt;
      pt.p.lerp(pt.home, 1 - Math.exp(-dt * 1.2));
    });
  };
  for (let i = 0; i < 120; i++) step(1 / 30);

  const gq = new THREE.Quaternion();
  const draw = (time: number, camera?: THREE.Camera) => {
    pts.forEach((pt, i) => {
      cloud.pos[i * 3] = pt.p.x;
      cloud.pos[i * 3 + 1] = pt.p.y;
      cloud.pos[i * 3 + 2] = pt.p.z;
      const c = COLORS[pt.r];
      const young = Math.exp(-pt.age * 1.5);
      cloud.col[i * 3] = c.r + young * 0.6;
      cloud.col[i * 3 + 1] = c.g + young * 0.6;
      cloud.col[i * 3 + 2] = c.b + young * 0.6;
      cloud.size[i] = 0.014 + young * 0.02;
      cloud.alpha[i] = 0.25 + 0.55 * clamp(1 - pt.age / 40) + young * 0.3;
    });
    cloud.commit();
    probeCloud.pos.set([probe.x, probe.y, probe.z]);
    probeCloud.col.set([1, 1, 1]);
    probeCloud.size[0] = 0.09 + Math.sin(time * 6) * 0.012;
    probeCloud.alpha[0] = 1;
    probeCloud.commit();
    trailPts.unshift(probe.clone());
    if (trailPts.length > 70) trailPts.pop();
    trailPts.forEach((p, i) => trail.pos.set([p.x, p.y, p.z], i * 3));
    trail.commit(trailPts.length);
    drop.pos.set([probe.x, probe.y, probe.z, probe.x, FLOOR, probe.z]);
    drop.commit();
    halos.forEach((h, k) => {
      if (camera) h.ring.quaternion.copy(group.getWorldQuaternion(gq).invert().multiply(camera.quaternion));
      h.ring.scale.setScalar(1 + belief[k] * 0.2 + (k === regime ? Math.sin(time * 4) * 0.03 : 0));
      h.m.opacity = (0.12 + belief[k] * 0.5) * fadeA;
    });
    shapeSurface(time);
  };
  let fadeA = 1;
  draw(0);

  return {
    group,
    tilts: true,
    update: (dt, time, act, camera) => {
      fade.set(act);
      fadeA = act;
      group.visible = act > 0.01;
      if (!group.visible) return;
      cloud.sync();
      probeCloud.sync();
      if (dt > 0) step(dt);
      draw(time, camera);
    },
    set: (k) => {
      if (k === 'shock') {
        setRegime(2);
        probeV.add(new THREE.Vector3(randn(), Math.abs(randn()), randn()).multiplyScalar(0.8));
      }
    },
    tap: () => {
      setRegime(2);
      probeV.add(new THREE.Vector3(randn(), Math.abs(randn()), randn()).multiplyScalar(0.8));
      return true;
    },
    readout: () => {
      const k = belief.indexOf(Math.max(...belief));
      const sp = belief.reduce((a, b, i) => a + b * REGIME_PARAMS[i][0], 0);
      const sz = belief.reduce((a, b, i) => a + b * REGIME_PARAMS[i][1], 0);
      return { regime: k, confidence: Math.round(belief[k] * 100), spread: Math.round(sp * 100) / 100, size: Math.round(sz * 100) / 100 };
    },
    dispose: () => disposeGroup(group),
  };
};
