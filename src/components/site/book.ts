// Binance's public BTC/USDT order book: one snapshot, then only its changes over the websocket, the way Binance asks
// for it. Never poll the snapshot: Binance answers repeated reads by blocking the visitor's address (HTTP 418).
// It gives the hero its chart. No keys, no account.

export const LEVELS = 20; // bars a side
const SNAPSHOT = 'https://data-api.binance.vision/api/v3/depth?symbol=BTCUSDT&limit=500';
const STREAM = 'wss://data-stream.binance.vision/ws/btcusdt@depth@1000ms';

/** One reading: for each side, the orders waiting up to each distance from the price, nearest first, 0 to 1 of the
 *  deeper side. Averaged a little with the readings before it, so the bars glide instead of jumping. */
export interface Slice {
  bids: number[];
  asks: number[];
}

/** Best prices of each side, announced on window with every reading for the hero's labels (HeroBook.tsx). */
export interface Quote {
  bid: number;
  ask: number;
}
export const BOOK_EVENT = 'znit:book';

type Raw = [price: string, size: string][];
interface Change {
  U: number; // first and last update this change covers
  u: number;
  b: Raw;
  a: Raw;
}

/** Calls back once a second until stopped. After a failure it waits longer each time, from 5 s to 5 min. */
export const watchBook = (onSlice: (s: Slice) => void, onLive: (live: boolean) => void): (() => void) => {
  let ws: WebSocket | null = null;
  let ctl = new AbortController();
  let timer = 0;
  let fails = 0;
  let stopped = false;
  let avg: Slice | null = null;
  const blend = (now: number[], old?: number[]) => (old ? now.map((v, i) => old[i] + (v - old[i]) * 0.35) : now);

  const start = () => {
    const bids = new Map<number, number>();
    const asks = new Map<number, number>();
    let last = 0; // the update the book is at; 0 until the snapshot is in
    let reach = 0; // how far from the price the snapshot saw: beyond it the book is not known
    let queue: Change[] = [];
    let over = false;
    ctl = new AbortController();
    const sock = new WebSocket(STREAM);
    ws = sock;

    const fail = () => {
      if (over || stopped) return;
      over = true;
      ctl.abort();
      sock.close();
      onLive(false);
      timer = window.setTimeout(start, Math.min(300000, 5000 * 2 ** fails++));
    };
    const put = (side: Map<number, number>, rows: Raw) => rows.forEach(([p, size]) => (+size ? side.set(+p, +size) : side.delete(+p)));
    const apply = (c: Change) => {
      if (c.u <= last) return true;
      if (c.U > last + 1) return false; // a change went missing: the book can no longer be trusted
      put(bids, c.b);
      put(asks, c.a);
      last = c.u;
      return true;
    };
    const show = () => {
      const bid = Math.max(...bids.keys());
      const ask = Math.min(...asks.keys());
      const mid = (bid + ask) / 2;
      // the same price distance on both sides, cut into equal steps, adding up outwards
      const depth = (side: Map<number, number>) => {
        const steps = new Array<number>(LEVELS).fill(0);
        side.forEach((size, p) => {
          const i = Math.floor((Math.abs(p - mid) / reach) * LEVELS);
          if (i < LEVELS) steps[i] += size;
        });
        let sum = 0;
        return steps.map((v) => (sum += v));
      };
      const b = depth(bids);
      const a = depth(asks);
      const top = Math.max(b[LEVELS - 1], a[LEVELS - 1]) || 1;
      avg = { bids: blend(b.map((v) => v / top), avg?.bids), asks: blend(a.map((v) => v / top), avg?.asks) };
      onSlice(avg);
      window.dispatchEvent(new CustomEvent<Quote>(BOOK_EVENT, { detail: { bid, ask } }));
      onLive(true);
      fails = 0;
    };

    sock.onopen = async () => {
      try {
        const res = await fetch(SNAPSHOT, { signal: ctl.signal, credentials: 'omit' });
        if (!res.ok) throw new Error(String(res.status));
        const d = (await res.json()) as { lastUpdateId: number; bids: Raw; asks: Raw };
        if (over || stopped) return;
        put(bids, d.bids);
        put(asks, d.asks);
        last = d.lastUpdateId;
        const mid = (+d.bids[0][0] + +d.asks[0][0]) / 2;
        // a margin inside what the snapshot covers, so the price can drift without running off the known book
        reach = 0.7 * Math.min(mid - +d.bids[d.bids.length - 1][0], +d.asks[d.asks.length - 1][0] - mid);
        const ok = queue.every(apply);
        queue = [];
        if (ok) show();
        else fail();
      } catch {
        fail();
      }
    };
    sock.onmessage = (e) => {
      if (over || stopped) return;
      const c = JSON.parse(e.data) as Change;
      if (!last) queue.push(c);
      else if (apply(c)) show();
      else fail();
    };
    sock.onclose = fail;
  };
  timer = window.setTimeout(start, 400); // scrolling past the hero and back does not cost a snapshot each time
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    ctl.abort();
    ws?.close();
  };
};
