// Playground: an exchange-style screen where a visitor backtests a bot on real candles from a real
// exchange, in the browser. The chart stays live (the exchange's websocket), and a run replays the
// chosen window at the chosen speed, marking the start, the end and every decision on the chart.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Square } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import PriceChart, { type ChartHandle, type Mark } from './Chart';
import Report from './Report';
import { pgCopy } from './copy';
import { Backtest, STRATEGIES, defaults, type Fill, type Result, type Snapshot, type StrategyId } from './engine';
import {
  ASSETS,
  TF_SEC,
  VENUES,
  WARMUP,
  WINDOWS,
  fetchCandles,
  fetchTicker,
  foldTrades,
  symbolOf,
  venueOf,
  watchLive,
  type Asset,
  type Book,
  type Candle,
  type ExchangeId,
  type Tape,
  type Ticker,
} from './market';
import '../site/site.css';
import './playground.css';

const SPEEDS = [1, 2, 5, 10, 50, 0]; // 0 = as fast as the browser goes
const PER_SEC = 2; // candles per second at 1x
const MAX_PER_FRAME = 400;

type Run = 'idle' | 'running' | 'paused' | 'done';

const digitsFor = (p: number) => (p >= 1000 ? 2 : p >= 10 ? 2 : p >= 1 ? 3 : 4);

// skeletons: a shimmering bar in place of a value still on its way
const Skel: React.FC<{ w: string }> = ({ w }) => <i className="zs-skel" style={{ width: w }} />;
const SKEL_ROWS = ['6ch', '5ch', '7ch', '5ch', '6ch', '4ch', '7ch', '5ch', '6ch', '5ch'];
// a loose price path, as [top %, height %] per candle, drawn while the real candles load
const SKEL_CANDLES = Array.from({ length: 48 }, (_, i) => {
  const mid = 46 - Math.sin(i / 6) * 14 - Math.sin(i / 2.3) * 4;
  const h = 6 + ((i * 7) % 9);
  return [Math.round(mid - h / 2), h] as const;
});

