// What the run produced: headline numbers, equity against buy-and-hold with the drawdown under it,
// and every fill.
import React, { useEffect, useRef } from 'react';
import { AreaSeries, ColorType, LineSeries, createChart } from 'lightweight-charts';
import type { Result } from './engine';
import type { PgCopy } from './copy';
import { C, local } from './Chart';

interface Props {
  r: Result;
  copy: PgCopy;
  locale: string;
  quote: string;
  asset: string;
  digits: number;
}

const Curve: React.FC<{ r: Result; copy: PgCopy }> = ({ r, copy }) => {
  const host = useRef<HTMLDivElement>(null);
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
        panes: { separatorColor: C.line, enableResize: false },
      },
      grid: { vertLines: { color: C.grid }, horzLines: { color: C.grid } },
      rightPriceScale: { borderColor: C.line },
      timeScale: { borderColor: C.line, timeVisible: true, secondsVisible: false, fixLeftEdge: true, fixRightEdge: true },
      handleScroll: false,
      handleScale: false,
    });
    const hold = chart.addSeries(LineSeries, { color: '#7c858d', lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, title: copy.report.hold });
    const strat = chart.addSeries(LineSeries, { color: C.acc, lineWidth: 2, priceLineVisible: false, title: copy.report.strategy });
    const dd = chart.addSeries(
      AreaSeries,
      {
        lineColor: C.down,
        topColor: 'rgba(240,97,109,0.05)',
        bottomColor: 'rgba(240,97,109,0.3)',
        lineWidth: 1,
        priceLineVisible: false,
        invertFilledArea: true,
        priceFormat: { type: 'percent' },
        title: copy.report.drawdown,
      },
      1
    );
    hold.setData(r.holdCurve.map((p) => ({ time: local(p.time), value: p.value })));
    strat.setData(r.curve.map((p) => ({ time: local(p.time), value: p.value })));
    dd.setData(r.drawdown.map((p) => ({ time: local(p.time), value: p.value })));
    const panes = chart.panes();
    if (panes[1]) panes[1].setHeight(90);
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [r, copy]);
  return <div ref={host} className="pg-curve" />;
};

const Report: React.FC<Props> = ({ r, copy, locale, quote, asset, digits }) => {
  const rc = copy.report;
  const money = (v: number, sign = false) =>
    `${sign && v > 0 ? '+' : ''}${v.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${quote}`;
  const pct = (v: number, sign = true) => `${sign && v > 0 ? '+' : ''}${v.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  const tone = (v: number | null) => (v === null ? '' : v > 0 ? 'up' : v < 0 ? 'down' : '');
  const when = (t: number) => new Date(t * 1000).toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const beat = r.ret - r.hold;

  const kpis: { k: string; v: string; tone?: string; sub?: string }[] = [
    { k: rc.ret, v: pct(r.ret), tone: tone(r.ret), sub: `${rc.vsHold} ${pct(r.hold)}` },
    { k: rc.pnl, v: money(r.pnl, true), tone: tone(r.pnl), sub: `${beat >= 0 ? '+' : ''}${beat.toLocaleString(locale, { maximumFractionDigits: 2 })} pp` },
    { k: rc.dd, v: pct(-r.maxDd, false), tone: r.maxDd > 0 ? 'down' : '' },
    { k: rc.fills, v: String(r.fills), sub: r.winRate === null ? undefined : `${rc.winRate} ${r.winRate.toFixed(0)}%` },
    { k: rc.fees, v: money(r.fees) },
    { k: rc.exposure, v: `${r.exposure.toFixed(0)}%` },
    { k: rc.pf, v: r.profitFactor === null ? '—' : r.profitFactor === Infinity ? '∞' : r.profitFactor.toFixed(2), tone: r.profitFactor === null ? '' : r.profitFactor >= 1 ? 'up' : 'down' },
    { k: `${rc.best} / ${rc.worst}`, v: r.best === null ? '—' : `${money(r.best, true)}`, sub: r.worst === null ? undefined : money(r.worst as number, true) },
  ];

  return (
    <section className="pg-report" aria-label={rc.title}>
      <header className="pg-report-head">
        <span className="zs-k">
          <b>■</b> {rc.title}
        </span>
        <span className="pg-mono pg-dim">
          {rc.window} {when(r.start)} → {when(r.end)}
        </span>
      </header>
      <dl className="pg-kpis">
        {kpis.map((x) => (
          <div key={x.k} className="pg-kpi">
            <dt>{x.k}</dt>
            <dd className={x.tone ? `is-${x.tone}` : undefined}>{x.v}</dd>
            {x.sub && <span>{x.sub}</span>}
          </div>
        ))}
      </dl>
      <div className="pg-panel pg-curve-panel">
        <div className="pg-panel-h">
          <span>{rc.equity}</span>
          <span className="pg-legend">
            <i className="is-acc" /> {rc.strategy}
            <i className="is-mute" /> {rc.hold}
            <i className="is-down" /> {rc.drawdown}
          </span>
        </div>
        <Curve r={r} copy={copy} />
      </div>
      <div className="pg-panel">
        <div className="pg-panel-h">
          <span>
            {rc.trades} <em className="pg-dim">({r.trades.length})</em>
          </span>
        </div>
        {r.trades.length === 0 ? (
          <p className="pg-empty">{rc.none}</p>
        ) : (
          <div className="pg-table-wrap">
            <table className="pg-table">
              <thead>
                <tr>
                  <th>{rc.cols.time}</th>
                  <th>{rc.cols.side}</th>
                  <th className="num">{rc.cols.price}</th>
                  <th className="num">
                    {rc.cols.qty} ({asset})
                  </th>
                  <th className="num">{rc.cols.fee}</th>
                  <th className="num">{rc.cols.pnl}</th>
                  <th>{rc.cols.reason}</th>
                </tr>
              </thead>
              <tbody>
                {r.trades.map((f, i) => (
                  <tr key={i}>
                    <td>{when(f.time)}</td>
                    <td className={f.side === 'buy' ? 'is-up' : 'is-down'}>{copy.side[f.side]}</td>
                    <td className="num">{f.price.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })}</td>
                    <td className="num">{f.qty.toLocaleString(locale, { maximumFractionDigits: 6 })}</td>
                    <td className="num">{f.fee.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className={`num ${f.pnl === null ? '' : f.pnl >= 0 ? 'is-up' : 'is-down'}`}>
                      {f.pnl === null ? '—' : `${f.pnl > 0 ? '+' : ''}${f.pnl.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    </td>
                    <td className="pg-dim">{copy.reasons[f.reason]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};

export default Report;
