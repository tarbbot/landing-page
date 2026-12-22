// Backtest engine for the playground. Runs in the browser over real candles, one candle per step, so
// the page can replay it at any speed. Long-only, spot, one pair; fills happen at the price the
// strategy names when the candle's range reaches it, and every fill pays the fee.
import type { Candle } from './market';

export type StrategyId = 'mm' | 'grid' | 'meanrev' | 'trend';

export interface ParamDef {
  key: string;
  min: number;
  max: number;
  step: number;
  def: number;
  unit: '%' | 'bps' | '' ;
}

export const STRATEGIES: { id: StrategyId; params: ParamDef[] }[] = [
  {
    // quotes both sides around the last price and earns the spread, inside an inventory limit
    id: 'mm',
    params: [
      { key: 'spread', min: 4, max: 200, step: 2, def: 30, unit: 'bps' },
      { key: 'size', min: 2, max: 50, step: 1, def: 10, unit: '%' },
      { key: 'maxInv', min: 10, max: 100, step: 5, def: 60, unit: '%' },
    ],
  },
  {
    // a ladder of levels around the start price: buys a level on the way down, sells it one level up
    id: 'grid',
    params: [
      { key: 'range', min: 1, max: 30, step: 0.5, def: 4, unit: '%' },
      { key: 'levels', min: 4, max: 40, step: 1, def: 12, unit: '' },
    ],
  },
  {
    // Bollinger bands: buys a close under the lower band, exits at the mean or at the stop
    id: 'meanrev',
    params: [
      { key: 'period', min: 10, max: 100, step: 1, def: 20, unit: '' },
      { key: 'dev', min: 1, max: 4, step: 0.1, def: 2, unit: '' },
      { key: 'size', min: 10, max: 100, step: 5, def: 50, unit: '%' },
      { key: 'stop', min: 0.5, max: 15, step: 0.5, def: 3, unit: '%' },
    ],
  },
  {
    // two exponential averages: long while the fast one is above the slow one
    id: 'trend',
    params: [
      { key: 'fast', min: 3, max: 50, step: 1, def: 9, unit: '' },
      { key: 'slow', min: 10, max: 200, step: 1, def: 26, unit: '' },
      { key: 'size', min: 10, max: 100, step: 5, def: 90, unit: '%' },
    ],
  },
];

export const defaults = (id: StrategyId): Record<string, number> =>
  Object.fromEntries((STRATEGIES.find((s) => s.id === id) as { params: ParamDef[] }).params.map((p) => [p.key, p.def]));

export type Reason = 'quote' | 'grid' | 'band' | 'mean' | 'stop' | 'cross' | 'exit';

export interface Fill {
  time: number;
  side: 'buy' | 'sell';
  price: number;
  qty: number;
  fee: number;
  pnl: number | null; // realized on a sell, against the average cost
  reason: Reason;
}

export interface Point {
  time: number;
  value: number;
}

export interface Config {
  strategy: StrategyId;
  params: Record<string, number>;
  balance: number; // starting quote balance
  feeBps: number;
}

export interface Snapshot {
  i: number; // candles processed
  n: number; // candles in the window
  quote: number;
  base: number;
  equity: number;
  pnl: number;
  fills: number;
}

export interface Result {
  start: number;
  end: number;
  balance: number;
  equity: number;
  pnl: number;
  ret: number; // %
  hold: number; // % buy-and-hold over the same window
  maxDd: number; // % (positive number)
  fills: number;
  rounds: number;
  winRate: number | null; // %
  fees: number;
  exposure: number; // % of candles holding the asset
  profitFactor: number | null; // gross gains over gross losses, on exits
  best: number | null;
  worst: number | null;
  curve: Point[];
  holdCurve: Point[];
  drawdown: Point[];
  trades: Fill[];
}

const ema = (xs: number[], n: number) => {
  const k = 2 / (n + 1);
  const out: number[] = [];
  xs.forEach((x, i) => out.push(i === 0 ? x : x * k + out[i - 1] * (1 - k)));
  return out;
};

const sma = (xs: number[], n: number, i: number) => {
  if (i + 1 < n) return null;
  let s = 0;
  for (let j = i - n + 1; j <= i; j++) s += xs[j];
  return s / n;
};

const stdev = (xs: number[], n: number, i: number, mean: number) => {
  let s = 0;
  for (let j = i - n + 1; j <= i; j++) s += (xs[j] - mean) ** 2;
  return Math.sqrt(s / n);
};

/**
 * One backtest over `candles`, of which the first `warm` only warm the indicators. Call step() until
 * done; each call processes one candle and returns the fills it produced.
 */
