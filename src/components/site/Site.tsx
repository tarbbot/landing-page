import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Zap } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import { reducedMotion, useReveal } from '../landing/fx';
import type { Instrument, Readout } from '../cinema/inst';
import { makeMarketMaker } from '../cinema/mm';
import { makeArbitrage } from '../cinema/arb';
import { makeTriangle, cycleMath } from '../cinema/tri';
import { makeRegime } from '../cinema/regime';
import { makeWaterfall } from '../cinema/waterfall';
import Stage, { StageHandle } from './Stage';
import Spores from './Spores';
import Spreads from './Spreads';
import { siteCopy } from './copy';
import StatsField from './StatsField';
import { Gates, KeyCard, TechCell, useSpotlight } from './Panels';
import type { MotifKind } from './Motif';
import { VENUES } from './venues';
import { Link } from 'react-router-dom';
import './site.css';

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

// The simulator is off for now: it comes back later as a fuller playground. Its code stays below.
const SHOW_SIMULATOR = false;
export const SECTIONS = ['strategies', 'technology', 'security', ...(SHOW_SIMULATOR ? ['simulator'] : []), 'venues'] as const;
const NOTIONALS = [1000, 10000, 100000];
const TECH: MotifKind[] = ['speed', 'technology', 'performance', 'transparency', 'community', 'security'];

// one instrument per strategy, and the angle it is seen from
type Maker = (px: () => number, dpr: () => number) => Instrument;
const STRATS: { make: (locale: () => string) => Maker; tilt: [number, number] }[] = [
  { make: () => (px, dpr) => makeMarketMaker(px, dpr), tilt: [-0.95, -0.38] },
  { make: () => () => makeArbitrage(), tilt: [-0.16, -0.5] },
  { make: (locale) => (px, dpr) => makeTriangle({ px, dpr, locale }), tilt: [0, 0] },
  { make: () => (px, dpr) => makeRegime(px, dpr), tilt: [0.22, -0.55] },
];

const Stat: React.FC<{ k: string; v: string; tone?: string }> = ({ k, v, tone }) => (
  <div className={`zs-read ${tone ? `is-${tone}` : ''}`}>
    <dt>{k}</dt>
    <dd>{v}</dd>
  </div>
);

