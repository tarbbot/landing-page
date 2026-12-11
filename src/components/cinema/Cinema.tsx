import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUpRight, Cpu, FlaskConical, Lock, Network, Radar, Search, Shield, ShieldCheck, TrendingUp, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { Counter, Scramble, reducedMotion } from '../landing/fx';
import { ArbitrageDiagram, MarketMakerDiagram, NeuralDiagram, TriangleDiagram } from '../landing/Diagrams';
import HeroBot from '../landing/HeroBot';
import Simulator from '../landing/Simulator';
import Venues from '../landing/Venues';
import { attachLens } from '../../lib/lens';
import { N_STOPS, STOPS, sectionOf } from './layout';
import { createWorld, World } from './world';
import '../../landing.css';
import './cinema.css';

const openLogin = () =>window.dispatchEvent(new Event('znit:login'));
const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const pad = (n: number) => String(n).padStart(2, '0');
const DIAGRAMS: React.FC<{ active?: boolean }>[] = [MarketMakerDiagram, ArbitrageDiagram, TriangleDiagram, NeuralDiagram];
const PROCESS_ICONS: LucideIcon[] = [Search, FlaskConical, ShieldCheck, Radar];
const WHY_ICONS: Record<string, LucideIcon> = {
  security: Shield,
  technology: Cpu,
  performance: TrendingUp,
  community: Network,
  transparency: Lock,
  speed: Zap,
};
const PAIRS = ['BTC/USDT', 'ETH/USDT', 'ETH/BTC', 'SOL/USDT', 'BNB/USDT', 'XRP/USDT', 'ARB/ETH', 'LINK/USDT'];

// Simulated spread feed: it illustrates what the scanners watch, it is not market data.
const Tape: React.FC<{ label: string }> = ({ label }) => {
  const [bps, setBps] = useState<number[]>(() => PAIRS.map(() => 2 + Math.random() * 10));
  useEffect(() => {
    if (reducedMotion()) return;
    const id = setInterval(() => setBps((p) => p.map((v) => Math.max(0.4, Math.min(24, v + (Math.random() - 0.5) * 3)))), 1100);
    return () => clearInterval(id);
  }, []);
  const row = PAIRS.map((p, i) => (
    <span key={p} className="tape-i">
      <b>{p}</b>
      <i className={bps[i] > 9 ? 'hot' : ''}>{bps[i].toFixed(1)} bps</i>
    </span>
  ));
  return (
    <div className="tape cp-tape" aria-label={label}>
      <div className="tape-tag">{label}</div>
      <div className="tape-track" aria-hidden="true">
        <div>{row}</div>
        <div>{row}</div>
      </div>
    </div>
  );
};

const Corners = () => (
  <>
    <i className="c tl" />
    <i className="c tr" />
    <i className="c bl" />
    <i className="c br" />
  </>
);