export class Backtest {
  readonly cfg: Config;
  readonly candles: Candle[];
  readonly warm: number;
  private i: number;
  private quote: number;
  private base = 0;
  private cost = 0; // average cost of the base held
  private fees = 0;
  private fills: Fill[] = [];
  private curve: Point[] = [];
  private held = 0;
  private closes: number[];
  private emaF: number[] = [];
  private emaS: number[] = [];
  private grid: number[] = [];
  private gridHold: boolean[] = [];
  private gridLot: { qty: number; unit: number }[] = []; // what each held level bought, and its unit cost with the fee
  private gridQty = 0;
  private entry = 0;

  constructor(cfg: Config, candles: Candle[], warm: number) {
    this.cfg = cfg;
    this.candles = candles;
    this.warm = Math.min(warm, Math.max(0, candles.length - 2));
    this.i = this.warm;
    this.quote = cfg.balance;
    this.closes = candles.map((c) => c.close);
    const p = cfg.params;
    if (cfg.strategy === 'trend') {
      this.emaF = ema(this.closes, p.fast);
      this.emaS = ema(this.closes, Math.max(p.slow, p.fast + 1));
    }
    if (cfg.strategy === 'grid') {
      const p0 = candles[this.warm].open;
      const lo = p0 * (1 - p.range / 100);
      const hi = p0 * (1 + p.range / 100);
      const n = Math.round(p.levels);
      this.grid = Array.from({ length: n + 1 }, (_, j) => lo + ((hi - lo) * j) / n);
      this.gridHold = new Array(n).fill(false);
      // each level gets the same slice of the balance
      this.gridQty = cfg.balance / n / p0;
    }
  }

  get done() {
    return this.i >= this.candles.length;
  }
  get startTime() {
    return this.candles[this.warm].time;
  }
  get endTime() {
    return this.candles[this.candles.length - 1].time;
  }
  get cursor() {
    return this.i;
  }

  private equityAt(price: number) {
    return this.quote + this.base * price;
  }

  snapshot(): Snapshot {
    const last = this.candles[Math.min(this.i, this.candles.length) - 1] || this.candles[this.warm];
    const equity = this.equityAt(last.close);
    return {
      i: this.i - this.warm,
      n: this.candles.length - this.warm,
      quote: this.quote,
      base: this.base,
      equity,
      pnl: equity - this.cfg.balance,
      fills: this.fills.length,
    };
  }

  /** Spends up to `quoteAmt`; returns the units bought and their unit cost with the fee. */
  private buy(time: number, price: number, quoteAmt: number, reason: Reason, out: Fill[]): { qty: number; unit: number } | null {
    const fr = this.cfg.feeBps / 1e4;
    const spend = Math.min(quoteAmt, this.quote);
    if (spend < 1e-9 || price <= 0) return null;
    const fee = spend * fr;
    const qty = (spend - fee) / price;
    this.cost = (this.cost * this.base + spend) / (this.base + qty);
    this.base += qty;
    this.quote -= spend;
    this.fees += fee;
    const f: Fill = { time, side: 'buy', price, qty, fee, pnl: null, reason };
    this.fills.push(f);
    out.push(f);
    return { qty, unit: spend / qty };
  }

  /** Sells `qty`; `unit` names the cost of exactly these units (a grid level), else the average cost. */
  private sell(time: number, price: number, qty: number, reason: Reason, out: Fill[], unit?: number) {
    const fr = this.cfg.feeBps / 1e4;
    const q = Math.min(qty, this.base);
    if (q < 1e-12 || price <= 0) return;
    const gross = q * price;
    const fee = gross * fr;
    const basis = unit ?? this.cost;
    const pnl = gross - fee - q * basis;
    const left = this.base - q;
    this.cost = left > 1e-12 ? (this.cost * this.base - q * basis) / left : 0;
    this.base = left;
    if (this.base < 1e-12) {
      this.base = 0;
      this.cost = 0;
    }
    this.quote += gross - fee;
    this.fees += fee;
    const f: Fill = { time, side: 'sell', price, qty: q, fee, pnl, reason };
    this.fills.push(f);
    out.push(f);
  }

