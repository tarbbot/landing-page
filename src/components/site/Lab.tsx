import React, { useRef, useState } from 'react';
import { Zap } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import type { Instrument, Readout } from '../cinema/inst';
import { makeMarketMaker } from '../cinema/mm';
import { makeArbitrage } from '../cinema/arb';
import { makeTriangle } from '../cinema/tri';
import { makeRegime } from '../cinema/regime';
import Stage, { StageHandle } from './Stage';

// The strategies' live panel: the picked strategy as a 3D model, its readings and its controls. Loaded on demand,
// it brings Three.js with it.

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

const Lab: React.FC<{ active: number; title?: string }> = ({ active, title }) => {
  const { t, language } = useLanguage();
  const langRef = useRef(language);
  langRef.current = language;
  const locale = useRef(() => langRef.current).current;
  const [read, setRead] = useState<Readout>({});
  const [mmSpread, setMmSpread] = useState(6);
  const [arbLatency, setArbLatency] = useState(40);
  const strat = useRef<StageHandle | null>(null);
  const regimes = t('landing.lab.ai.regimes') as string[];
  const S = STRATS[active];

  const num = (v: unknown, d = 2) => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString(language, { minimumFractionDigits: d, maximumFractionDigits: d }) : '·');
  const signed = (v: unknown, d = 2) => (typeof v === 'number' && v > 0 ? '+' : '') + num(v, d);
  const tone = (v: unknown) => (typeof v === 'number' ? (v > 0 ? 'up' : v < 0 ? 'down' : '') : '');

  return (
    <div className="zs-lab">
      <div className="zs-lab-view">
        <div className="zs-lab-bar">
          <span className="zs-live">
            <i />
            {t('landing.lab.live')}
          </span>
          <span>{title}</span>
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
  );
};

export default Lab;
