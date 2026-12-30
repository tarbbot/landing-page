// Binance's public BTC/USDT order book, top 20 levels a side, once a second over its websocket. It gives the hero's
// relief its shape. No keys, no account; the same public market data host the market strip reads.

export const LEVELS = 20;
const URL = 'wss://data-stream.binance.vision/ws/btcusdt@depth20@1000ms';

/** One slice of the relief: the running depth of each side, 0 to 1 of the deeper one, from the spread outwards,
 *  averaged with the slices before it so the ground rolls instead of jumping. */
export interface Slice {
  bids: number[];
  asks: number[];
}

const running = (side: [string, string][]) => {
  let sum = 0;
  return side.slice(0, LEVELS).map(([, size]) => (sum += +size));
};

/** Calls back with every slice until stopped. Retries, slower each time; stays quiet when the host is unreachable. */
export const watchBook = (onSlice: (s: Slice) => void, onLive: (live: boolean) => void): (() => void) => {
  let ws: WebSocket | null = null;
  let timer = 0;
  let tries = 0;
  let stopped = false;
  let avg: Slice | null = null;
  const blend = (now: number[], old?: number[]) => (old ? now.map((v, i) => old[i] + (v - old[i]) * 0.35) : now);
  const open = () => {
    try {
      ws = new WebSocket(URL);
    } catch {
      return;
    }
    ws.onmessage = (e) => {
      const { bids: b, asks: a } = JSON.parse(e.data) as { bids?: [string, string][]; asks?: [string, string][] };
      if (stopped || !b || !a || b.length < LEVELS || a.length < LEVELS) return;
      tries = 0;
      const bids = running(b);
      const asks = running(a);
      const top = Math.max(bids[LEVELS - 1], asks[LEVELS - 1]) || 1;
      avg = { bids: blend(bids.map((v) => v / top), avg?.bids), asks: blend(asks.map((v) => v / top), avg?.asks) };
      onSlice(avg);
      onLive(true);
    };
    ws.onclose = () => {
      if (stopped) return;
      onLive(false);
      if (tries < 6) timer = window.setTimeout(open, 2000 * 2 ** tries++);
    };
  };
  open();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    ws?.close();
  };
};
