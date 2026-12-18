import React, { useEffect, useRef } from 'react';
import { reducedMotion } from '../landing/fx';

// A small live drawing for each technology card, made of square dots on a grid, the way Wintermute draws its
// thumbnails. Each dot's brightness comes from a function of its place and the time, so every motif shares one
// look. The cursor lights the dots around it; hovering the card speeds the motif up.

export type MotifKind = 'speed' | 'technology' | 'performance' | 'transparency' | 'community' | 'security';

const GAP = 7; // px between dot centres
const ACC: [number, number, number] = [54, 224, 238];
const UP: [number, number, number] = [61, 220, 151];
const DOWN: [number, number, number] = [240, 97, 109];
const INK: [number, number, number] = [183, 190, 196];

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
};

type Dot = { i: number; c: [number, number, number] };
type Scene = { W: number; H: number; t: number; mx: number; my: number };

// each motif: brightness and colour of the dot at (x, y) in px
const MOTIFS: Record<MotifKind, (x: number, y: number, s: Scene, gx: number, gy: number) => Dot> = {
  // packets racing along lanes, each with a fading trail
  speed: (x, _y, s, _gx, gy) => {
    if (gy % 3 !== 1) return { i: 0, c: INK };
    const lane = (gy - 1) / 3;
    const head = (s.t * (0.35 + hash(lane) * 0.4) + hash(lane + 9)) % 1;
    const d = (head - x / s.W + 1) % 1;
    const i = d < 0.3 ? Math.pow(1 - d / 0.3, 2) : 0;
    return { i, c: d < 0.03 ? INK : ACC };
  },
  // an order book: bids rising to the left, asks to the right, breathing
  technology: (x, y, s) => {
    const u = x / s.W;
    const v = 1 - y / s.H;
    const side = u < 0.47 ? 0 : u > 0.53 ? 1 : -1;
    if (side < 0) return { i: 0, c: INK };
    const far = side === 0 ? (0.47 - u) / 0.47 : (u - 0.53) / 0.47;
    const h = 0.12 + 0.72 * Math.pow(far, 0.75) * (1 + 0.14 * Math.sin(s.t * 2.2 + far * 18 + side * 2));
    if (v > h) return { i: 0, c: INK };
    return { i: h - v < 0.08 ? 0.95 : 0.4, c: side === 0 ? UP : DOWN };
  },
  // a heartbeat over a row of uptime blocks that fill as the scan passes
  performance: (x, y, s, gx) => {
    const u = x / s.W;
    const v = y / s.H;
    const scan = (s.t * 0.22) % 1;
    if (v > 0.72) {
      const col = Math.floor(gx / 2);
      const down = hash(col * 3.1) > 0.965;
      const filled = u < scan || u > scan + 0.04;
      return { i: filled ? 0.55 : 0.12, c: down ? DOWN : UP };
    }
    const p = u - scan;
    const beat = Math.abs(p) < 0.06 ? Math.sin((p / 0.06) * Math.PI * 2) * (1 - Math.abs(p) / 0.06) : 0;
    const line = 0.36 - beat * 0.3;
    const near = Math.abs(v - line) * s.H;
    const behind = (scan - u + 1) % 1;
    const i = near < GAP * 0.7 ? Math.max(0.15, 1 - behind * 1.6) : 0;
    return { i, c: ACC };
  },
  // an order log scrolling up, the newest line lit
  transparency: (x, _y, s, gx, gy) => {
    if (gy % 2 === 1) return { i: 0, c: INK };
    const rows = Math.floor(s.H / GAP / 2);
    const k = gy / 2;
    const step = Math.floor(s.t * 2.2);
    const id = step + k;
    const len = 0.35 + hash(id) * 0.55;
    const u = x / s.W;
    if (u > len) return { i: 0, c: INK };
    const cut1 = Math.floor(hash(id + 1) * 6) + 3;
    const cut2 = cut1 + Math.floor(hash(id + 2) * 8) + 4;
    if (gx === cut1 || gx === cut2) return { i: 0, c: INK };
    const newest = k === rows - 1;
    const side = hash(id + 5) > 0.5 ? UP : DOWN;
    return { i: newest ? 0.95 : 0.22 + (k / rows) * 0.25, c: newest ? ACC : gx < cut1 ? side : INK };
  },
  // five exchanges around one dashboard, orders flowing in; the cursor pushes the nodes away
  community: (x, y, s) => {
    const cx = s.W / 2;
    const cy = s.H / 2;
    let i = 0;
    let c = INK;
    const r = Math.hypot(x - cx, y - cy);
    if (r < GAP * 2.2) return { i: 1, c: ACC };
    for (let k = 0; k < 5; k++) {
      const a = s.t * 0.15 + (k / 5) * Math.PI * 2;
      let nx = cx + Math.cos(a) * s.W * 0.36;
      let ny = cy + Math.sin(a) * s.H * 0.36;
      const pd = Math.hypot(nx - s.mx, ny - s.my);
      if (pd < 60) {
        const push = (1 - pd / 60) * 18;
        nx += ((nx - s.mx) / (pd || 1)) * push;
        ny += ((ny - s.my) / (pd || 1)) * push;
      }
      if (Math.hypot(x - nx, y - ny) < GAP * 1.6) return { i: 0.95, c: k % 2 ? UP : INK };
      const d = segDist(x, y, nx, ny, cx, cy);
      if (d < GAP * 0.55) {
        const along = Math.hypot(x - nx, y - ny) / (Math.hypot(cx - nx, cy - ny) || 1);
        const pulse = (s.t * 0.6 + k * 0.23) % 1;
        const hit = Math.abs(along - pulse) < 0.08;
        const v = hit ? 1 : 0.32;
        if (v > i) {
          i = v;
          c = hit ? ACC : INK;
        }
      }
    }
    return { i, c };
  },
  // a vault: a dashed ring turning around a lit core, a radar sweep inside
  security: (x, y, s) => {
    const cx = s.W / 2;
    const cy = s.H / 2;
    const R = s.H * 0.4;
    const dx = x - cx;
    const dy = y - cy;
    const r = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    if (Math.abs(dx) < GAP * 1.3 && Math.abs(dy) < GAP * 1.3) return { i: 1, c: ACC };
    if (Math.abs(r - R) < GAP * 0.6) {
      const dash = Math.sin(a * 9 - s.t * 1.4) > -0.2;
      const near = Math.hypot(x - s.mx, y - s.my) < 70;
      return { i: dash ? (near ? 1 : 0.6) : 0.08, c: near ? UP : ACC };
    }
    if (r < R - GAP) {
      const sweep = (((a - s.t * 1.6) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const i = sweep > Math.PI * 1.65 ? ((sweep - Math.PI * 1.65) / (Math.PI * 0.35)) * 0.45 : 0;
      return { i, c: ACC };
    }
    return { i: 0, c: INK };
  },
};

const Motif: React.FC<{ kind: MotifKind; hot?: boolean }> = ({ kind, hot }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const hotRef = useRef(false);
  hotRef.current = !!hot;

  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext('2d');
    if (!cv || !g) return;
    const calm = reducedMotion();
    const scene: Scene = { W: 1, H: 1, t: 2.5, mx: -1e4, my: -1e4 };
    let dpr = 1;
    const size = () => {
      const r = cv.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      scene.W = Math.max(1, r.width);
      scene.H = Math.max(1, r.height);
      cv.width = Math.round(scene.W * dpr);
      cv.height = Math.round(scene.H * dpr);
    };
    size();
    const draw = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, scene.W, scene.H);
      const cols = Math.floor(scene.W / GAP);
      const rows = Math.floor(scene.H / GAP);
      const ox = (scene.W - (cols - 1) * GAP) / 2;
      const oy = (scene.H - (rows - 1) * GAP) / 2;
      const fn = MOTIFS[kind];
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          const x = ox + gx * GAP;
          const y = oy + gy * GAP;
          const d = fn(x, y, scene, gx, gy);
          const md = Math.hypot(x - scene.mx, y - scene.my);
          const lift = md < 48 ? (1 - md / 48) * 0.55 : 0;
          const i = Math.min(1, d.i + lift * (d.i > 0 ? 0.6 : 0.5));
          const a = 0.07 + i * 0.93;
          const c = i > 0.02 ? d.c : INK;
          const s = 1.3 + i * 1.5 + lift * 0.8;
          g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`;
          g.fillRect(x - s / 2, y - s / 2, s, s);
        }
      }
    };

    let raf = 0;
    let seen = false;
    let last = performance.now();
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      scene.t += dt * (hotRef.current ? 2.2 : 1);
      draw();
      if (seen && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (calm) return draw();
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const io = new IntersectionObserver(
      ([e]) => {
        seen = e.isIntersecting;
        if (seen) start();
      },
      { rootMargin: '80px' },
    );
    io.observe(cv);
    const ro = new ResizeObserver(() => {
      size();
      draw();
    });
    ro.observe(cv);
    const card = cv.parentElement;
    const onMove = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      scene.mx = e.clientX - r.left;
      scene.my = e.clientY - r.top;
      if (calm) draw();
    };
    const onLeave = () => {
      scene.mx = scene.my = -1e4;
      if (calm) draw();
    };
    card?.addEventListener('pointermove', onMove);
    card?.addEventListener('pointerleave', onLeave);
    const onVis = () => seen && start();
    document.addEventListener('visibilitychange', onVis);
    draw();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      card?.removeEventListener('pointermove', onMove);
      card?.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [kind]);

  return <canvas ref={ref} className="zs-motif" aria-hidden="true" />;
};

export default Motif;