const Range: React.FC<{ label: string; unit: string; min: number; max: number; value: number; onChange: (v: number) => void }> = ({ label, unit, min, max, value, onChange }) => (
  <label className="zs-range">
    <span>{label}</span>
    <output>
      {value} {unit}
    </output>
    <input type="range" min={min} max={max} step={1} value={value} style={{ ['--p' as any]: (value - min) / (max - min) }} onChange={(e) => onChange(+e.target.value)} />
  </label>
);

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
  const langRef = useRef(language);
  langRef.current = language;
  const locale = useRef(() => langRef.current).current;

  const items = list<{ title: string; description: string; tags: string[] }>(t('landing.strategies.items'));
  const steps = list<{ title: string; description: string }>(t('landing.process.steps'));
  const regimes = list<string>(t('landing.lab.ai.regimes'));

  const [active, setActive] = useState(0);
  const [read, setRead] = useState<Readout>({});
  const [simRead, setSimRead] = useState<Readout>({});
  const [mmSpread, setMmSpread] = useState(6);
  const [arbLatency, setArbLatency] = useState(40);
  const [sim, setSim] = useState({ notional: 10000, gap: 35, fee: 10 });
  const strat = useRef<StageHandle | null>(null);

  const num = (v: unknown, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString(language, { minimumFractionDigits: d, maximumFractionDigits: d }) : '·');
  const signed = (v: unknown, d = 2) => (typeof v === 'number' && v > 0 ? '+' : '') + num(v, d);
  const tone = (v: unknown) => (typeof v === 'number' ? (v > 0 ? 'up' : v < 0 ? 'down' : '') : '');

  // the waterfall can be dragged: the gap it reports is the one that counts
  const simGap = typeof simRead.gap === 'number' ? (simRead.gap as number) : sim.gap;
  const simM = cycleMath(sim.notional, simGap, sim.fee);

  const stats = [
    { v: '50+', k: c.stats.bots },
    { v: String(items.length || 4), k: c.stats.strategies },
    { v: String(VENUES.length), k: c.stats.venues },
    { v: '$15M+', k: c.stats.volume },
    { v: '99.9%', k: c.stats.uptime },
  ];

  useLayoutEffect(() => {
    document.documentElement.classList.add('zs-page');
    return () => document.documentElement.classList.remove('zs-page');
  }, []);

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

  const it = items[active];
  const S = STRATS[active];

  return (
    <div ref={root} className="zs">
      <Spores />
      {/* ---------- hero ---------- */}
      <section id="top" className="zs-hero">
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
      <section className="zs-stats" aria-label={c.stats.bots}>
        <StatsField />
        <dl className="zs-wrap zs-stats-in">
          {stats.map((s, i) => (
            <div key={i} className="zs-stat">
              <dd>
                {figure(s.v)}
              </dd>
              <dt>{s.k}</dt>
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
                  <li key={s.title} className={on ? 'on' : ''}>
                    <button type="button" className="zs-row" aria-expanded={on} onClick={() => setActive(i)}>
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
                        <Link to="/playground" className="zs-try">
                          {c.play.try}
                          <ArrowUpRight size={15} aria-hidden="true" />
                        </Link>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>

            <div className="zs-lab">
              <div className="zs-lab-view">
                <div className="zs-lab-bar">
                  <span className="zs-live">
                    <i />
                    {t('landing.lab.live')}
                  </span>
                  <span>{it?.title}</span>
                </div>
                <Stage
                  key={active}
                  make={S.make(locale)}
                  tilt={S.tilt}
                  fill={[0.86, 0.95, 0.94, 0.86][active]}
                  box={active === 2 ? [2.2, 1.45] : undefined}
                  onReadout={setRead}
                  handle={strat}
                  params={active === 0 ? { spread: mmSpread } : active === 1 ? { latency: arbLatency } : undefined}
                />
                <span className="zs-lab-hint">{active === 3 ? t('landing.lab.ai.hint') : t('landing.lab.drag')}</span>
              </div>
              <div className="zs-console">
                {active === 0 && (
                  <>
                    <dl className="zs-reads">
                      <Stat k={t('landing.lab.mm.fills')} v={num(read.fills, 0)} />
                      <Stat k={t('landing.lab.mm.inventory')} v={signed(read.inventory, 0)} />
                      <Stat k={t('landing.lab.mm.pnl')} v={`${signed(read.pnl, 1)} bps`} tone={tone(read.pnl)} />
                    </dl>
                    <Range label={t('landing.lab.mm.spread')} unit="bps" min={1} max={20} value={mmSpread} onChange={setMmSpread} />
                    <p className="zs-note">{t('landing.lab.mm.hint')}</p>
                  </>
                )}
                {active === 1 && (
                  <>
                    <dl className="zs-reads">
                      <Stat k={t('landing.lab.arb.gap')} v={`${num(read.gap, 1)} bps`} tone={Number(read.gap) > Number(read.cost) ? 'up' : ''} />
                      <Stat k={t('landing.lab.arb.caught')} v={num(read.caught, 0)} tone="up" />
                      <Stat k={t('landing.lab.arb.missed')} v={num(read.missed, 0)} tone="down" />
                    </dl>
                    <Range label={t('landing.lab.arb.latency')} unit="ms" min={1} max={300} value={arbLatency} onChange={setArbLatency} />
                    <p className="zs-note">
                      {t('landing.lab.arb.hint')} {t('landing.lab.arb.cost')}: {num(read.cost, 0)} bps.
                    </p>
                  </>
                )}
                {active === 2 && (
                  <>
                    <dl className="zs-reads">
                      <Stat k={t('landing.lab.tri.gap')} v={`${signed(read.gap, 0)} bps`} />
                      <Stat k={t('landing.lab.tri.breakeven')} v={`${num(read.breakeven, 1)} bps`} />
                      <Stat k={t('landing.lab.tri.result')} v={`${signed(read.net, 2)} USDT`} tone={tone(read.net)} />
                    </dl>
                    <p className="zs-note">{t('landing.lab.tri.hint')}</p>
                    {SHOW_SIMULATOR && (
                      <button type="button" className="zs-btn ghost sm" onClick={() => goTo('simulator')}>
                        <span>{t('landing.lab.tri.open')}</span>
                        <ArrowDown size={14} />
                      </button>
                    )}
                  </>
                )}
                {active === 3 && (
                  <>
                    <dl className="zs-reads">
                      <Stat k={t('landing.lab.ai.regime')} v={regimes[Number(read.regime) || 0] || ''} />
                      <Stat k={t('landing.lab.ai.confidence')} v={`${num(read.confidence, 0)}%`} />
                      <Stat k={t('landing.lab.ai.spread')} v={`×${num(read.spread, 2)}`} />
                      <Stat k={t('landing.lab.ai.size')} v={`×${num(read.size, 2)}`} />
                    </dl>
                    <button type="button" className="zs-btn ghost sm" onClick={() => strat.current?.set('shock', 1)}>
                      <Zap size={14} />
                      <span>{t('landing.lab.ai.shock')}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- playground: the call to try the strategies on real data ---------- */}
      <section className="zs-play" aria-label={c.play.kicker}>
        <div className="zs-wrap">
          <Link to="/playground" className="zs-play-card rv">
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
              <polyline
                className="zs-play-line"
                pathLength={1}
                points="0,150 30,138 55,146 80,118 105,126 130,96 150,108 175,84 200,98 225,70 250,86 275,112 300,94 325,120 350,104 375,78 400,66 420,58"
              />
              <g className="zs-play-marks">
                <path className="is-buy" style={{ animationDelay: '0.9s' }} d="M80 132 l6 9 h-12 z" />
                <path className="is-sell" style={{ animationDelay: '1.5s' }} d="M175 70 l6 -9 h-12 z" />
                <path className="is-buy" style={{ animationDelay: '2.0s' }} d="M200 112 l6 9 h-12 z" />
                <path className="is-sell" style={{ animationDelay: '2.4s' }} d="M225 56 l6 -9 h-12 z" />
                <path className="is-buy" style={{ animationDelay: '3.0s' }} d="M275 126 l6 9 h-12 z" />
                <path className="is-sell" style={{ animationDelay: '3.7s' }} d="M375 64 l6 -9 h-12 z" />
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

      {/* ---------- simulator (off for now, see SHOW_SIMULATOR) ---------- */}
      {SHOW_SIMULATOR && (
      <section id="simulator" className="zs-sec zs-tone">
        <div className="zs-wrap">
          <Head n={4} kicker={c.sim.kicker} title={String(t('landing.sim.title'))} sub={String(t('landing.sim.subtitle'))} />
          <div className="zs-simlab">
            <div className={`zs-console zs-sim ${simM.net > 0 ? 'is-win' : 'is-loss'}`}>
              <fieldset className="zs-seg">
                <legend>{t('landing.sim.notional')}</legend>
                {NOTIONALS.map((v) => (
                  <button key={v} type="button" aria-pressed={sim.notional === v} onClick={() => setSim((p) => ({ ...p, notional: v }))}>
                    {v.toLocaleString(language)}
                  </button>
                ))}
              </fieldset>
              <Range label={t('landing.sim.gap')} unit="bps" min={-50} max={150} value={simGap} onChange={(v) => setSim((p) => ({ ...p, gap: v }))} />
              <Range label={t('landing.sim.fee')} unit="bps" min={0} max={30} value={sim.fee} onChange={(v) => setSim((p) => ({ ...p, fee: v }))} />
              <ol className="zs-legs" aria-label={String(t('landing.sim.title'))}>
                <li><span>USDT</span><b>{num(sim.notional, 0)}</b></li>
                <li><span>BTC</span><b>{simM.btc.toFixed(6)}</b></li>
                <li><span>ETH</span><b>{simM.eth.toFixed(5)}</b></li>
                <li><span>USDT</span><b>{num(simM.out, 2)}</b></li>
              </ol>
              <div className="zs-out" aria-live="polite">
                <div>
                  <span>{t('landing.sim.result')}</span>
                  <strong>{signed(simM.net, 2)} USDT</strong>
                </div>
                <div>
                  <span>{t('landing.sim.breakeven')}</span>
                  <b>{num(simM.breakeven, 1)} bps</b>
                </div>
              </div>
              <p className="zs-note">{t('landing.sim.note')}</p>
            </div>
            <div className="zs-lab-view">
              <div className="zs-lab-bar">
                <span className="zs-live">
                  <i />
                  {t('landing.lab.live')}
                </span>
                <span>{t('landing.lab.sim.drag')}</span>
              </div>
              <Stage
                make={(px, dpr) => makeWaterfall({ px, dpr, locale })}
                tilt={[-0.1, -0.14]}
                fill={0.86}
                onReadout={setSimRead}
                params={{ notional: sim.notional, gap: sim.gap, fee: sim.fee }}
              />
            </div>
          </div>
        </div>
      </section>
      )}

      {/* ---------- exchanges ---------- */}
      <section id="venues" className="zs-sec">
        <div className="zs-wrap">
          <Head n={SHOW_SIMULATOR ? 5 : 4} kicker={c.venues.kicker} title={String(t('landing.venues.title'))} sub={String(t('landing.venues.subtitle'))} accent />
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
