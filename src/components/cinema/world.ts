import * as THREE from 'three';
import { CSS3DObject, CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { FOV, HORIZON_T, Layout, N_STOPS, RING_FIRST, RING_LAST, makeLayout, sampleCamera } from './layout';
import { makeGalaxy } from './galaxy';
import { makeBlackHole } from './blackhole';
import { makeCandles, makeCore, makeStars, makeWarp } from './props';
import { markZ, wordZ, zMetrics } from './glyphs';
import { Instrument, Readout } from './inst';
import { makeMarketMaker } from './mm';
import { makeArbitrage } from './arb';
import { makeTriangle } from './tri';
import { makeWaterfall } from './waterfall';
import { makeRegime } from './regime';
import { makeGlobe } from './globe';

export interface WorldOpts {
  stage: HTMLElement; // fixed full-screen host: the WebGL canvas and the CSS3D layer go in here
  root: HTMLElement; // receives --flash, --vel and --cp for the screen-space overlays
  panels: HTMLElement[]; // one DOM panel per stop
  calm: boolean; // prefers-reduced-motion: no flight, one frame per change
  startAt: number; // stop the page was opened on
  locale: () => string;
  onFeed?: () => void;
  // a few times a second: the live numbers of the instrument at the current stop
  onReadout?: (stop: number, data: Readout) => void;
}

export interface World {
  setTarget: (P: number) => void;
  setFooter: (f: number) => void;
  // a control in a panel talks to that chapter's instrument
  setParam: (stop: number, key: string, value: number | string) => void;
  dispose: () => void;
}

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));

// chapter hues, blended into the particles
const TINTS: [number, number, number][] = [
  [139, 92, 246], [255, 60, 207], [34, 230, 255], [34, 230, 255], [182, 255, 59], [139, 92, 246],
  [182, 255, 59], [255, 60, 207], [34, 230, 255], [139, 92, 246], [255, 60, 207],
];

const INTERACTIVE = 'a,button,input,select,textarea,label,[role="button"],[role="slider"],.lab-filters,.lab,.cine-hud';

