// Market data for the playground, from real exchanges through ccxt, with no credentials:
// candle history over REST, and trades, ticker and order book over the exchange's websocket.
// Bitfinex's REST API sends no CORS headers, so its calls go through /xapi/bitfinex on our own
// domain (netlify.toml in production, src/setupProxy.js in development).

export type ExchangeId = 'binance' | 'bitfinex' | 'coinbase';
export type Asset = 'BTC' | 'ETH' | 'SOL';

export interface Venue {
  id: ExchangeId;
  name: string;
  quote: 'USDT' | 'USD';
}

export const VENUES: Venue[] = [
  { id: 'binance', name: 'Binance', quote: 'USDT' },
  { id: 'bitfinex', name: 'Bitfinex', quote: 'USD' },
  { id: 'coinbase', name: 'Coinbase', quote: 'USD' },
];
export const ASSETS: Asset[] = ['BTC', 'ETH', 'SOL'];
export const venueOf = (id: ExchangeId) => VENUES.find((v) => v.id === id) as Venue;
export const symbolOf = (id: ExchangeId, a: Asset) => `${a}/${venueOf(id).quote}`;

/** A candle; time in seconds (the chart's unit). */
export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}
export interface Tape {
  id: string;
  ts: number;
  side: 'buy' | 'sell';
  price: number;
  amount: number;
}
export interface Ticker {
  last: number;
  change: number | null; // % over 24h
  high: number | null;
  low: number | null;
  volume: number | null; // in the quote currency
}
export interface Book {
  bids: [number, number][];
  asks: [number, number][];
}

/** The simulation windows: how far back, and the candle that keeps the chart readable over that span. */
export interface Window {
  id: string;
  ms: number;
  tf: '1m' | '5m' | '15m' | '1h' | '6h';
}
const H = 3600e3;
export const WINDOWS: Window[] = [
  { id: '6h', ms: 6 * H, tf: '1m' },
  { id: '24h', ms: 24 * H, tf: '5m' },
  { id: '3d', ms: 72 * H, tf: '15m' },
  { id: '7d', ms: 168 * H, tf: '1h' },
  { id: '30d', ms: 720 * H, tf: '6h' },
];
export const TF_SEC: Record<Window['tf'], number> = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '6h': 21600 };
/** Candles fetched before the window so indicators are warm when the bot starts. */
export const WARMUP = 120;

const PAGE: Record<ExchangeId, number> = { binance: 1000, bitfinex: 1000, coinbase: 300 };

type Ex = any; // a ccxt exchange instance; the classes come untyped through the alias

const instances = new Map<ExchangeId, Promise<Ex>>();

const create = async (id: ExchangeId): Promise<Ex> => {
  const { CLASSES } = await import(/* webpackChunkName: "ccxt" */ './ccxt');
  const Cls = CLASSES[id];
  const opts: Record<string, unknown> = { enableRateLimit: true };
  if (id === 'binance') opts.options = { defaultType: 'spot', fetchMarkets: { types: ['spot'] } };
  if (id === 'bitfinex') opts.urls = { api: { public: `${window.location.origin}/xapi/bitfinex` } };
  return new Cls(opts);
};

export const exchange = (id: ExchangeId): Promise<Ex> => {
  let p = instances.get(id);
  if (!p) {
    p = create(id);
    instances.set(id, p);
    // a failed load (offline, blocked) must not stay cached
    p.catch(() => instances.delete(id));
  }
  return p;
};

const toCandle = (r: number[]): Candle => ({
  time: Math.floor(r[0] / 1000),
  open: r[1],
  high: r[2],
  low: r[3],
  close: r[4],
  volume: r[5] || 0,
});

/** Candles from `since` (ms) to now, paged, in order, without duplicates. */
export const fetchCandles = async (id: ExchangeId, symbol: string, tf: Window['tf'], since: number, signal?: AbortSignal): Promise<Candle[]> => {
  const ex = await exchange(id);
  const step = TF_SEC[tf] * 1000;
  const out = new Map<number, Candle>();
  let from = since;
  for (let page = 0; page < 20; page++) {
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const rows: number[][] = await ex.fetchOHLCV(symbol, tf, from, PAGE[id]);
    if (!rows || rows.length === 0) break;
    rows.forEach((r) => out.set(r[0], toCandle(r)));
    const last = rows[rows.length - 1][0];
    if (last + step > Date.now() || last < from) break;
    from = last + step;
  }
  return Array.from(out.values()).sort((a, b) => a.time - b.time);
};

