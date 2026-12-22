// The playground's price chart (TradingView lightweight-charts): candles, volume, the simulated span
// shaded as the bot moves through it, and the bot's decisions as markers. Driven imperatively, so the
// live trades and the replay can update it many times a second without re-rendering React.
import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { Candle } from './market';

export const C = {
  bg: '#08090b',
  line: '#1d2227',
  grid: '#111418',
  mute: '#7c858d',
  ink: '#f2f4f5',
  acc: '#36e0ee',
  up: '#3ddc97',
  down: '#f0616d',
};

/** The chart draws in UTC; shift by the visitor's offset so the axis reads local time. */
export const local = (t: number) => (t - new Date(t * 1000).getTimezoneOffset() * 60) as UTCTimestamp;

export interface Mark {
  time: number;
  kind: 'buy' | 'sell' | 'start' | 'end';
  text?: string;
}

export interface ChartHandle {
  setCandles: (c: Candle[], digits: number) => void;
  update: (c: Candle) => void;
  setMarks: (m: Mark[]) => void;
  setZone: (from: number | null, to: number | null) => void;
  focus: (from: number, to: number) => void;
}

const volColor = (c: Candle) => (c.close >= c.open ? 'rgba(61,220,151,0.28)' : 'rgba(240,97,109,0.28)');

const PriceChart = forwardRef<ChartHandle, { className?: string }>(({ className }, ref) => {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{
    chart: IChartApi;
    candles: ISeriesApi<'Candlestick'>;
    vol: ISeriesApi<'Histogram'>;
    zone: ISeriesApi<'Area'>;
    marks: ISeriesMarkersPluginApi<Time>;
    times: number[];
  } | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: C.mute,
        fontFamily: "'JetBrains Mono', ui-monospace, Menlo, monospace",
        fontSize: 11,
      },
      grid: { vertLines: { color: C.grid }, horzLines: { color: C.grid } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#3a424a', labelBackgroundColor: '#1d2227' },
        horzLine: { color: '#3a424a', labelBackgroundColor: '#1d2227' },
      },
      rightPriceScale: { borderColor: C.line, scaleMargins: { top: 0.08, bottom: 0.22 } },
      timeScale: { borderColor: C.line, timeVisible: true, secondsVisible: false, barSpacing: 7, fixLeftEdge: true, fixRightEdge: true },
      // the price axis always fits the candles in view: no dragging it, no vertical pan into empty space
      handleScroll: { vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: { time: true, price: false }, axisDoubleClickReset: { time: true, price: false } },
    });
    // the simulated span: a flat area on its own hidden scale, filling the pane from top to bottom
    const zone = chart.addSeries(AreaSeries, {
      priceScaleId: 'zone',
      lineColor: 'rgba(54,224,238,0)',
      topColor: 'rgba(54,224,238,0.07)',
      bottomColor: 'rgba(54,224,238,0.07)',
      lineWidth: 1,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
      // a fixed 0..1 range puts the flat line at the very top, so the fill covers the whole pane
      autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 1 } }),
    });
    chart.priceScale('zone').applyOptions({ visible: false, scaleMargins: { top: 0, bottom: 0 } });
    const vol = chart.addSeries(HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 }, visible: false });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: C.up,
      downColor: C.down,
      borderUpColor: C.up,
      borderDownColor: C.down,
      wickUpColor: C.up,
      wickDownColor: C.down,
      priceLineColor: C.acc,
      priceLineStyle: 2,
    });
    const marks = createSeriesMarkers(candles, []);
    api.current = { chart, candles, vol, zone, marks, times: [] };
    return () => {
      api.current = null;
      chart.remove();
    };
  }, []);

  useImperativeHandle(ref, () => ({
    setCandles: (cs, digits) => {
      const a = api.current;
      if (!a) return;
      a.candles.applyOptions({ priceFormat: { type: 'price', precision: digits, minMove: 1 / 10 ** digits } });
      a.candles.setData(cs.map((c) => ({ time: local(c.time), open: c.open, high: c.high, low: c.low, close: c.close })));
      a.vol.setData(cs.map((c) => ({ time: local(c.time), value: c.volume, color: volColor(c) })));
      a.zone.setData([]);
      a.marks.setMarkers([]);
      a.times = cs.map((c) => c.time);
      a.chart.timeScale().fitContent();
    },
    update: (c) => {
      const a = api.current;
      if (!a) return;
      try {
        a.candles.update({ time: local(c.time), open: c.open, high: c.high, low: c.low, close: c.close });
        a.vol.update({ time: local(c.time), value: c.volume, color: volColor(c) });
        if (a.times[a.times.length - 1] !== c.time) a.times.push(c.time);
      } catch {
        /* an update older than the last bar: ignore */
      }
    },
    setMarks: (ms) => {
      const a = api.current;
      if (!a) return;
      const out: SeriesMarker<Time>[] = ms.map((m) => {
        const time = local(m.time);
        if (m.kind === 'buy') return { time, position: 'belowBar', shape: 'arrowUp', color: C.up, size: 0.9 };
        if (m.kind === 'sell') return { time, position: 'aboveBar', shape: 'arrowDown', color: C.down, size: 0.9 };
        return { time, position: m.kind === 'start' ? 'belowBar' : 'aboveBar', shape: 'square', color: C.acc, size: 1.1, text: m.text };
      });
      a.marks.setMarkers(out);
    },
    setZone: (from, to) => {
      const a = api.current;
      if (!a) return;
      if (from === null || to === null) {
        a.zone.setData([]);
        return;
      }
      a.zone.setData(a.times.filter((t) => t >= from && t <= to).map((t) => ({ time: local(t), value: 1 })));
    },
    focus: (from, to) => {
      const a = api.current;
      if (!a) return;
      try {
        a.chart.timeScale().setVisibleRange({ from: local(from), to: local(to) });
      } catch {
        /* range outside the data */
      }
    },
  }));

  return <div ref={host} className={className} />;
});

export default PriceChart;