export const createWorld = (o: WorldOpts): World => {
  const { stage, root, panels, calm } = o;
  const coarse = window.matchMedia('(pointer: coarse)').matches;

  // ---------- renderers ----------
  let gl: THREE.WebGLRenderer | null = null;
  try {
    gl = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
    gl.setClearColor(0x06040d, 1);
    gl.domElement.className = 'cine-gl';
    gl.domElement.setAttribute('aria-hidden', 'true');
    stage.appendChild(gl.domElement);
    document.documentElement.classList.add('cine-has-gl');
  } catch {
    gl = null;
  }
  const css = new CSS3DRenderer();
  css.domElement.className = 'cine-css';
  stage.appendChild(css.domElement);
  // the view element CSS3DRenderer moves with the camera must not catch the pointer, only the panels
  (css.domElement.firstElementChild as HTMLElement | null)?.style.setProperty('pointer-events', 'none');

  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1);
  const scene = new THREE.Scene();
  const cssScene = new THREE.Scene();

  // ---------- systems ----------
  const small = coarse || window.innerWidth <= 900;
  const galaxy = makeGalaxy(small ? 3800 : 9500, wordZ(), markZ());
  const hole = makeBlackHole();
  const candles = makeCandles(small ? 26 : 40, 8);
  const stars = makeStars(small ? 900 : 1800);
  const warp = makeWarp(small ? 500 : 1100);
  const core = makeCore();
  scene.add(stars.points, hole.group, galaxy.points, candles.mesh, warp.lines, core.group);

  // the first Z sample may use a fallback font: redo it once Space Grotesk is in
  // where the Z of the ZNIT.IO wordmark is in the footer: measured from the text range of its first letter
  let zm = zMetrics();
  const foot = { ok: false, x: 0, pageY: 0, half: 0 };
  const measureFoot = () => {
    const word = document.querySelector('.zn-foot-word');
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
  document.fonts
    ?.load('700 100px "Space Grotesk"')
    .then(() => {
      galaxy.fillZ(wordZ());
      zm = zMetrics();
      measureFoot();
    })
    .catch(() => undefined);

  const objects = panels.map((el) => {
    const obj = new CSS3DObject(el);
    cssScene.add(obj);
    return obj;
  });

  // ---------- layout ----------
  let L: Layout = makeLayout(window.innerWidth, window.innerHeight);

  // the chapter instruments, by stop
  const px = () => L.D1;
  const dpr = () => (gl ? gl.getPixelRatio() : 1);
  const inst: Record<number, Instrument> = {
    2: makeMarketMaker(px, dpr),
    3: makeArbitrage(),
    4: makeTriangle({ px, dpr, locale: o.locale }),
    5: makeRegime(px, dpr),
    6: makeWaterfall({ px, dpr, locale: o.locale }),
    7: makeGlobe(px, dpr, small),
  };
  // the angle each instrument is seen from: the canyon from above, the books from the side, and so on
  const TILT: Record<number, THREE.Euler> = {
    2: new THREE.Euler(-0.95, -0.38, 0, 'YXZ'),
    3: new THREE.Euler(-0.16, -0.5, 0, 'YXZ'),
    4: new THREE.Euler(0, 0, 0, 'YXZ'),
    5: new THREE.Euler(0.22, -0.55, 0, 'YXZ'),
    6: new THREE.Euler(-0.1, -0.14, 0, 'YXZ'),
    7: new THREE.Euler(0, 0, 0, 'YXZ'),
  };
  const instYaw: Record<number, number> = {};
  const instKeys = Object.keys(inst).map(Number);
  instKeys.forEach((k) => {
    instYaw[k] = 0;
    inst[k].group.visible = false;
    scene.add(inst[k].group);
  });
  const instQ = new THREE.Quaternion();
  const instE = new THREE.Euler();
  let readAt = 0;
  const logoEl = document.querySelector<HTMLElement>('.nav-logo');
  const logo = { x: 0, y: 0, half: 0, ok: false };

  const applyLayout = () => {
    const { W, H, S } = L;
    camera.aspect = W / H;
    camera.near = 0.02 * S;
    camera.far = 80 * S;
    camera.updateProjectionMatrix();
    if (gl) {
      gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.5));
      gl.setSize(W, H, false);
      gl.domElement.style.width = `${W}px`;
      gl.domElement.style.height = `${H}px`;
    }
    css.setSize(W, H);
    objects.forEach((obj, i) => {
      const s = L.stops[i];
      obj.position.copy(s.look);
      obj.quaternion.copy(s.quat);
      obj.element.style.width = `${W}px`;
      obj.element.style.height = `${H}px`;
    });
    const u = galaxy.uniforms;
    u.u_G.value.copy(L.galaxy.center);
    u.u_Gm.value.copy(L.galaxy.rot);
    u.u_gR.value = L.galaxy.radius;
    u.u_B.value.copy(L.hole.center);
    u.u_Bm.value.copy(L.hole.rot);
    u.u_hR.value = L.hole.radius;
    u.u_Zc.value.copy(L.zmark.center);
    u.u_zs.value = L.zmark.half;
    u.u_cloudC.value.copy(L.cloud.center);
    u.u_cloudH.value.copy(L.cloud.half);
    u.u_S.value = S;
    u.u_px.value = L.D1;
    u.u_near.value = 0.4 * S;
    u.u_aspect.value = W / H;
    u.u_dpr.value = gl ? gl.getPixelRatio() : 1;
    hole.group.position.copy(L.hole.center);
    hole.setRadius(L.hole.radius);
    candles.uniforms.u_S.value = S;
    candles.place(L.rain);
    stars.uniforms.u_R.value = 40 * S;
    stars.uniforms.u_C.value.copy(L.cloud.center);
    stars.uniforms.u_dpr.value = gl ? gl.getPixelRatio() : 1;
    warp.uniforms.u_box.value = 1.6 * S;
    core.group.position.copy(L.ring.center);
    core.group.scale.setScalar(0.2 * S);
    core.orbit.scale.setScalar((L.ring.R * 0.78) / (0.2 * S));
    // at the camera's height the orbit reads as a line across the instruments: the ring chapters do without it
    core.orbit.visible = false;
    instKeys.forEach((k) => {
      const sl = L.slots[k];
      if (!sl) return;
      inst[k].group.position.copy(sl.center);
      inst[k].group.scale.setScalar(sl.scale);
    });
    const mark = logoEl?.querySelector('svg')?.getBoundingClientRect();
    logo.ok = !!mark && mark.width > 0 && !small;
    if (mark && logo.ok) {
      logo.x = mark.left + mark.width / 2;
      logo.y = mark.top + mark.height / 2;
      logo.half = (mark.width * 38) / 42 / 2;
    }
  };
  applyLayout();

  // ---------- state ----------
  let target = o.startAt;
  let P = calm || o.startAt > 0 ? o.startAt : -1; // the film opens on a dolly into the hero
  let vel = 0;
  let time = calm ? 24 : 0;
  let intro = 0;
  let raf = 0;
  let last = performance.now();
  let drift = 0;
  let fed = 0;
  let g = 0;
  let lf = 0;
  let pulse = 0;
  let burst = 0;
  let spinG = 0, spinC = 0, yawZ = 0, vSpin = 0;
  let spinTarget: 'g' | 'c' | 'z' = 'g';
  let logoOp = 1;
  let footer = 0;
  let ff = 0;
  const tint = new THREE.Vector3(0.55, 0.36, 0.96);
  const mouse = { x: 9, y: 9, tx: 9, ty: 9, px: 0, py: 0 };
  const pos = new THREE.Vector3();
  const prevPos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler();
  const tmpV = new THREE.Vector3();
  const velW = new THREE.Vector3();
  const zRot = new THREE.Matrix4();
  const zBase = new THREE.Matrix4();
  const panelState = panels.map(() => ({ op: -1, on: false, vis: true }));
  let lastVars = '';

  const frame = (now: number) => {
    const dt = calm ? 0 : Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    intro += dt;
    const { S, W, H, D1 } = L;

    // ---------- the camera chases the scroll on a critically damped spring ----------
    if (calm) {
      P = target;
      vel = 0;
    } else {
      const K = intro < 3.2 && target < 0.6 ? 5 + (26 - 5) * sstep(0.4, 3.2, intro) : 26;
      const acc = K * (target - P) - 2 * Math.sqrt(K) * vel;
      vel = clamp(vel + acc * dt, -4.5, 4.5);
      P += vel * dt;
      if (Math.abs(target - P) < 1e-4 && Math.abs(vel) < 1e-4) {
        P = target;
        vel = 0;
      }
    }
    sampleCamera(L, P, pos, quat);

    // pointer parallax: a small orbit, so panels lean toward the cursor without losing their focus
    mouse.px += ((mouse.tx < 5 ? mouse.tx : 0) - mouse.px) * (calm ? 1 : 1 - Math.pow(0.04, dt));
    mouse.py += ((mouse.ty < 5 ? mouse.ty : 0) - mouse.py) * (calm ? 1 : 1 - Math.pow(0.04, dt));
    const par = calm ? 0 : 1;
    tmpE.set(mouse.py * 0.012 * par, -mouse.px * 0.018 * par, 0, 'YXZ');
    camera.quaternion.copy(quat).multiply(tmpQ.setFromEuler(tmpE));
    camera.position.copy(pos).add(tmpV.set(mouse.px * 0.018 * S * par, mouse.py * 0.012 * S * par, 0).applyQuaternion(quat));
    camera.updateMatrixWorld();
    if (dt > 0) velW.copy(pos).sub(prevPos).divideScalar(dt);
    prevPos.copy(pos);

    // ---------- panels: visible near their stop, interactive only at it ----------
    const inRing = P > RING_FIRST - 0.6 && P < RING_LAST + 0.6;
    panels.forEach((el, i) => {
      const d = Math.abs(P - i);
      const ringPanel = i >= RING_FIRST && i <= RING_LAST;
      const vis = d < 1.15 || (inRing && ringPanel && d < 2.2);
      // ring panels stay as faint screens around the room; elsewhere the next shot only shows once it is close
      const fade = ringPanel && inRing ? clamp(1 - sstep(0.2, 1.0, d) * 0.85 - sstep(1.0, 2.2, d) * 0.15) : 1 - sstep(0.12, 0.8, d);
      // the footer takes over the last shot: the panel steps back as it comes up
      const op = vis ? Math.round(fade * clamp(1 - ff * 1.6) * 40) / 40 : 0;
      const st = panelState[i];
      if (st.vis !== vis) {
        st.vis = vis;
        objects[i].visible = vis;
      }
      if (st.op !== op) {
        st.op = op;
        el.style.opacity = String(op);
      }
      const on = Math.round(target) === i && d < 0.45;
      if (st.on !== on) {
        st.on = on;
        el.classList.toggle('is-here', on);
        el.style.pointerEvents = on ? 'auto' : 'none';
        if (on) {
          el.removeAttribute('inert');
          el.removeAttribute('aria-hidden');
        } else {
          el.setAttribute('inert', '');
          el.setAttribute('aria-hidden', 'true');
        }
      }
    });

    // ---------- the universe follows the film ----------
    const u = galaxy.uniforms;
    const near1 = Math.abs(P - 1) < 0.35;
    if (P < 0.5) {
      drift = 0;
      fed = 0;
    } else if (near1) drift = Math.min(0.35, drift + dt * 0.03);
    const gGoal = clamp(sstep(0.45, 1.0, P) * 0.25 + drift + fed + sstep(1.0, HORIZON_T, P));
    g += (gGoal - g) * (calm ? 1 : 1 - Math.pow(0.25, dt));
    const h = sstep(0.2, 0.9, P);
    const e = sstep(HORIZON_T - 0.04, 2.7, P);
    const zq = sstep(9.15, 10, P);
    const lT = logo.ok && !calm ? 1 - sstep(0.04, 0.32, Math.abs(P)) : 0;
    lf += (lT - lf) * (calm ? 1 : 1 - Math.pow(lT < lf ? 0.02 : 0.2, dt));
    const op = Math.round((1 - 0.88 * sstep(0.35, 1, lf)) * 50) / 50;
    if (logoEl && op !== logoOp) {
      logoOp = op;
      logoEl.style.opacity = op === 1 ? '' : String(op);
    }
    pulse = Math.max(0, pulse - dt * 1.6);
    burst = Math.max(0, burst - dt / 0.9);

    // drag gives the object on screen a spin that carries on and fades
    if (spinTarget === 'g') spinG += vSpin * dt;
    else if (spinTarget === 'c') spinC += vSpin * dt;
    else yawZ += vSpin * dt;
    vSpin *= Math.exp(-dt * 2.2);
    yawZ *= Math.exp(-dt * 0.35);

    const ti = TINTS[Math.min(N_STOPS - 1, Math.max(0, Math.round(P)))];
    tint.lerp(tmpV.set(ti[0] / 255, ti[1] / 255, ti[2] / 255), calm ? 1 : 1 - Math.pow(0.3, dt));

    // the hole: fades just before the camera reaches it, the flash covers the crossing
    const holeOn = sstep(0.15, 0.75, P) * (1 - sstep(HORIZON_T - 0.16, HORIZON_T - 0.03, P)) * (1 - sstep(HORIZON_T + 0.02, HORIZON_T + 0.4, P));
    hole.uniforms.u_on.value = holeOn;
    hole.uniforms.u_time.value = time;
    hole.uniforms.u_pulse.value = pulse;
    hole.group.visible = holeOn > 0.01;
    tmpV.copy(L.hole.center).applyMatrix4(camera.matrixWorldInverse);
    const hDepth = -tmpV.z;
    if (hDepth > 0) {
      tmpV.copy(L.hole.center).project(camera);
      u.u_Bn.value.set(tmpV.x, tmpV.y, ((L.hole.radius * 1.5) / hDepth) * camera.projectionMatrix.elements[5]);
    }
    u.u_Bd.value = hDepth;
    u.u_lens.value = hDepth > 0 ? holeOn : 0;

    // footer: the Z lies flat on the wordmark's first letter, on a plane in front of the lens
    ff += (footer - ff) * (calm ? 1 : 1 - Math.pow(0.004, dt));
    if (ff < 1e-3 && footer === 0) ff = 0;
    u.u_f.value = foot.ok ? ff : 0;
    if (foot.ok && ff > 0) {
      const df = 0.8 * D1;
      const thf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
      const fx = (foot.x / W) * 2 - 1;
      const fy = -(((foot.pageY - window.scrollY) / H) * 2 - 1);
      u.u_Zc2.value.set(fx * df * thf * (W / H), fy * df * thf, -df).applyMatrix4(camera.matrixWorld);
      u.u_zs2.value = (foot.half / (H / 2)) * df * thf;
      u.u_Zm2.value.setFromMatrix4(camera.matrixWorld);
    }

    // header logo: a plane in front of the lens, where the mark is on screen
    if (logo.ok) {
      const dl = 0.55 * D1;
      const th = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
      const nx = (logo.x / W) * 2 - 1;
      const ny = -((logo.y / H) * 2 - 1);
      u.u_lc.value.set(nx * dl * th * (W / H), ny * dl * th, -dl).applyMatrix4(camera.matrixWorld);
      u.u_ls.value = (logo.half / (H / 2)) * dl * th;
      u.u_lm.value.setFromMatrix4(camera.matrixWorld);
    }

    u.u_time.value = time;
    u.u_spin.value = spinG;
    u.u_h.value = h;
    u.u_g.value = g;
    u.u_e.value = e;
    u.u_z.value = zq;
    u.u_l.value = lf;
    u.u_burst.value = burst;
    mouse.x += (mouse.tx - mouse.x) * (calm ? 1 : 1 - Math.pow(0.0005, dt));
    mouse.y += (mouse.ty - mouse.y) * (calm ? 1 : 1 - Math.pow(0.0005, dt));
    u.u_mouse.value.set(mouse.x, mouse.y);
    u.u_tint.value.copy(tint);
    zBase.identity().setFromMatrix3(L.zmark.rot);
    zRot.makeRotationY(yawZ + Math.sin(time * 0.35) * 0.12);
    u.u_Zm.value.setFromMatrix4(zBase.multiply(zRot));

    candles.uniforms.u_time.value = time;
    stars.uniforms.u_time.value = time;
    core.update(time, sstep(1.3, 1.95, P) * (1 - sstep(5.5, 6.3, P)), spinC);

    // the crossing: streaks along the motion, strongest through the horizon and on fast flights
    const speed = velW.length();
    const cross = 1 - sstep(0.04, 0.45, Math.abs(P - HORIZON_T));
    warp.uniforms.u_on.value = calm ? 0 : clamp(Math.max(cross, (Math.abs(vel) - 1.2) / 2.5));
    warp.uniforms.u_cam.value.copy(pos);
    if (speed > 1) warp.uniforms.u_dir.value.copy(velW).divideScalar(speed);
    warp.uniforms.u_len.value = Math.min(speed * 0.09, 1.1 * S);
    warp.lines.visible = warp.uniforms.u_on.value > 0.01;

    // ---------- instruments: alive near their chapter, read out at it ----------
    instKeys.forEach((k) => {
      const it = inst[k];
      const sl = L.slots[k];
      const d = Math.abs(P - k);
      const act = gl && sl ? 1 - sstep(0.35, 1.25, d) : 0;
      if (!dragI || dragI !== k) instYaw[k] *= Math.exp(-dt * 1.6);
      if (sl && act > 0.01) {
        const t = TILT[k];
        instE.set(t.x + (calm ? 0 : Math.sin(time * 0.23 + k) * 0.025), t.y + instYaw[k] + (calm ? 0 : Math.sin(time * 0.17 + k) * 0.05), t.z, 'YXZ');
        it.group.quaternion.copy(sl.quat).multiply(instQ.setFromEuler(instE));
      }
      it.update(dt, time, act, camera);
    });
    if (o.onReadout && (calm || now - readAt > 200)) {
      readAt = now;
      const k = Math.round(target);
      if (inst[k] && Math.abs(P - k) < 0.6) o.onReadout(k, inst[k].readout());
    }

    if (gl) gl.render(scene, camera);
    css.render(cssScene, camera);

    const flash = calm ? 0 : Math.max(0, 1 - Math.abs(P - HORIZON_T) / 0.09);
    const vars = `${flash.toFixed(3)}|${Math.min(1, Math.abs(vel) / 2.6).toFixed(3)}|${clamp(P / (N_STOPS - 1)).toFixed(4)}|${ff.toFixed(3)}`;
    if (vars !== lastVars) {
      lastVars = vars;
      const [f, v, c, ft] = vars.split('|');
      root.style.setProperty('--flash', f);
      root.style.setProperty('--vel', v);
      root.style.setProperty('--cp', c);
      root.style.setProperty('--foot', ft);
    }
  };

  const loop = (now: number) => {
    raf = 0;
    if (!document.hidden) frame(now);
    else last = now;
    raf = requestAnimationFrame(loop);
  };
  const redraw = () => {
    if (!raf) raf = requestAnimationFrame((now) => {
      raf = 0;
      frame(now);
    });
  };

  // ---------- input ----------
  const instAt = () => {
    const k = Math.round(target);
    return inst[k] && Math.abs(P - k) < 0.35 ? k : 0;
  };
  const onMove = (ev: PointerEvent) => {
    const touch = ev.pointerType === 'touch';
    if (drag.on) {
      const dx = ev.clientX - drag.x;
      const dy = touch ? 0 : ev.clientY - drag.y;
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      if (Math.abs(ev.clientX - drag.x0) > 6 || Math.abs(ev.clientY - drag.y0) > 6) drag.moved = true;
      if (dragI) {
        const it = inst[dragI];
        if (!it.drag?.(dx / L.W, dy / L.H) && it.tilts) instYaw[dragI] = clamp(instYaw[dragI] + (dx / L.W) * 3.2, -0.9, 0.9);
        if (calm) redraw();
      } else if (!touch) vSpin = clamp(vSpin * 0.6 + (dx / L.W) * 60, -9, 9);
    }
    if (touch) return;
    mouse.tx = (ev.clientX / L.W) * 2 - 1;
    mouse.ty = -((ev.clientY / L.H) * 2 - 1);
    const k = instAt();
    if (k && !drag.on && !(ev.target as HTMLElement).closest?.(INTERACTIVE)) inst[k].hover?.(mouse.tx, mouse.ty, camera);
  };
  const onLeave = () => {
    mouse.tx = mouse.ty = 9;
  };
  const drag = { on: false, x: 0, x0: 0, y: 0, y0: 0, moved: false };
  let dragI = 0;
  const onDown = (ev: PointerEvent) => {
    if ((ev.target as HTMLElement).closest?.(INTERACTIVE)) return;
    dragI = instAt();
    drag.on = ev.pointerType !== 'touch' || !!dragI;
    drag.x = drag.x0 = ev.clientX;
    drag.y = drag.y0 = ev.clientY;
    drag.moved = false;
    spinTarget = P < 0.6 ? 'g' : P > 9.3 ? 'z' : 'c';
  };
  const onUp = (ev: PointerEvent) => {
    const wasDrag = drag.on && drag.moved;
    drag.on = false;
    const k = dragI;
    dragI = 0;
    if (wasDrag || (ev.target as HTMLElement).closest?.(INTERACTIVE)) return;
    if (k && inst[k].tap) {
      const hit = inst[k].tap?.((ev.clientX / L.W) * 2 - 1, -((ev.clientY / L.H) * 2 - 1), camera);
      if (calm) redraw();
      if (hit) return;
    }
    if (Math.abs(P - 1) < 0.4) {
      fed = Math.min(0.45, fed + 0.09);
      pulse = 1;
      o.onFeed?.();
    } else if (P > 1.8) burst = 1;
    if (calm) redraw();
  };
  let lastW = window.innerWidth;
  let lastH = window.innerHeight;
  const onResize = () => {
    const w = window.innerWidth;
    const hh = window.innerHeight;
    // phones: the URL bar shows and hides while scrolling; that is not worth rebuilding the world
    if (coarse && w === lastW && Math.abs(hh - lastH) < 160) return;
    lastW = w;
    lastH = hh;
    L = makeLayout(w, hh);
    applyLayout();
    measureFoot();
    redraw();
  };

  window.addEventListener('resize', onResize);
  if (!calm) {
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
  }
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  if (calm) redraw();
  else raf = requestAnimationFrame(loop);

  return {
    // 0..1: how far the footer has come up over the last shot
    setFooter: (f: number) => {
      const next = clamp(f);
      if (next > 0 && footer === 0) measureFoot();
      footer = next;
      if (calm) redraw();
    },
    setParam: (stop, key, value) => {
      inst[stop]?.set?.(key, value);
      if (calm) redraw();
    },
    setTarget: (t: number) => {
      target = clamp(t, 0, N_STOPS - 1);
      if (calm) redraw();
    },
    dispose: () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      document.documentElement.classList.remove('cine-has-gl');
      if (logoEl) logoEl.style.opacity = '';
      objects.forEach((obj) => cssScene.remove(obj));
      instKeys.forEach((k) => {
        scene.remove(inst[k].group);
        inst[k].dispose();
      });
      scene.traverse((ob) => {
        const m = ob as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      gl?.dispose();
      gl?.domElement.remove();
      css.domElement.remove();
    },
  };
};
