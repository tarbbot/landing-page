import { useEffect } from 'react';
import { reducedMotion } from '../landing/fx';

// Phones: the page moves like a feed. Each swipe moves exactly one page: the start of the next section, or, inside
// a section taller than the screen, the next screenful of it (with a little overlap to keep the reader's place).
// A short or slow swipe springs back to the page it started on. Taps, sideways drags, sliders and the open menu
// keep the browser's own behaviour.

const PAGES = '.zs-hero, .zs-sec, .zs-ctas, .zs-foot';
const SKIP = 'input, select, textarea, [role="dialog"], .nav-sheet, .nav-pop';
const OVERLAP = 0.12; // of the screen, kept from one screenful to the next inside a tall section
const MS = 520;

const stopsOf = () => {
  const html = document.documentElement;
  const vh = window.innerHeight;
  const nav = parseFloat(getComputedStyle(html).getPropertyValue('--zs-nav-h')) || 0;
  const view = vh - nav;
  const max = html.scrollHeight - vh;
  const out = new Set<number>([0]);
  document.querySelectorAll<HTMLElement>(PAGES).forEach((el) => {
    const r = el.getBoundingClientRect();
    const top = Math.round(r.top + window.scrollY - nav);
    const start = Math.max(0, Math.min(max, top));
    out.add(start);
    // a tall section: one more stop per screenful until its end is on screen
    const end = top + r.height - view;
    for (let y = start + view * (1 - OVERLAP); y < end; y += view * (1 - OVERLAP)) out.add(Math.round(Math.min(max, y)));
    if (end > start) out.add(Math.round(Math.min(max, end)));
  });
  out.add(Math.max(0, Math.round(max)));
  return Array.from(out).sort((a, b) => a - b);
};

export const useFeed = () => {
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 760px) and (pointer: coarse)');
    const html = document.documentElement;
    let raf = 0;
    let from = 0; // the page the gesture started on
    let sx = 0;
    let sy = 0;
    let t0 = 0;
    let mode: 'idle' | 'feed' | 'native' = 'idle';

    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      html.style.scrollBehavior = '';
    };
    const glide = (to: number) => {
      stop();
      const y0 = window.scrollY;
      if (Math.abs(to - y0) < 1) return;
      html.style.scrollBehavior = 'auto';
      if (reducedMotion()) {
        window.scrollTo(0, to);
        html.style.scrollBehavior = '';
        return;
      }
      const start = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / MS);
        const e = 1 - Math.pow(1 - p, 3);
        window.scrollTo(0, y0 + (to - y0) * e);
        if (p < 1) raf = requestAnimationFrame(step);
        else stop();
      };
      raf = requestAnimationFrame(step);
    };
    const nearest = (stops: number[], y: number) => stops.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a), stops[0]);

    const onStart = (e: TouchEvent) => {
      if (!mq.matches || e.touches.length !== 1) return;
      const target = e.target as Element | null;
      // the menu open, or a control that needs the finger
      if (document.body.style.overflow === 'hidden' || target?.closest(SKIP)) {
        mode = 'native';
        return;
      }
      stop();
      mode = 'idle';
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      t0 = performance.now();
      from = nearest(stopsOf(), window.scrollY);
    };
    const onMove = (e: TouchEvent) => {
      if (!mq.matches || mode === 'native' || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - sx;
      const dy = e.touches[0].clientY - sy;
      if (mode === 'idle') {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        // sideways drags (the strategy models turn) stay with the page
        mode = Math.abs(dy) > Math.abs(dx) ? 'feed' : 'native';
        if (mode === 'feed') html.style.scrollBehavior = 'auto';
      }
      if (mode !== 'feed') return;
      e.preventDefault();
      // the page follows the finger a little, so the swipe feels held
      window.scrollTo(0, from - dy * 0.35);
    };
    const onEnd = (e: TouchEvent) => {
      if (!mq.matches || mode !== 'feed') {
        mode = 'idle';
        return;
      }
      html.style.scrollBehavior = '';
      mode = 'idle';
      const dy = sy - (e.changedTouches[0]?.clientY ?? sy);
      const v = Math.abs(dy) / Math.max(1, performance.now() - t0);
      const stops = stopsOf();
      const i = stops.indexOf(nearest(stops, from));
      const go = Math.abs(dy) > 60 || (Math.abs(dy) > 20 && v > 0.35);
      const j = go ? Math.max(0, Math.min(stops.length - 1, i + (dy > 0 ? 1 : -1))) : i;
      glide(stops[j]);
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd, { passive: true });
    document.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      stop();
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, []);
};
