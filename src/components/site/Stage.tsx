import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { Instrument, Readout } from '../cinema/inst';
import { reducedMotion } from '../landing/fx';

// One instrument (see cinema/inst.ts) in its own canvas. The camera sits where 1 world unit is 1 CSS pixel,
// the scale the instruments' shaders were written for, and the instrument fills about the smaller side.
// It only renders while on screen and with the tab visible.

export interface StageHandle {
  set: (key: string, value: number | string) => void;
}

interface StageProps {
  make: (px: () => number, dpr: () => number) => Instrument;
  // the angle the instrument is seen from
  tilt: [number, number];
  // how much of the smaller side the instrument's [-1, 1] box takes
  fill?: number;
  // the instrument's extent in its own units, width and height; it is scaled to fit the stage
  box?: [number, number];
  onReadout?: (r: Readout) => void;
  handle?: React.MutableRefObject<StageHandle | null>;
  // values passed to the instrument's set(), on mount and whenever one changes
  params?: Record<string, number | string>;
  className?: string;
}

const FOV = 40;

const Stage: React.FC<StageProps> = ({ make, tilt, fill = 0.82, box, onReadout, handle, params, className }) => {
  const host = useRef<HTMLDivElement>(null);
  const local = useRef<StageHandle | null>(null);
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const readRef = useRef(onReadout);
  readRef.current = onReadout;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let gl: THREE.WebGLRenderer;
    try {
      gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      el.classList.add('no-gl');
      return;
    }
    const calm = reducedMotion();
    const small = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 900;
    gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.5));
    gl.setClearColor(0x000000, 0);
    gl.domElement.setAttribute('aria-hidden', 'true');
    el.appendChild(gl.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 10);
    let D1 = 1;
    const inst = make(
      () => D1,
      () => gl.getPixelRatio()
    );
    scene.add(inst.group);
    const base = new THREE.Euler(tilt[0], tilt[1], 0, 'YXZ');
    let yaw = 0;
    let W = 1;
    let H = 1;

    const size = () => {
      W = Math.max(1, el.clientWidth);
      H = Math.max(1, el.clientHeight);
      D1 = H / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
      camera.aspect = W / H;
      camera.near = D1 * 0.05;
      camera.far = D1 * 10;
      camera.position.set(0, 0, D1);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      gl.setSize(W, H, false);
      inst.group.scale.setScalar((box ? Math.min(W / box[0], H / box[1]) : Math.min(W, H) / 2) * fill);
      need = true;
    };

    // ---------- loop: only while visible ----------
    let raf = 0;
    let visible = false;
    let need = true;
    let last = performance.now();
    let readAt = 0;
    const e = new THREE.Euler();
    const frame = (now: number) => {
      raf = 0;
      const dt = calm ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = now / 1000;
      if (!drag.on) yaw *= Math.exp(-dt * 1.6);
      e.set(base.x + (calm ? 0 : Math.sin(time * 0.23) * 0.025), base.y + yaw + (calm ? 0 : Math.sin(time * 0.17) * 0.05), 0, 'YXZ');
      inst.group.quaternion.setFromEuler(e);
      inst.update(dt, time, 1, camera);
      gl.render(scene, camera);
      if (readRef.current && now - readAt > 200) {
        readAt = now;
        readRef.current(inst.readout());
      }
      need = false;
      if (visible && !document.hidden && !calm) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf && visible && (need || !calm)) raf = requestAnimationFrame(frame);
    };

    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) {
        last = performance.now();
        kick();
      }
    }, { rootMargin: '120px' });
    io.observe(el);
    const ro = new ResizeObserver(() => {
      size();
      kick();
    });
    ro.observe(el);
    const onVis = () => {
      last = performance.now();
      kick();
    };
    document.addEventListener('visibilitychange', onVis);
    size();

    local.current = {
      set: (k, v) => {
        inst.set?.(k, v);
        need = true;
        kick();
      },
    };
    if (handle) handle.current = local.current;
    Object.entries(paramsRef.current || {}).forEach(([k, v]) => inst.set?.(k, v));

    // ---------- pointer: drag turns or drives, tap and hover hit ----------
    const drag = { on: false, x: 0, y: 0, x0: 0, y0: 0 };
    const ndc = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return [((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1)];
    };
    const down = (ev: PointerEvent) => {
      drag.on = true;
      drag.x = drag.x0 = ev.clientX;
      drag.y = drag.y0 = ev.clientY;
      el.setPointerCapture?.(ev.pointerId);
    };
    const move = (ev: PointerEvent) => {
      if (drag.on) {
        const dx = ev.clientX - drag.x;
        const dy = ev.clientY - drag.y;
        drag.x = ev.clientX;
        drag.y = ev.clientY;
        if (!inst.drag?.(dx / W, dy / H) && inst.tilts) yaw = Math.min(0.9, Math.max(-0.9, yaw + (dx / W) * 3.2));
      } else if (inst.hover) {
        const [x, y] = ndc(ev);
        inst.hover(x, y, camera);
      }
      need = true;
      kick();
    };
    const up = (ev: PointerEvent) => {
      const moved = Math.abs(ev.clientX - drag.x0) > 6 || Math.abs(ev.clientY - drag.y0) > 6;
      drag.on = false;
      if (!moved && inst.tap) {
        const [x, y] = ndc(ev);
        inst.tap(x, y, camera);
      }
      need = true;
      kick();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      local.current = null;
      if (handle) handle.current = null;
      scene.remove(inst.group);
      inst.dispose();
      gl.dispose();
      gl.domElement.remove();
    };
    // the instrument is built once per mount; callers remount with a key to switch instruments
  }, []);

  // only the values that changed: an instrument the reader dragged keeps its own state for the others
  const sent = useRef<Record<string, number | string>>({ ...(params || {}) });
  const sig = JSON.stringify(params || {});
  useEffect(() => {
    Object.entries(paramsRef.current || {}).forEach(([k, v]) => {
      if (sent.current[k] === v) return;
      sent.current[k] = v;
      local.current?.set(k, v);
    });
  }, [sig]);

  return <div ref={host} className={`zs-stage ${className || ''}`} aria-hidden="true" />;
};

export default Stage;