// The landing as one continuous shot: the page scrolls a track of stops, a fixed stage shows a 3D world,
// and the camera flies from stop to stop. Each chapter's content is a DOM panel placed in that world.
const Cinema: React.FC = () => {
  const { t, language } = useLanguage();
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const world = useRef<World | null>(null);
  const [mounted, setMounted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [moved, setMoved] = useState(false);
  const [fedPulse, setFedPulse] = useState(0);
  // one host element per stop: three.js places them in 3D, React renders into them through portals
  const hosts = useMemo(
    () =>
      STOPS.map((id) => {
        const el = document.createElement('div');
        el.className = `cine-panel cine-panel-${id}`;
        return el;
      }),
    []
  );

  const items = list<{ title: string; description: string; tags: string[] }>(t('landing.strategies.items'));
  const steps = list<{ title: string; description: string }>(t('landing.process.steps'));
  const boot = list<string>(t('landing.boot'));
  const rail = list<string>(t('landing.rail'));
  const stats = [
    { label: t('landing.stats.bots'), value: '50+' },
    { label: t('landing.stats.strategies'), value: '3+' },
    { label: t('landing.stats.volume'), value: '$15M+' },
    { label: t('landing.stats.uptime'), value: '99.9%' },
  ];
  const manifesto = String(t('landing.manifesto'));
  const spaced = manifesto.trim().split(/\s+/).length > 3;
  const words = spaced
    ? manifesto.split(/\s+/).filter(Boolean)
    : typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? Array.from(new (Intl as any).Segmenter(language, { granularity: 'word' }).segment(manifesto), (s: any) => s.segment as string).filter((s) => s.trim())
      : Array.from(manifesto).filter((s) => s.trim());

  const labels = [
    rail[0],
    t('landing.cine.horizon'),
    ...[0, 1, 2, 3].map((i) => items[i]?.title || rail[1]),
    rail[2],
    rail[3],
    rail[4],
    rail[5],
    rail[6],
  ].map((s) => String(s || ''));

  const stopH = () => window.innerHeight;
  // set by the gesture controller below: jump to a stop and let the camera fly there
  const goRef = useRef<(i: number) => void>(() => undefined);
  const go = (i: number) => goRef.current(i);

  // ---------- page setup: snap scrolling on the document while the film is mounted ----------
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.classList.add('zn-cine');
    let h = window.innerHeight;
    let w = window.innerWidth;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const setH = () => root.current?.style.setProperty('--stop-h', `${h}px`);
    setH();
    const onResize = () => {
      if (coarse && window.innerWidth === w && Math.abs(window.innerHeight - h) < 160) return;
      w = window.innerWidth;
      h = window.innerHeight;
      setH();
    };
    window.addEventListener('resize', onResize);
    return () => {
      html.classList.remove('zn-cine');
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // ---------- the 3D world ----------
  useLayoutEffect(() => {
    if (!stage.current || !root.current) return;
    const h = parseFloat(root.current.style.getPropertyValue('--stop-h')) || window.innerHeight;
    const w = createWorld({
      stage: stage.current,
      root: root.current,
      panels: hosts,
      calm: reducedMotion(),
      startAt: Math.min(N_STOPS - 1, window.scrollY / h),
      onFeed: () => setFedPulse((n) => n + 1),
    });
    world.current = w;
    hosts.forEach((el) => (el.style.userSelect = ''));
    setMounted(true);
    return () => {
      w.dispose();
      world.current = null;
    };
  }, [hosts]);

  // ---------- scroll drives the target stop ----------
  useEffect(() => {
    let raf = 0;
    let lastId = '';
    const run = () => {
      raf = 0;
      const h = parseFloat(root.current?.style.getPropertyValue('--stop-h') || '') || stopH();
      const T = Math.min(N_STOPS - 1, window.scrollY / h);
      world.current?.setTarget(T);
      // past the last stop the footer comes up: that last stretch moves the Z onto the wordmark
      const lastTop = (N_STOPS - 1) * h;
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      world.current?.setFooter(maxY > lastTop + 1 ? Math.min(1, Math.max(0, (window.scrollY - lastTop) / (maxY - lastTop))) : 0);
      const i = Math.round(T);
      setCurrent(i);
      if (window.scrollY > 8) setMoved(true);
      const id = sectionOf(STOPS[i]);
      if (id !== lastId) {
        lastId = id;
        window.dispatchEvent(new CustomEvent('znit:section', { detail: id }));
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    run();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // ---------- one gesture, one shot ----------
  // Wheel, trackpad, swipe and keys move exactly one stop (the footer counts as a last stop). This replaces CSS
  // scroll snapping, which re-snapped on its own whenever anything inside the page changed size.
  useEffect(() => {
    const calm = reducedMotion();
    const targets = () => {
      const h = parseFloat(root.current?.style.getPropertyValue('--stop-h') || '') || stopH();
      const list = Array.from({ length: N_STOPS }, (_, i) => i * h);
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      if (maxY > list[N_STOPS - 1] + 4) list.push(maxY);
      return list;
    };
    const nearest = (list: number[], y: number) => list.reduce((best, v, i) => (Math.abs(v - y) < Math.abs(list[best] - y) ? i : best), 0);
    let aim = -1; // the stop we are heading to, so quick repeated steps add up
    let aimAt = 0;
    const moveTo = (i: number, list = targets()) => {
      const k = Math.max(0, Math.min(list.length - 1, i));
      aim = k;
      aimAt = performance.now();
      const footer = list.length > N_STOPS && (k === list.length - 1 || nearest(list, window.scrollY) === list.length - 1);
      // the camera does the travelling between stops, so the scroll jumps; the footer is real page, so it slides
      window.scrollTo({ top: list[k], behavior: (footer && !calm ? 'smooth' : 'instant') as ScrollBehavior });
    };
    const step = (d: number) => {
      const list = targets();
      const from = aim >= 0 && performance.now() - aimAt < 900 ? aim : nearest(list, window.scrollY);
      moveTo(from + d, list);
    };
    goRef.current = (i: number) => moveTo(i);

    // a panel taller than the screen (phones) scrolls by itself before the film moves on
    const innerScroll = (t: EventTarget | null, dy: number) => {
      const cp = (t as HTMLElement | null)?.closest?.('.cp') as HTMLElement | null;
      if (!cp || cp.scrollHeight <= cp.clientHeight + 1) return false;
      return dy > 0 ? cp.scrollTop + cp.clientHeight < cp.scrollHeight - 1 : cp.scrollTop > 0;
    };

    // wheel: a stream of events with short gaps is one gesture (trackpad inertia included)
    let acc = 0;
    let last = 0;
    let locked = false;
    let lockedAt = 0;
    let lastMag = 0;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1);
      if (innerScroll(e.target, dy)) return;
      e.preventDefault();
      const now = performance.now();
      const mag = Math.abs(dy);
      // a pause, or a fresh push stronger than the fading inertia, starts a new gesture
      if (now - last > 170 || (locked && now - lockedAt > 450 && mag > lastMag * 1.6 && mag > 12)) {
        locked = false;
        acc = 0;
      }
      last = now;
      lastMag = mag;
      if (locked) return;
      acc += dy;
      if (Math.abs(acc) >= 28) {
        locked = true;
        lockedAt = now;
        step(Math.sign(acc));
        acc = 0;
      }
    };

    // touch: a vertical swipe steps; taps and horizontal drags are left alone
    let ty = 0;
    let tx = 0;
    let native = false;
    let decided = false;
    const onTouchStart = (e: TouchEvent) => {
      ty = e.touches[0].clientY;
      tx = e.touches[0].clientX;
      native = false;
      decided = false;
    };
    const onTouchMove = (e: TouchEvent) => {
      const dy = ty - e.touches[0].clientY;
      const dx = tx - e.touches[0].clientX;
      if (!decided && (Math.abs(dy) > 6 || Math.abs(dx) > 6)) {
        decided = true;
        native = Math.abs(dx) > Math.abs(dy) || innerScroll(e.target, dy);
      }
      if (decided && !native && e.cancelable) e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => {
      const dy = ty - (e.changedTouches[0]?.clientY ?? ty);
      if (decided && !native && Math.abs(dy) > 40) step(Math.sign(dy));
    };

    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || el.closest?.('input,textarea,select,[contenteditable="true"],[role="slider"]')) return;
      const k = e.key;
      let d = 0;
      if (k === 'ArrowDown' || k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && !e.shiftKey)) d = 1;
      else if (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'PageUp' || (k === ' ' && e.shiftKey)) d = -1;
      else if (k === 'Home') {
        e.preventDefault();
        moveTo(0);
        return;
      } else if (k === 'End') {
        e.preventDefault();
        moveTo(targets().length - 1);
        return;
      }
      if (!d || (k === ' ' && el.closest?.('button,a,summary'))) return;
      if ((k === 'ArrowDown' || k === 'ArrowUp' || k === ' ' || k.startsWith('Page')) && innerScroll(document.activeElement, d)) return;
      e.preventDefault();
      step(d);
    };

    // the scrollbar or the header menu can leave the page between stops: settle on the nearest one
    let settle = 0;
    const onScroll = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        const list = targets();
        const k = nearest(list, window.scrollY);
        if (Math.abs(list[k] - window.scrollY) > 2) moveTo(k, list);
        aim = -1;
      }, 260);
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(settle);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  useEffect(() => attachLens(), []);

  const here = (i: number) => current === i;

  const panels: React.ReactNode[] = [
    // 0 hero
    <div className="cp cp-hero" key="top">
      <div className="cp-hero-copy">
        <ul className="boot" aria-hidden="true">
          {boot.map((l, i) => (
            <li key={i} style={{ ['--i' as any]: i }}>
              <span>&gt;</span> {l}
            </li>
          ))}
        </ul>
        <h1 className="glitch cp-h1" data-text={t('landing.hero.title')}>
          <span className="hl-1">{t('landing.hero.title')}</span>
          <span className="hl-2">{t('landing.hero.subtitle')}</span>
        </h1>
        <p className="hero-sub">{t('landing.hero.description')}</p>
        <div className="hero-cta">
          <button type="button" className="zn-btn primary" onClick={() => go(1)}>
            <span>{t('landing.hero.ctaExplore')}</span>
            <ArrowDown size={18} />
          </button>
        </div>
      </div>
      <div className="cp-hero-hud">
        <span className="mani-k cp-k">{t('landing.heroKicker')}</span>
        <div className="hero-hud zn-panel hud beam beam-lite" aria-hidden="true">
          <Corners />
          <div className="hud-bar">
            <span>ZNIT.CORE</span>
            <span className="live">{t('landing.hud')}</span>
          </div>
          <HeroBot label={t('landing.chart')} ui={t('landing.chartUi')} />
        </div>
      </div>
      <dl className="stats cp-stats">
        {stats.map((s, i) => (
          <div key={i} className="stat" style={{ ['--i' as any]: i }}>
            <dd>
              <Counter value={s.value} />
            </dd>
            <dt>{s.label}</dt>
          </div>
        ))}
      </dl>
      <Tape label={t('landing.tape')} />
    </div>,

    // 1 manifesto: in front of the black hole
    <div className="cp cp-mani" key="manifesto">
      <div className="cp-mani-copy">
        <span className="mani-k cp-k">{t('landing.manifestoKicker')}</span>
        <p className="cp-mani-text">
          {words.map((w, i) => (
            <span key={i} className="cp-w" style={{ ['--i' as any]: i }}>
              {w}
              {spaced ? ' ' : ''}
            </span>
          ))}
        </p>
      </div>
      <span key={fedPulse} className={`cp-hint ${fedPulse ? 'fed' : ''}`} aria-hidden="true">
        {t('landing.manifestoHint')}
      </span>
    </div>,

    // 2..5 strategies
    ...[0, 1, 2, 3].map((i) => {
      const it = items[i];
      const D = DIAGRAMS[i];
      return (
        <div className="cp cp-strat" key={`s${i}`}>
          <div className="cp-strat-text">
            <span className="cp-k mani-k">
              {t('landing.strategies.title')} · {pad(i + 1)} / {pad(4)}
            </span>
            <h2 className="cp-strat-h">{it?.title}</h2>
            <p>{it?.description}</p>
            <ul className="cp-tags">
              {list<string>(it?.tags).map((tg, k) => (
                <li key={tg} style={{ ['--i' as any]: k }}>
                  {tg}
                </li>
              ))}
            </ul>
            <div className="chap-dots" aria-hidden="true">
              {[0, 1, 2, 3].map((k) => (
                <i key={k} className={k <= i ? 'on' : ''} />
              ))}
            </div>
          </div>
          <div className="strat-viz cp-viz zn-panel hud beam">
            <Corners />
            <div className="hud-bar">
              <span>{(it?.title || '').toUpperCase()}</span>
              <span className="live">{t('landing.hud')}</span>
            </div>
            <div className="cp-viz-in">{D && <D active={here(2 + i)} />}</div>
          </div>
        </div>
      );
    }),

    // 6 simulator
    <div className="cp cp-sheet" key="simulator">
      <header className="sec-head cp-head">
        <span className="cp-k mani-k">{pad(7)} · {rail[2]}</span>
        <h2>
          <Scramble text={t('landing.sim.title')} />
        </h2>
        <p>{t('landing.sim.subtitle')}</p>
      </header>
      <Simulator />
    </div>,

    // 7 venues
    <div className="cp cp-sheet" key="venues">
      <header className="sec-head cp-head">
        <span className="cp-k mani-k">{pad(8)} · {rail[3]}</span>
        <h2>
          <Scramble text={t('landing.venues.title')} />
        </h2>
        <p>{t('landing.venues.subtitle')}</p>
      </header>
      <div className="ven-wrap cp-ven">
        <Venues />
      </div>
    </div>,

    // 8 process
    <div className="cp cp-proc" key="process">
      <header className="sec-head cp-head">
        <span className="cp-k mani-k">{pad(9)} · {rail[4]}</span>
        <h2>
          <Scramble text={t('landing.process.title')} />
        </h2>
        <p>{t('landing.process.subtitle')}</p>
      </header>
      <ol className="cp-steps">
        {steps.map((s, i) => {
          const Icon = PROCESS_ICONS[i % PROCESS_ICONS.length];
          return (
            <li key={i} className="cp-step" style={{ ['--i' as any]: i }}>
              <div className="cp-node">
                <Icon size={20} />
              </div>
              <div className="cp-step-body zn-panel">
                <span className="cp-step-n">{pad(i + 1)}</span>
                <h3>{s.title}</h3>
                <p>{s.description}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>,

    // 9 why
    <div className="cp cp-why" key="why">
      <header className="sec-head cp-head">
        <span className="cp-k mani-k">{pad(10)} · {rail[5]}</span>
        <h2>
          <Scramble text={t('landing.why.title')} />
        </h2>
        <p>{t('landing.why.subtitle')}</p>
      </header>
      <div className="cp-bento">
        {Object.keys(WHY_ICONS).map((k, i) => {
          const Icon = WHY_ICONS[k];
          return (
            <article key={k} className={`cp-card zn-panel${i === 0 ? ' beam' : ''}`} style={{ ['--i' as any]: i }}>
              <Icon size={22} />
              <h3>{t(`landing.why.reasons.${k}.title`)}</h3>
              <p>{t(`landing.why.reasons.${k}.description`)}</p>
            </article>
          );
        })}
      </div>
    </div>,

    // 10 call to action, the Z gathers behind it
    <div className="cp cp-cta" key="start">
      <div className="cta-box cp-cta-box zn-panel beam beam-lite">
        <span className="cp-k mani-k">{pad(11)} · {rail[6]}</span>
        <h2>
          <Scramble text={t('landing.cta.title')} />
        </h2>
        <p>{t('landing.cta.description')}</p>
        <div className="hero-cta">
          <button type="button" className="zn-btn primary" onClick={openLogin}>
            <span>{t('landing.hero.ctaDashboard')}</span>
            <ArrowUpRight size={18} />
          </button>
          <button type="button" className="zn-btn ghost" onClick={() => go(2)}>
            <span>{t('landing.hero.ctaExplore')}</span>
          </button>
        </div>
      </div>
      <span className="cp-drag" aria-hidden="true">
        {t('landing.cine.drag')}
      </span>
    </div>,
  ];

  return (
    <div ref={root} className="zn js cine">
      {/* the scroll track: one screen per stop; ids are what the header menu scrolls to */}
      <div className="cine-track" aria-hidden="true">
        {STOPS.map((id) => (
          <div key={id} id={id} className="cine-stop" />
        ))}
      </div>

      <div ref={stage} className="cine-stage" />
      <div className="cine-vignette" aria-hidden="true" />
      <div className="cine-bars" aria-hidden="true" />
      <div className="cine-flash" aria-hidden="true" />

      <div className="cine-hud">
        <div className="cine-chapter" aria-live="polite">
          <b>{pad(current + 1)}</b>
          <span>/ {pad(N_STOPS)}</span>
          <em key={current}>{labels[current]}</em>
        </div>
        <nav className="cine-timeline" aria-label={t('landing.cine.timeline')}>
          <div className="cine-timeline-bar" aria-hidden="true">
            <i />
          </div>
          {STOPS.map((id, i) => (
            <button
              key={id}
              type="button"
              className={i === current ? 'on' : i < current ? 'past' : ''}
              style={{ ['--x' as any]: i / (N_STOPS - 1) }}
              onClick={() => go(i)}
              aria-label={`${pad(i + 1)} ${labels[i]}`}
              aria-current={i === current ? 'step' : undefined}
            >
              <span>{labels[i]}</span>
            </button>
          ))}
        </nav>
        <div className={`cine-hint ${moved ? 'off' : ''}`} aria-hidden="true">
          <i />
          {t('landing.cine.hint')}
        </div>
      </div>

      {mounted && hosts.map((el, i) => createPortal(panels[i], el))}
    </div>
  );
};

export default Cinema;