  /** Processes the next candle; returns its fills. */
  step(): Fill[] {
    if (this.done) return [];
    const i = this.i;
    const c = this.candles[i];
    const prev = this.candles[i - 1] || c;
    const p = this.cfg.params;
    const out: Fill[] = [];
    const eq = this.equityAt(prev.close);

    switch (this.cfg.strategy) {
      case 'mm': {
        const half = p.spread / 2 / 1e4;
        const bid = prev.close * (1 - half);
        const ask = prev.close * (1 + half);
        const size = (eq * p.size) / 100;
        const invOk = this.base * prev.close + size <= (eq * p.maxInv) / 100;
        if (c.low <= bid && invOk) this.buy(c.time, bid, size, 'quote', out);
        if (c.high >= ask && this.base > 0) this.sell(c.time, ask, size / ask, 'quote', out);
        break;
      }
      case 'grid': {
        const g = this.grid;
        // sells first: a level bought on an earlier candle is sold when the price reaches the next one up
        for (let j = 0; j < this.gridHold.length; j++) {
          if (this.gridHold[j] && c.high >= g[j + 1]) {
            const lot = this.gridLot[j];
            this.sell(c.time, g[j + 1], lot.qty, 'grid', out, lot.unit);
            this.gridHold[j] = false;
          }
        }
        for (let j = this.gridHold.length - 1; j >= 0; j--) {
          if (!this.gridHold[j] && out.length === 0 && c.low <= g[j] && g[j] < c.open) {
            const lot = this.buy(c.time, g[j], this.gridQty * g[j], 'grid', out);
            if (lot) {
              this.gridLot[j] = lot;
              this.gridHold[j] = true;
            }
          }
        }
        break;
      }
      case 'meanrev': {
        const n = Math.round(p.period);
        const mid = sma(this.closes, n, i);
        if (mid === null) break;
        const sd = stdev(this.closes, n, i, mid);
        const lower = mid - p.dev * sd;
        if (this.base === 0 && c.close < lower) {
          this.buy(c.time, c.close, (eq * p.size) / 100, 'band', out);
          this.entry = c.close;
        } else if (this.base > 0) {
          const stop = this.entry * (1 - p.stop / 100);
          if (c.low <= stop) this.sell(c.time, stop, this.base, 'stop', out);
          else if (c.close >= mid) this.sell(c.time, c.close, this.base, 'mean', out);
        }
        break;
      }
      case 'trend': {
        const up = this.emaF[i] > this.emaS[i];
        const was = this.emaF[i - 1] > this.emaS[i - 1];
        if (up && !was && this.base === 0) this.buy(c.time, c.close, (eq * p.size) / 100, 'cross', out);
        else if (!up && was && this.base > 0) this.sell(c.time, c.close, this.base, 'cross', out);
        break;
      }
    }

    if (this.base > 0) this.held++;
    this.curve.push({ time: c.time, value: this.equityAt(c.close) });
    this.i++;
    return out;
  }

  /** The report; valid once done (the open position is valued at the last close). */
  result(): Result {
    const first = this.candles[this.warm];
    const last = this.candles[this.candles.length - 1];
    const equity = this.equityAt(last.close);
    const b = this.cfg.balance;
    let peak = b;
    let maxDd = 0;
    const drawdown: Point[] = this.curve.map((pt) => {
      peak = Math.max(peak, pt.value);
      const dd = peak > 0 ? ((pt.value - peak) / peak) * 100 : 0;
      maxDd = Math.min(maxDd, dd);
      return { time: pt.time, value: dd };
    });
    const holdQty = (b * (1 - this.cfg.feeBps / 1e4)) / first.open;
    const holdCurve = this.curve.map((pt, k) => ({ time: pt.time, value: holdQty * this.candles[this.warm + k].close }));
    const sells = this.fills.filter((f) => f.side === 'sell' && f.pnl !== null);
    const wins = sells.filter((f) => (f.pnl as number) > 0).length;
    const pnls = sells.map((f) => f.pnl as number);
    const gains = pnls.filter((v) => v > 0).reduce((s, v) => s + v, 0);
    const losses = -pnls.filter((v) => v < 0).reduce((s, v) => s + v, 0);
    return {
      start: first.time,
      end: last.time,
      balance: b,
      equity,
      pnl: equity - b,
      ret: (equity / b - 1) * 100,
      hold: (last.close / first.open - 1) * 100,
      maxDd: -maxDd,
      fills: this.fills.length,
      rounds: sells.length,
      winRate: sells.length ? (wins / sells.length) * 100 : null,
      fees: this.fees,
      exposure: this.curve.length ? (this.held / this.curve.length) * 100 : 0,
      profitFactor: losses > 0 ? gains / losses : gains > 0 ? Infinity : null,
      best: pnls.length ? Math.max(...pnls) : null,
      worst: pnls.length ? Math.min(...pnls) : null,
      curve: this.curve,
      holdCurve,
      drawdown,
      trades: this.fills,
    };
  }
}