export const fetchTicker = async (id: ExchangeId, symbol: string): Promise<Ticker> => {
  const ex = await exchange(id);
  return toTicker(await ex.fetchTicker(symbol));
};

const toTicker = (t: any): Ticker => ({
  last: t.last ?? t.close,
  change: t.percentage ?? null,
  high: t.high ?? null,
  low: t.low ?? null,
  volume: t.quoteVolume ?? (t.baseVolume && t.last ? t.baseVolume * t.last : null),
});

export interface LiveHandlers {
  trades: (t: Tape[]) => void;
  ticker: (t: Ticker) => void;
  book: (b: Book) => void;
  status: (s: { trades: boolean; book: 'ok' | 'off' | 'wait' }) => void;
}

/**
 * Opens the exchange's websocket streams for one symbol and keeps them running until the returned
 * stop() is called. Each stream retries on its own; an order book the exchange keeps behind
 * authentication (Coinbase) is reported as 'off' after a few failures.
 */
export const watchLive = (id: ExchangeId, symbol: string, h: LiveHandlers): (() => Promise<void>) => {
  let stopped = false;
  let tradesOk = false;
  let book: 'ok' | 'off' | 'wait' = 'wait';
  const report = () => !stopped && h.status({ trades: tradesOk, book });
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const loop = async (fn: (ex: Ex) => Promise<void>, onFail?: (n: number) => boolean) => {
    let fails = 0;
    while (!stopped) {
      try {
        const ex = await exchange(id);
        await fn(ex);
        fails = 0;
      } catch (e) {
        if (stopped) return;
        fails++;
        if (onFail && !onFail(fails)) return;
        await pause(Math.min(8000, 500 * 2 ** fails));
      }
    }
  };

  loop(async (ex) => {
    const rows = await ex.watchTrades(symbol);
    if (stopped) return;
    if (!tradesOk) {
      tradesOk = true;
      report();
    }
    h.trades(
      rows.map((t: any) => ({
        id: String(t.id ?? `${t.timestamp}-${t.price}-${t.amount}`),
        ts: t.timestamp,
        side: t.side === 'sell' ? 'sell' : 'buy',
        price: t.price,
        amount: t.amount,
      }))
    );
  });

  loop(async (ex) => {
    const t = await ex.watchTicker(symbol);
    if (!stopped) h.ticker(toTicker(t));
  });

  loop(
    async (ex) => {
      const b = await ex.watchOrderBook(symbol);
      if (stopped) return;
      if (book !== 'ok') {
        book = 'ok';
        report();
      }
      h.book({ bids: b.bids.slice(0, 14).map((r: number[]) => [r[0], r[1]]), asks: b.asks.slice(0, 14).map((r: number[]) => [r[0], r[1]]) });
    },
    (n) => {
      if (n < 3) return true;
      book = 'off';
      report();
      return false;
    }
  );

  report();
  return async () => {
    stopped = true;
    try {
      const ex = await exchange(id);
      await ex.close();
    } catch {
      /* already closed */
    }
  };
};

/** Folds live trades into the last candle, opening a new one when a trade lands in the next period. */
export const foldTrades = (last: Candle | null, trades: Tape[], tfSec: number): Candle[] => {
  const changed: Candle[] = [];
  let cur = last ? { ...last } : null;
  for (const t of trades) {
    const bucket = Math.floor(t.ts / 1000 / tfSec) * tfSec;
    if (cur && bucket < cur.time) continue; // late trade for a closed candle
    if (!cur || bucket > cur.time) {
      if (cur) changed.push(cur);
      cur = { time: bucket, open: t.price, high: t.price, low: t.price, close: t.price, volume: 0 };
    }
    cur.high = Math.max(cur.high, t.price);
    cur.low = Math.min(cur.low, t.price);
    cur.close = t.price;
    cur.volume += t.amount;
  }
  if (cur) changed.push(cur);
  return changed;
};
