import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { PLAYGROUND_PATH } from '../../i18n/locales';
import { reducedMotion, useReveal } from '../landing/fx';
import Spreads from './Spreads';
import { faqCopy } from './faq';
import { siteCopy } from './copy';
import StatsField from './StatsField';
import { Gates, KeyCard, TechCell, useSpotlight } from './Panels';
import type { MotifKind } from './Motif';
import { VENUES } from './venues';
import { Link } from 'react-router-dom';
import './site.css';

// Three.js sits behind these two: the text paints first, the particles and the 3D models follow
const Spores = React.lazy(() => import('./Spores'));
const Lab = React.lazy(() => import('./Lab'));

const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const pad = (n: number) => String(n).padStart(2, '0');
// a figure like "$15M+" split into its parts, which StatsField reads to draw it in spores
const figure = (v: string) =>
  (v.match(/\D+|\d+(?:\.\d+)?/g) || [v]).map((part, i) => (
    <span key={i} data-part={/\d/.test(part) ? 'num' : 'acc'}>
      {part}
    </span>
  ));
const openLogin = () => window.dispatchEvent(new Event('znit:login'));
const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });

export const SECTIONS = ['strategies', 'technology', 'security', 'venues'] as const;
const TECH: MotifKind[] = ['speed', 'technology', 'performance', 'transparency', 'community', 'security'];

// below this the strategies and their panel share one column (site.css)
const NARROW = '(max-width: 980px)';
const useNarrow = () => {
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches);
  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
};

// accent: the first word of the title in the accent colour ("Where Wintermute trades")
const Head: React.FC<{ n: number; kicker: string; title: string; sub?: string; accent?: boolean }> = ({ n, kicker, title, sub, accent }) => {
  const sp = title.indexOf(' ');
  return (
  <header className="zs-head rv">
    <span className="zs-k">
      <b>{pad(n)}</b> {kicker}
    </span>
    {accent && sp > 0 ? (
      <h2>
        <em className="zs-acc">{title.slice(0, sp)}</em>
        {title.slice(sp)}
      </h2>
    ) : (
      <h2>{title}</h2>
    )}
    {sub && <p>{sub}</p>}
  </header>
  );
};

