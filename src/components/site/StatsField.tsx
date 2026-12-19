import React, { useEffect, useRef } from 'react';
import { reducedMotion } from '../landing/fx';

// The figures of the numbers band drawn by spores, the way the Z of the footer is: the first time the band comes
// into view, spores drifting above it are pulled in and settle, bottom first, into the shape of each figure.
// Once formed they shimmer a little, and the cursor scatters them. The text stays in the page, invisible, for
// screen readers and for the layout this canvas reads its places from.

type P = {
  x: number; y: number; // now
  sx: number; sy: number; // where it starts, drifting above the band
  tx: number; ty: number; // its place in the figure
  ox: number; oy: number; // pushed away by the cursor, springing back
  delay: number; bend: number; size: number; phase: number; acc: boolean;
};

const FLIGHT = 1.5; // s

// a glow sprite per colour, drawn once
const sprite = (rgb: string) => {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  if (g) {
    const r = g.createRadialGradient(8, 8, 0, 8, 8, 8);
    r.addColorStop(0, `rgba(${rgb},1)`);
    r.addColorStop(0.35, `rgba(${rgb},0.55)`);
    r.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = r;
    g.fillRect(0, 0, 16, 16);
  }
  return c;
};

const StatsField: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    const host = cv?.parentElement;
    const g = cv?.getContext('2d');
    if (!cv || !host || !g) return;
    const calm = reducedMotion();
    const INK = sprite('226,246,250');
    const ACC = sprite('54,224,238');
    let W = 1;
    let H = 1;
    let dpr = 1;
    let ps: P[] = [];
    let start = -1; // when the formation began, in s; -1 until the band is seen
    let t = 0;
    const mouse = { x: -1e4, y: -1e4 };

    // sample every figure from the text it covers, at the same font
    const build = () => {
      // the canvas reaches above the band, so the spores can be seen arriving
      const r = cv.getBoundingClientRect();
      const top = host.getBoundingClientRect().top - r.top;
      W = r.width;
      H = r.height;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      const out: P[] = [];
      const figs = Array.from(host.querySelectorAll<HTMLElement>('.zs-stat dd'));
      figs.forEach((dd, fi) => {
        const b = dd.getBoundingClientRect();
        // a figure not laid out yet (hidden, or mid-resize) has nothing to sample
        if (b.width < 1 || b.height < 1) return;
        const cs = getComputedStyle(dd);
        const fs = parseFloat(cs.fontSize);
        // px between sampled points: closer on the small figures of phones, so they stay legible
        const STEP = fs < 48 ? 2 : 3;
        const off = document.createElement('canvas');
        const pad = Math.ceil(fs * 0.2);
        off.width = Math.ceil(b.width + pad * 2);
        off.height = Math.ceil(b.height + pad * 2);
        const o = off.getContext('2d', { willReadFrequently: true });
        if (!o) return;
        o.font = `${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
        if ('letterSpacing' in o) (o as unknown as { letterSpacing: string }).letterSpacing = cs.letterSpacing;
        o.textBaseline = 'middle';
        // the figure's parts, in order: symbols red, digits blue in the sampling canvas
        let x = pad;
        const y = pad + b.height / 2;
        dd.querySelectorAll<HTMLElement>('[data-part]').forEach((part) => {
          const txt = part.textContent || '';
          o.fillStyle = part.dataset.part === 'acc' ? '#f00' : '#00f';
          o.fillText(txt, x, y);
          x += o.measureText(txt).width;
        });
        const data = o.getImageData(0, 0, off.width, off.height).data;
        for (let py = 0; py < off.height; py += STEP) {
          for (let px = 0; px < off.width; px += STEP) {
            const k = (py * off.width + px) * 4;
            if (data[k + 3] < 150) continue;
            const tx = b.left - r.left - pad + px + (Math.random() - 0.5) * 0.8;
            const ty = b.top - r.top - pad + py + (Math.random() - 0.5) * 0.8;
            // bottom first, like the Z, with the figures following one another left to right
            const v = 1 - (py - pad) / b.height;
            out.push({
              x: tx, y: ty,
              sx: tx + (Math.random() - 0.5) * 260,
              sy: top - 30 - Math.random() * Math.max(40, top - 10),
              tx, ty, ox: 0, oy: 0,
              delay: fi * 0.14 + Math.max(0, Math.min(1, v)) * 0.55 + Math.random() * 0.35,
              bend: (Math.random() - 0.5) * 0.7,
              size: (fs < 48 ? 2 : 2.6) + Math.random() * (fs < 48 ? 1.6 : 2.2),
              phase: Math.random() * Math.PI * 2,
              acc: data[k] > data[k + 2],
            });
          }
        }
      });
      ps = out;
    };

    const draw = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      if (start < 0) return;
      g.globalCompositeOperation = 'lighter';
      const el = t - start;
      for (const p of ps) {
        const q = calm ? 1 : Math.max(0, Math.min(1, (el - p.delay) / FLIGHT));
        if (q <= 0) continue;
        const e = q * q * (3 - 2 * q);
        // an arc from the start to its place
        const dx = p.tx - p.sx;
        const dy = p.ty - p.sy;
        const s = Math.sin(e * Math.PI) * p.bend;
        const jit = calm ? 0 : 0.6 * e;
        p.x = p.sx + dx * e - dy * s + Math.sin(t * 0.9 + p.phase) * jit;
        p.y = p.sy + dy * e + dx * s + Math.cos(t * 0.8 + p.phase) * jit;
        // the cursor pushes them out; they spring back
        const mx = p.x - mouse.x;
        const my = p.y - mouse.y;
        const md = Math.hypot(mx, my);
        if (md < 46 && q >= 1) {
          const f = (1 - md / 46) * 14;
          p.ox += ((mx / (md || 1)) * f - p.ox) * 0.25;
          p.oy += ((my / (md || 1)) * f - p.oy) * 0.25;
        } else {
          p.ox *= 0.9;
          p.oy *= 0.9;
        }
        const a = (0.35 + 0.65 * e) * (0.75 + 0.25 * Math.sin(t * 2.2 + p.phase));
        const sz = p.size * (1.6 - 0.6 * e);
        g.globalAlpha = Math.min(1, a);
        g.drawImage(p.acc ? ACC : INK, p.x + p.ox - sz / 2, p.y + p.oy - sz / 2, sz, sz);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    };

    let raf = 0;
    let seen = false;
    let last = performance.now();
    const frame = (now: number) => {
      raf = 0;
      t += Math.min(0.05, (now - last) / 1000);
      last = now;
      draw();
      if (seen && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const run = () => {
      if (calm) return draw();
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    build();
    const io = new IntersectionObserver(
      ([e]) => {
        seen = e.isIntersecting;
        if (seen && start < 0) start = t + 0.5;
        if (seen) run();
      },
      { threshold: 0.3 },
    );
    io.observe(host);
    // the figures are sampled from Space Grotesk: sample again once it is in, and when the band changes size
    let ready = false;
    document.fonts?.ready.then(() => {
      ready = true;
      build();
      draw();
    });
    const ro = new ResizeObserver(() => {
      if (!ready) return;
      build();
      draw();
    });
    ro.observe(host);
    const onMove = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    };
    const onLeave = () => {
      mouse.x = mouse.y = -1e4;
    };
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', onLeave);
    const onVis = () => seen && run();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  return <canvas ref={ref} className="zs-stats-field" aria-hidden="true" />;
};

export default StatsField;