const Playground: React.FC = () => {
  const { language } = useLanguage();
  const copy = pgCopy(language);
  const locale = language;

  // ---------- market selection ----------
  const [venue, setVenue] = useState<ExchangeId>('binance');
  const [asset, setAsset] = useState<Asset>('BTC');
  const [winId, setWinId] = useState('24h');
  const win = WINDOWS.find((w) => w.id === winId) || WINDOWS[1];
  const symbol = symbolOf(venue, asset);
  const quote = venueOf(venue).quote;

  // ---------- bot settings ----------
  const [strategy, setStrategy] = useState<StrategyId>('mm');
  const [params, setParams] = useState<Record<StrategyId, Record<string, number>>>(() => ({
    mm: defaults('mm'),
    grid: defaults('grid'),
    meanrev: defaults('meanrev'),
    trend: defaults('trend'),
  }));
  const [balance, setBalance] = useState(10000);
  const [feeBps, setFeeBps] = useState(10);
  const [speed, setSpeed] = useState(10);

  // ---------- market data ----------
  const chart = useRef<ChartHandle>(null);
  const candles = useRef<Candle[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [reload, setReload] = useState(0);
  const [ticker, setTicker] = useState<Ticker | null>(null);
  const [book, setBook] = useState<Book | null>(null);
  const [bookState, setBookState] = useState<'ok' | 'off' | 'wait'>('wait');
  const [tape, setTape] = useState<Tape[]>([]);
  const [live, setLive] = useState(false);
  const [digits, setDigits] = useState(2);
  const [side, setSide] = useState<'book' | 'trades'>('book');
  const tfRef = useRef(TF_SEC[win.tf]);
  tfRef.current = TF_SEC[win.tf];

  // ---------- simulation ----------
  const [run, setRun] = useState<Run>('idle');
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [log, setLog] = useState<Fill[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const bt = useRef<Backtest | null>(null);
  const marks = useRef<Mark[]>([]);
  const runRef = useRef<Run>('idle');
  runRef.current = run;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const reportRef = useRef<HTMLDivElement>(null);
  const locked = run === 'running' || run === 'paused';

  useEffect(() => {
    document.documentElement.classList.add('zs-page');
    return () => document.documentElement.classList.remove('zs-page');
  }, []);

  const resetSim = useCallback(() => {
    bt.current = null;
    marks.current = [];
    setRun('idle');
    setSnap(null);
    setLog([]);
    setResult(null);
    chart.current?.setMarks([]);
    chart.current?.setZone(null, null);
  }, []);

  // history: the window plus a warm-up, whenever the market or the window changes
  useEffect(() => {
    const ctl = new AbortController();
    setLoadState('loading');
    resetSim();
    const since = Date.now() - win.ms - WARMUP * TF_SEC[win.tf] * 1000;
    fetchCandles(venue, symbol, win.tf, since, ctl.signal)
      .then((cs) => {
        if (ctl.signal.aborted) return;
        if (cs.length < 10) throw new Error('few candles');
        candles.current = cs;
        const d = digitsFor(cs[cs.length - 1].close);
        setDigits(d);
        chart.current?.setCandles(cs, d);
        setLoadState('ok');
      })
      .catch(() => !ctl.signal.aborted && setLoadState('error'));
    return () => ctl.abort();
  }, [venue, symbol, win.ms, win.tf, reload, resetSim]);

  // live: trades fold into the last candle, ticker and book refresh the side panels
  useEffect(() => {
    let alive = true;
    setTicker(null);
    setBook(null);
    setTape([]);
    setLive(false);
    setBookState('wait');
    fetchTicker(venue, symbol)
      .then((t) => alive && setTicker((cur) => cur || t))
      .catch(() => undefined);
    let pendingTape: Tape[] = [];
    let pendingBook: Book | null = null;
    let raf = 0;
    const flush = () => {
      raf = 0;
      if (!alive) return;
      if (pendingTape.length) {
        const add = pendingTape;
        pendingTape = [];
        setTape((cur) => {
          const seen = new Set(cur.map((x) => x.id));
          return [...add.filter((x) => !seen.has(x.id)).reverse(), ...cur].slice(0, 40);
        });
      }
      if (pendingBook) {
        setBook(pendingBook);
        pendingBook = null;
      }
    };
    const schedule = () => {
      if (!raf) raf = window.setTimeout(flush, 250) as unknown as number;
    };
    const stop = watchLive(venue, symbol, {
      trades: (ts) => {
        const cs = candles.current;
        if (cs.length) {
          const last = cs[cs.length - 1];
          const fresh = ts.filter((t) => t.ts / 1000 >= last.time);
          for (const c of foldTrades(last, fresh, tfRef.current)) {
            if (c.time === cs[cs.length - 1].time) cs[cs.length - 1] = c;
            else if (c.time > cs[cs.length - 1].time) cs.push(c);
            chart.current?.update(c);
          }
        }
        pendingTape = pendingTape.concat(ts.slice(-20));
        schedule();
      },
      ticker: (t) => alive && setTicker(t),
      book: (b) => {
        pendingBook = b;
        schedule();
      },
      status: (s) => {
        if (!alive) return;
        setLive(s.trades);
        setBookState(s.book);
      },
    });
    return () => {
      alive = false;
      if (raf) clearTimeout(raf);
      stop();
    };
  }, [venue, symbol]);

  // ---------- the replay loop ----------
  useEffect(() => {
    if (run !== 'running') return;
    let raf = 0;
    let last = performance.now();
    let carry = 0;
    let paintAt = 0;
    const paint = (force = false) => {
      const b = bt.current;
      if (!b) return;
      const now = performance.now();
      if (!force && now - paintAt < 90) return;
      paintAt = now;
      chart.current?.setMarks(marks.current);
      const cur = b.candles[Math.min(b.cursor, b.candles.length) - 1];
      if (cur) chart.current?.setZone(b.startTime, cur.time);
      setSnap(b.snapshot());
    };
    const tick = (now: number) => {
      const b = bt.current;
      if (!b || runRef.current !== 'running') return;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const sp = speedRef.current;
      carry += sp === 0 ? MAX_PER_FRAME : dt * PER_SEC * sp;
      let steps = Math.floor(carry);
      carry -= steps;
      const fresh: Fill[] = [];
      while (steps-- > 0 && !b.done) {
        const fills = b.step();
        for (const f of fills) {
          fresh.push(f);
          marks.current.push({ time: f.time, kind: f.side });
        }
      }
      if (fresh.length) setLog((cur) => [...fresh.reverse(), ...cur].slice(0, 300));
      if (b.done) {
        marks.current.push({ time: b.endTime, kind: 'end', text: copy.chart.end });
        paint(true);
        setResult(b.result());
        setRun('done');
        return;
      }
      paint();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run, copy.chart.end]);

  // the report scrolls into view when it appears
  useEffect(() => {
    if (result) reportRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [result]);

  const start = () => {
    const cs = candles.current;
    if (cs.length < 10) return;
    const from = Math.floor((Date.now() - win.ms) / 1000);
    let warm = cs.findIndex((c) => c.time >= from);
    if (warm < 0) warm = 0;
    const b = new Backtest({ strategy, params: params[strategy], balance, feeBps }, cs.slice(), warm);
    bt.current = b;
    marks.current = [{ time: b.startTime, kind: 'start', text: copy.chart.start }];
    setLog([]);
    setResult(null);
    setSnap(b.snapshot());
    chart.current?.setMarks(marks.current);
    chart.current?.setZone(b.startTime, b.startTime);
    chart.current?.focus(cs[Math.max(0, warm - 10)].time, cs[cs.length - 1].time);
    setRun('running');
  };

  const fmtPrice = (v: number | null | undefined) =>
    v === null || v === undefined ? '—' : v.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const fmtMoney = (v: number, sign = false) => `${sign && v > 0 ? '+' : ''}${v.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const fmtCompact = (v: number | null) => (v === null ? '—' : v.toLocaleString(locale, { notation: 'compact', maximumFractionDigits: 2 }));
  const clock = (ms: number) => new Date(ms).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const stamp = (s: number) => new Date(s * 1000).toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  const def = STRATEGIES.find((s) => s.id === strategy) as (typeof STRATEGIES)[number];
  const pStr = params[strategy];

  // the book: asks above, bids below, with a depth bar on the running total
  const depth = useMemo(() => {
    if (!book) return null;
    const asks = book.asks.slice(0, 10);
    const bids = book.bids.slice(0, 10);
    let a = 0;
    let b = 0;
    const askRows = asks.map(([p, q]) => ({ p, q, t: (a += q) }));
    const bidRows = bids.map(([p, q]) => ({ p, q, t: (b += q) }));
    const max = Math.max(a, b) || 1;
    const spread = asks[0] && bids[0] ? asks[0][0] - bids[0][0] : null;
    return { askRows: askRows.reverse(), bidRows, max, spread, mid: asks[0] && bids[0] ? (asks[0][0] + bids[0][0]) / 2 : null };
  }, [book]);

  const changeTone = ticker?.change === null || ticker?.change === undefined ? '' : ticker.change >= 0 ? 'is-up' : 'is-down';
  const pnlTone = snap ? (snap.pnl > 0 ? 'is-up' : snap.pnl < 0 ? 'is-down' : '') : '';

  return (
    <div className="zs pg">
      {/* ---------- page head ---------- */}
      <header className="pg-head zs-wrap">
        <div>
          <span className="zs-k">
            <b>▶</b> {copy.kicker}
          </span>
          <h1>{copy.title}</h1>
        </div>
        <p className="zs-lead">{copy.sub}</p>
      </header>

      {/* ---------- market bar ---------- */}
      <div className="pg-bar">
        <div className="zs-wrap pg-bar-in">
          <div className="pg-pairs" role="tablist" aria-label="Pair">
            {ASSETS.map((a) => (
              <button key={a} role="tab" aria-selected={a === asset} className={a === asset ? 'on' : ''} disabled={locked} onClick={() => setAsset(a)}>
                {a}
                <em>/{quote}</em>
              </button>
            ))}
          </div>
          <div className="pg-venues" role="tablist" aria-label="Exchange">
            {VENUES.map((v) => (
              <button key={v.id} role="tab" aria-selected={v.id === venue} className={v.id === venue ? 'on' : ''} disabled={locked} onClick={() => setVenue(v.id)}>
                {v.name}
              </button>
            ))}
          </div>
          <div className="pg-quote">
            <span className={`pg-price ${changeTone}`}>{ticker?.last == null ? <Skel w="9ch" /> : fmtPrice(ticker.last)}</span>
            <span className={`pg-live ${live ? 'on' : ''}`}>
              <i />
              {live ? copy.market.live : copy.market.connecting}
            </span>
          </div>
          <dl className="pg-stats">
            <div>
              <dt>{copy.market.change}</dt>
              <dd className={changeTone}>{!ticker ? <Skel w="6ch" /> : ticker.change === null ? '—' : `${ticker.change >= 0 ? '+' : ''}${ticker.change.toFixed(2)}%`}</dd>
            </div>
            <div>
              <dt>{copy.market.high}</dt>
              <dd>{!ticker ? <Skel w="9ch" /> : fmtPrice(ticker.high)}</dd>
            </div>
            <div>
              <dt>{copy.market.low}</dt>
              <dd>{!ticker ? <Skel w="9ch" /> : fmtPrice(ticker.low)}</dd>
            </div>
            <div>
              <dt>{copy.market.volume}</dt>
              <dd>
                {!ticker ? <Skel w="8ch" /> : fmtCompact(ticker.volume ?? null)} <em>{quote}</em>
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* ---------- terminal ---------- */}
      <div className="zs-wrap pg-grid">
        <section className="pg-panel pg-chart-panel" aria-label={symbol}>
          <div className="pg-panel-h">
            <span className="pg-mono">
              {symbol} · {venueOf(venue).name} · {win.tf} {copy.chart.candle}
            </span>
            <div className="pg-seg" role="group" aria-label={copy.chart.window}>
              {WINDOWS.map((w) => (
                <button key={w.id} className={w.id === winId ? 'on' : ''} disabled={locked} onClick={() => setWinId(w.id)}>
                  {w.id}
                </button>
              ))}
            </div>
          </div>
          <div className="pg-chart-box">
            <PriceChart ref={chart} className="pg-chart" />
            {loadState !== 'ok' && (
              <div className="pg-chart-cover">
                {loadState === 'loading' ? (
                  <>
                    <span className="zs-sr" role="status">
                      {copy.chart.loading} {venueOf(venue).name}…
                    </span>
                    <div className="pg-chart-skel" aria-hidden="true">
                      {SKEL_CANDLES.map(([top, h], i) => (
                        <i key={i} className="zs-skel" style={{ top: `${top}%`, height: `${h}%`, animationDelay: `${(i % 12) * 0.06}s` }} />
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <span>{copy.chart.failed}</span>
                    <button className="zs-btn ghost sm" onClick={() => setReload((n) => n + 1)}>
                      {copy.chart.retry}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          {snap && (
            <div className="pg-progress" aria-hidden="true">
              <i style={{ width: `${(snap.i / Math.max(1, snap.n)) * 100}%` }} />
            </div>
          )}
        </section>

        {/* ---------- bot ---------- */}
        <aside className="pg-panel pg-bot" aria-label={copy.bot.title}>
          <div className="pg-panel-h">
            <span>{copy.bot.title}</span>
            {run === 'running' && <span className="pg-tag on">{copy.bot.running}</span>}
            {run === 'paused' && <span className="pg-tag">{copy.bot.paused}</span>}
          </div>
          <div className="pg-bot-body">
            <label className="pg-label">{copy.bot.strategy}</label>
            <div className="pg-strats">
              {STRATEGIES.map((s) => (
                <button key={s.id} className={s.id === strategy ? 'on' : ''} disabled={locked} onClick={() => setStrategy(s.id)}>
                  {copy.strategies[s.id].name}
                </button>
              ))}
            </div>
            <p className="pg-desc">{copy.strategies[strategy].desc}</p>

            <label className="pg-label">{copy.bot.params}</label>
            {def.params.map((p) => (
              <div key={p.key} className="pg-param">
                <div className="pg-param-h">
                  <span>{copy.params[p.key] || p.key}</span>
                  <b className="pg-mono">
                    {pStr[p.key]}
                    {p.unit && <em> {p.unit}</em>}
                  </b>
                </div>
                <input
                  type="range"
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  value={pStr[p.key]}
                  disabled={locked}
                  aria-label={copy.params[p.key] || p.key}
                  onChange={(e) => setParams((cur) => ({ ...cur, [strategy]: { ...cur[strategy], [p.key]: Number(e.target.value) } }))}
                />
              </div>
            ))}

            <div className="pg-two">
              <label className="pg-field">
                <span>{copy.bot.balance}</span>
                <span className="pg-input">
                  <input type="number" min={100} step={100} value={balance} disabled={locked} onChange={(e) => setBalance(Math.max(100, Number(e.target.value) || 0))} />
                  <em>{quote}</em>
                </span>
              </label>
              <label className="pg-field">
                <span>{copy.bot.fee}</span>
                <span className="pg-input">
                  <input type="number" min={0} max={100} step={1} value={feeBps} disabled={locked} onChange={(e) => setFeeBps(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} />
                  <em>bps</em>
                </span>
              </label>
            </div>

            <label className="pg-label">{copy.bot.speed}</label>
            <div className="pg-seg pg-speed" role="group" aria-label={copy.bot.speed}>
              {SPEEDS.map((s) => (
                <button key={s} className={s === speed ? 'on' : ''} onClick={() => setSpeed(s)}>
                  {s === 0 ? copy.bot.max : `${s}x`}
                </button>
              ))}
            </div>

            <div className="pg-actions">
              {run === 'idle' || run === 'done' ? (
                <button className="zs-btn primary" disabled={loadState !== 'ok'} onClick={start}>
                  {run === 'done' ? <RotateCcw size={16} /> : <Play size={16} />}
                  {run === 'done' ? copy.bot.again : copy.bot.run}
                </button>
              ) : (
                <>
                  <button className="zs-btn primary" onClick={() => setRun(run === 'running' ? 'paused' : 'running')}>
                    {run === 'running' ? <Pause size={16} /> : <Play size={16} />}
                    {run === 'running' ? copy.bot.pause : copy.bot.resume}
                  </button>
                  <button className="zs-btn ghost" onClick={resetSim} aria-label={copy.bot.stop}>
                    <Square size={14} />
                    {copy.bot.stop}
                  </button>
                </>
              )}
            </div>
            {locked && <p className="pg-note">{copy.bot.locked}</p>}

            <div className="pg-wallet">
              <div className="pg-wallet-h">{copy.wallet.title}</div>
              <dl>
                <div>
                  <dt>{copy.wallet.equity}</dt>
                  <dd>
                    {fmtMoney(snap ? snap.equity : balance)} <em>{quote}</em>
                  </dd>
                </div>
                <div>
                  <dt>{copy.wallet.pnl}</dt>
                  <dd className={pnlTone}>
                    {fmtMoney(snap ? snap.pnl : 0, true)} <em>{quote}</em>
                  </dd>
                </div>
                <div>
                  <dt>{copy.wallet.quote}</dt>
                  <dd>{fmtMoney(snap ? snap.quote : balance)}</dd>
                </div>
                <div>
                  <dt>{copy.wallet.base}</dt>
                  <dd>
                    {(snap ? snap.base : 0).toLocaleString(locale, { maximumFractionDigits: 5 })} <em>{asset}</em>
                  </dd>
                </div>
                <div>
                  <dt>{copy.wallet.fills}</dt>
                  <dd>{snap ? snap.fills : 0}</dd>
                </div>
                <div>
                  <dt>{copy.bot.progress}</dt>
                  <dd>{snap ? `${snap.i} / ${snap.n}` : '—'}</dd>
                </div>
              </dl>
            </div>
          </div>
        </aside>

        {/* ---------- decisions ---------- */}
        <section className="pg-panel pg-log" aria-label={copy.log.title}>
          <div className="pg-panel-h">
            <span>
              {copy.log.title} {log.length > 0 && <em className="pg-dim">({snap?.fills ?? log.length})</em>}
            </span>
          </div>
          {log.length === 0 ? (
            <p className="pg-empty">{copy.log.empty}</p>
          ) : (
            <ol className="pg-log-list">
              {log.map((f, i) => (
                <li key={`${f.time}-${i}-${log.length}`} className={f.side === 'buy' ? 'is-buy' : 'is-sell'}>
                  <span className="pg-dim">{stamp(f.time)}</span>
                  <b>{copy.side[f.side]}</b>
                  <span className="pg-mono">{fmtPrice(f.price)}</span>
                  <span className="pg-dim">{copy.reasons[f.reason]}</span>
                  <span className={`pg-mono ${f.pnl === null ? 'pg-dim' : f.pnl >= 0 ? 'is-up' : 'is-down'}`}>{f.pnl === null ? '' : fmtMoney(f.pnl, true)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* ---------- book and tape ---------- */}
        <section className="pg-panel pg-book" aria-label={copy.book.title}>
          <div className="pg-panel-h">
            <div className="pg-seg">
              <button className={side === 'book' ? 'on' : ''} onClick={() => setSide('book')}>
                {copy.book.title}
              </button>
              <button className={side === 'trades' ? 'on' : ''} onClick={() => setSide('trades')}>
                {copy.book.trades}
              </button>
            </div>
          </div>
          <div className="pg-cols pg-dim">
            <span>
              {copy.book.price} ({quote})
            </span>
            <span>
              {copy.book.amount} ({asset})
            </span>
            <span>{side === 'book' ? 'Σ' : copy.book.time}</span>
          </div>
          {side === 'book' ? (
            bookState === 'off' ? (
              <p className="pg-empty">{copy.book.off}</p>
            ) : !depth ? (
              <div className="pg-depth" aria-busy="true">
                <span className="zs-sr" role="status">
                  {copy.book.wait}
                </span>
                {[0, 1].map((half) => (
                  <React.Fragment key={half}>
                    {half === 1 && (
                      <div className="pg-mid">
                        <Skel w="10ch" />
                        <Skel w="8ch" />
                      </div>
                    )}
                    <div className={`pg-side ${half ? 'is-bids' : 'is-asks'}`}>
                      {SKEL_ROWS.map((w, i) => (
                        <div key={i} className="pg-row">
                          <span>
                            <Skel w="9ch" />
                          </span>
                          <span>
                            <Skel w={w} />
                          </span>
                          <span>
                            <Skel w="5ch" />
                          </span>
                        </div>
                      ))}
                    </div>
                  </React.Fragment>
                ))}
              </div>
            ) : (
              <div className="pg-depth">
                <div className="pg-side is-asks">
                  {depth.askRows.map((r) => (
                  <div key={`a${r.p}`} className="pg-row is-ask">
                    <i style={{ width: `${(r.t / depth.max) * 100}%` }} />
                    <span>{fmtPrice(r.p)}</span>
                    <span>{r.q.toLocaleString(locale, { maximumFractionDigits: 4 })}</span>
                    <span>{r.t.toLocaleString(locale, { maximumFractionDigits: 3 })}</span>
                  </div>
                  ))}
                </div>
                <div className="pg-mid">
                  <b className={changeTone}>{fmtPrice(depth.mid)}</b>
                  <span className="pg-dim">spread {fmtPrice(depth.spread)}</span>
                </div>
                <div className="pg-side is-bids">
                  {depth.bidRows.map((r) => (
                  <div key={`b${r.p}`} className="pg-row is-bid">
                    <i style={{ width: `${(r.t / depth.max) * 100}%` }} />
                    <span>{fmtPrice(r.p)}</span>
                    <span>{r.q.toLocaleString(locale, { maximumFractionDigits: 4 })}</span>
                    <span>{r.t.toLocaleString(locale, { maximumFractionDigits: 3 })}</span>
                  </div>
                  ))}
                </div>
              </div>
            )
          ) : (
            <div className="pg-tape">
              {!tape.length &&
                [...SKEL_ROWS, ...SKEL_ROWS].map((w, i) => (
                  <div key={`s${i}`} className="pg-row">
                    <span>
                      <Skel w="9ch" />
                    </span>
                    <span>
                      <Skel w={w} />
                    </span>
                    <span>
                      <Skel w="7ch" />
                    </span>
                  </div>
                ))}
              {tape.map((t) => (
                <div key={t.id} className={`pg-row ${t.side === 'buy' ? 'is-bid' : 'is-ask'}`}>
                  <span>{fmtPrice(t.price)}</span>
                  <span>{t.amount.toLocaleString(locale, { maximumFractionDigits: 5 })}</span>
                  <span className="pg-dim">{clock(t.ts)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div ref={reportRef} className="zs-wrap">
        {result && <Report r={result} copy={copy} locale={locale} quote={quote} asset={asset} digits={digits} />}
        <p className="zs-fine pg-disclaimer">{copy.disclaimer}</p>
      </div>
    </div>
  );
};

export default Playground;
