import React, { useEffect, useState } from 'react';

// Live market strip: last price, 24h change and top-of-book spread from Binance's public market data.
// Real data or nothing: if both hosts fail the strip hides itself instead of showing made-up numbers.

const SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'ETHBTC', 'LINKUSDT', 'ARBUSDT'];
const HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com'];
const QUERY = `/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(SYMBOLS))}`;

interface Row {
  symbol: string;
  last: number;
  change: number;
  bps: number;
}

const pair = (s: string) => (s.endsWith('USDT') ? `${s.slice(0, -4)}/USDT` : `${s.slice(0, -3)}/${s.slice(-3)}`);

const load = async (): Promise<Row[]> => {
  for (const h of HOSTS) {
    try {
      const ctl = new AbortController();
      const timer = window.setTimeout(() => ctl.abort(), 6000);
      const res = await fetch(h + QUERY, { signal: ctl.signal, credentials: 'omit' });
      window.clearTimeout(timer);
      if (!res.ok) continue;
      const data = (await res.json()) as { symbol: string; lastPrice: string; priceChangePercent: string; bidPrice: string; askPrice: string }[];
      const by = new Map(data.map((d) => [d.symbol, d]));
      return SYMBOLS.filter((s) => by.has(s)).map((s) => {
        const d = by.get(s)!;
        const bid = +d.bidPrice;
        const ask = +d.askPrice;
        const mid = (bid + ask) / 2;
        return { symbol: s, last: +d.lastPrice, change: +d.priceChangePercent, bps: mid > 0 ? ((ask - bid) / mid) * 1e4 : 0 };
      });
    } catch {
      // try the next host
    }
  }
  throw new Error('market data unavailable');
};

const Spreads: React.FC<{ label: string; source: string; spread: string; locale: string }> = ({ label, source, spread, locale }) => {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let timer = 0;
    let fails = 0;
    const tick = async () => {
      if (document.hidden) {
        timer = window.setTimeout(tick, 5000);
        return;
      }
      try {
        const r = await load();
        if (!alive) return;
        fails = 0;
        setRows(r);
        setFailed(false);
      } catch {
        fails++;
        if (alive) setFailed(true);
      }
      // insisting after a refusal makes Binance block the address for longer: wait more each time, up to 5 min
      if (alive) timer = window.setTimeout(tick, Math.min(300000, 5000 * 2 ** fails));
    };
    tick();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, []);

  if (failed && !rows) return null;

  const price = (v: number) => {
    const d = v >= 100 ? 2 : v >= 1 ? 3 : 5;
    return v.toLocaleString(locale, { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  const bps = (v: number) => (v < 0.01 ? '<0.01' : v.toLocaleString(locale, { maximumFractionDigits: 2, minimumFractionDigits: 2 }));

  return (
    <section className="zs-mkt" aria-label={label}>
      <div className="zs-wrap zs-mkt-in">
        <div className="zs-mkt-tag">
          <i className={rows ? 'live' : ''} aria-hidden="true" />
          <span>{label}</span>
          <em>{source}</em>
        </div>
        {/* the row runs right to left without end: two copies side by side, the track moves by one copy */}
        <div className="zs-mkt-view">
          <div className="zs-mkt-track">
            {[0, 1].map((copy) => (
              <ul key={copy} className="zs-mkt-list" aria-hidden={copy === 1 ? true : undefined}>
                {(rows || SYMBOLS.map((s) => ({ symbol: s, last: NaN, change: NaN, bps: NaN }))).map((r) => (
                  <li key={r.symbol}>
                    <b>{pair(r.symbol)}</b>
                    <span className="p">{Number.isFinite(r.last) ? price(r.last) : <i className="zs-skel" style={{ width: '9ch' }} />}</span>
                    <span className={`c ${r.change > 0 ? 'up' : r.change < 0 ? 'down' : ''}`}>
                      {Number.isFinite(r.change) ? `${r.change > 0 ? '+' : ''}${r.change.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : <i className="zs-skel" style={{ width: '6ch' }} />}
                    </span>
                    <span className="s" title={spread}>
                      {Number.isFinite(r.bps) ? `${bps(r.bps)} bps` : <i className="zs-skel" style={{ width: '7ch' }} />}
                    </span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default Spreads;