const Site: React.FC = () => {
  const { t, language } = useLanguage();
  const c = siteCopy(language);
  const root = useRef<HTMLDivElement>(null);
  const faq = faqCopy(language);
  const playground = PLAYGROUND_PATH[language];

  const items = list<{ title: string; description: string; tags: string[] }>(t('landing.strategies.items'));
  const steps = list<{ title: string; description: string }>(t('landing.process.steps'));

  const [active, setActive] = useState(0);
  const narrow = useNarrow();
  const picked = useRef(false);
  const pick = (i: number) => {
    picked.current = i !== active;
    setActive(i);
  };
  // on one column the panel opens inside the picked strategy, and the one above it closes: keep the picked row in view
  useLayoutEffect(() => {
    if (!picked.current || !narrow) return;
    picked.current = false;
    document.getElementById(`strategy-${active}`)?.scrollIntoView({ behavior: 'auto' });
  }, [active, narrow]);

  const stats = [
    { v: '50+', k: c.stats.bots },
    { v: String(items.length || 4), k: c.stats.strategies },
    { v: String(VENUES.length), k: c.stats.venues },
    { v: '$15M+', k: c.stats.volume },
    { v: '99.9%', k: c.stats.uptime },
  ];

  // the opening (hero, live market and numbers) fills the first screen on phones, so the next section starts below
  // it: the header's and the numbers band's heights, which vary with the language, go to CSS
  useLayoutEffect(() => {
    const el = root.current;
    const nav = document.querySelector<HTMLElement>('.cyber-nav');
    const stats = el?.querySelector<HTMLElement>('.zs-stats');
    if (!el || !stats) return;
    // on the root element, where the hero's height on phones reads them
    const html = document.documentElement;
    const set = () => {
      html.style.setProperty('--zs-nav-h', `${nav ? nav.offsetHeight : 0}px`);
      html.style.setProperty('--zs-stats-h', `${stats.offsetHeight}px`);
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(stats);
    if (nav) ro.observe(nav);
    return () => {
      ro.disconnect();
      html.style.removeProperty('--zs-nav-h');
      html.style.removeProperty('--zs-stats-h');
    };
  }, []);

  useReveal(root);
  const techGrid = useRef<HTMLDivElement>(null);
  useSpotlight(techGrid);
  const [keyFocus, setKeyFocus] = useState(-1);

  // arriving from another page with a section in the address (footer links)
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    const timer = window.setTimeout(() => document.getElementById(id)?.scrollIntoView(), 60);
    return () => window.clearTimeout(timer);
  }, []);

  // tell the header which section is on screen
  useEffect(() => {
    const ids = ['top', ...SECTIONS, 'start'];
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (es) => {
        const hit = es.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (hit) window.dispatchEvent(new CustomEvent('znit:section', { detail: hit.target.id }));
      },
      { rootMargin: '-40% 0px -55% 0px', threshold: [0, 0.01] }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const lab = (
    <React.Suspense fallback={<div className="zs-lab zs-lab-hold" aria-hidden="true" />}>
      <Lab active={active} title={items[active]?.title} />
    </React.Suspense>
  );

  return (
    <div ref={root} className="zs">
      <React.Suspense fallback={null}>
        <Spores />
      </React.Suspense>
      {/* ---------- hero ---------- */}
      <section id="top" className="zs-hero">
        {/* the room the particles build the order book's relief in; the caption shows while the book is live */}
        <div className="zs-hero-stage" aria-hidden="true">
          <span>
            <b>BTC/USDT</b> {c.market.source}
          </span>
        </div>
        <div className="zs-wrap zs-hero-in">
          <span className="zs-k zs-hero-k">{c.hero.kicker}</span>
          {/* every few seconds the title splits into cyan and red slices for a moment, as in the earlier landing */}
          <h1 className="zs-glitch" data-text={c.hero.title}>
            {c.hero.title}
          </h1>
          <p className="zs-lead">{c.hero.sub}</p>
          <div className="zs-actions">
            <button type="button" className="zs-btn primary" onClick={openLogin}>
              <span>{c.hero.primary}</span>
              <ArrowRight size={16} />
            </button>
            <button type="button" className="zs-btn ghost" onClick={() => goTo('strategies')}>
              <span>{c.hero.secondary}</span>
              <ArrowDown size={16} />
            </button>
          </div>
        </div>
        <Spreads label={c.market.label} source={c.market.source} spread={c.market.spread} locale={language} />
      </section>

      {/* ---------- numbers ---------- */}
      <section className="zs-stats">
        <StatsField />
        <dl className="zs-wrap zs-stats-in">
          {stats.map((s, i) => (
            <div key={i} className="zs-stat">
              <dt>{s.k}</dt>
              <dd>{figure(s.v)}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ---------- strategies: a list, and the active one running as a live model ---------- */}
      <section id="strategies" className="zs-sec">
        <div className="zs-wrap">
          <Head n={1} kicker={c.strat.kicker} title={String(t('landing.strategies.title'))} sub={c.strat.sub} />
          <div className="zs-strat">
            <ol className="zs-rows">
              {items.map((s, i) => {
                const on = i === active;
                return (
                  <li key={s.title} id={`strategy-${i}`} className={on ? 'on' : ''}>
                    <button type="button" className="zs-row" aria-expanded={on} onClick={() => pick(i)}>
                      <span className="zs-row-n">{pad(i + 1)}</span>
                      <span className="zs-row-t">{s.title}</span>
                      <ArrowRight className="zs-row-a" size={18} aria-hidden="true" />
                    </button>
                    {on && (
                      <div className="zs-row-body">
                        <p>{s.description}</p>
                        <ul className="zs-tags">
                          {list<string>(s.tags).map((tg) => (
                            <li key={tg}>{tg}</li>
                          ))}
                        </ul>
                        {/* the playground runs market making; the other three are not in it yet */}
                        {i === 0 && (
                          <Link to={playground} className="zs-try">
                            {c.play.try}
                            <ArrowUpRight size={15} aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    )}
                    {on && narrow && lab}
                  </li>
                );
              })}
            </ol>

            {!narrow && lab}
          </div>
        </div>
      </section>

      {/* ---------- playground: the call to try the strategies on real data ---------- */}
      <section className="zs-play" aria-label={c.play.kicker}>
        <div className="zs-wrap">
          <Link to={playground} className="zs-play-card rv">
            <div className="zs-play-text">
              <span className="zs-k">
                <b>▶</b> {c.play.kicker} <em className="zs-play-badge">{c.play.badge}</em>
              </span>
              <h2>{c.play.title}</h2>
              <p>{c.play.sub}</p>
              <ul className="zs-play-points">
                {c.play.points.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <span className="zs-btn primary">
                <span>{c.play.cta}</span>
                <ArrowRight size={16} />
              </span>
            </div>
            {/* a small replay: the price line draws itself and the bot's buys and sells pop along it */}
            <svg className="zs-play-chart" viewBox="0 0 420 220" aria-hidden="true">
              <rect className="zs-play-zone" x="70" y="0" width="300" height="220" />
              {/* line and marks are uncovered together, left to right, so a mark never shows before the price reaches it */}
              <g className="zs-play-run">
                <polyline className="zs-play-line" points="0,150 30,138 55,146 80,118 105,126 130,96 150,108 175,84 200,98 225,70 250,86 275,112 300,94 325,120 350,104 375,78 400,66 420,58" />
                <path className="is-buy" d="M80 132 l6 9 h-12 z" />
                <path className="is-sell" d="M175 70 l6 -9 h-12 z" />
                <path className="is-buy" d="M200 112 l6 9 h-12 z" />
                <path className="is-sell" d="M225 56 l6 -9 h-12 z" />
                <path className="is-buy" d="M275 126 l6 9 h-12 z" />
                <path className="is-sell" d="M375 64 l6 -9 h-12 z" />
              </g>
              <g className="zs-play-flags">
                <line x1="70" y1="0" x2="70" y2="220" />
                <line x1="370" y1="0" x2="370" y2="220" />
              </g>
            </svg>
          </Link>
        </div>
      </section>

      {/* ---------- technology ---------- */}
      <section id="technology" className="zs-sec zs-tone">
        <div className="zs-wrap">
          <Head n={2} kicker={c.tech.kicker} title={c.tech.title} sub={c.tech.sub} />
          <div className="zs-grid" ref={techGrid}>
            {TECH.map((key) => (
              <TechCell key={key} kind={key} title={String(t(`landing.why.reasons.${key}.title`))} text={String(t(`landing.why.reasons.${key}.description`))} />
            ))}
          </div>
        </div>
      </section>

      {/* ---------- security and risk ---------- */}
      <section id="security" className="zs-sec">
        <div className="zs-wrap">
          <Head n={3} kicker={c.sec.kicker} title={c.sec.title} sub={c.sec.sub} />
          <div className="zs-two">
            <div className="zs-panel rv">
              <h3>{c.sec.keysTitle}</h3>
              <KeyCard copy={c.sec.card} focus={keyFocus} />
              <ul className="zs-checks" onPointerLeave={() => setKeyFocus(-1)}>
                {c.sec.keys.map((k, i) => (
                  <li key={i} tabIndex={0} className={keyFocus === i ? 'is-hit' : ''} onPointerEnter={() => setKeyFocus(i)} onFocus={() => setKeyFocus(i)} onBlur={() => setKeyFocus(-1)}>
                    {k}
                  </li>
                ))}
              </ul>
            </div>
            <div className="zs-panel rv">
              <h3>{c.sec.gatesTitle}</h3>
              <Gates steps={steps} />
            </div>
          </div>
        </div>
      </section>

      {/* ---------- exchanges ---------- */}
      <section id="venues" className="zs-sec">
        <div className="zs-wrap">
          <Head n={4} kicker={c.venues.kicker} title={String(t('landing.venues.title'))} sub={String(t('landing.venues.subtitle'))} accent />
          {/* the exchanges as a row of wordmarks running right to left; the second copy closes the loop */}
          <ul className="zs-logos rv" aria-label={String(t('landing.venues.title'))}>
            <li className="zs-logos-track">
              {[0, 1].map((copy) =>
                [...VENUES, ...VENUES].map((v, i) => {
                  const real = copy === 0 && i < VENUES.length;
                  return (
                    <img
                      key={`${copy}-${i}`}
                      className="zs-logo"
                      src={`/exchanges/${v.toLowerCase()}.svg`}
                      alt={real ? v : ''}
                      aria-hidden={real ? undefined : true}
                      draggable={false}
                    />
                  );
                })
              )}
            </li>
          </ul>
          <p className="zs-fine">{t('landing.venues.note')}</p>
        </div>
      </section>

      {/* ---------- questions ---------- */}
      <section id="faq" className="zs-sec zs-tone">
        <div className="zs-wrap zs-faq">
          <Head n={5} kicker={faq.kicker} title={faq.title} sub={faq.sub} />
          <div className="zs-faq-list">
            {faq.items.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- three ways forward ---------- */}
      <section id="start" className="zs-ctas" aria-label={c.nav.access}>
        <div className="zs-wrap zs-ctas-in">
        {c.cta.map((x, i) => (
          <button
            key={x.title}
            type="button"
            className={`zs-cta zs-cta-${i}`}
            onClick={() => (i === 0 ? openLogin() : goTo(i === 1 ? 'strategies' : 'security'))}
          >
            <span className="zs-cta-t">{x.title}</span>
            <span className="zs-cta-d">{x.to}</span>
            {i === 0 ? <ArrowUpRight size={18} /> : <ArrowRight size={18} />}
          </button>
        ))}
        </div>
      </section>
    </div>
  );
};

export default Site;
