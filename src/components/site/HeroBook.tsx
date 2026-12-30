import React, { useEffect, useState } from 'react';
import { BOOK_EVENT, type Quote } from './book';

// The hero's order book, readable: the pair and its price on top, the chart the particles draw (Spores.tsx measures
// .zs-hero-stage), and under it what each side is. Words and figures show only while the real book is arriving.

const COPY: Record<string, { line: string; buy: string; sell: string }> = {
  'en-US': { line: 'Orders waiting on Binance right now', buy: 'Buyers offer', sell: 'Sellers ask' },
  'pt-BR': { line: 'Ordens esperando na Binance agora', buy: 'Compradores pagam', sell: 'Vendedores pedem' },
  'es-ES': { line: 'Órdenes en espera en Binance ahora', buy: 'Compradores pagan', sell: 'Vendedores piden' },
  'fr-FR': { line: 'Ordres en attente sur Binance en ce moment', buy: 'Acheteurs offrent', sell: 'Vendeurs demandent' },
  'de-DE': { line: 'Orders, die gerade auf Binance warten', buy: 'Käufer bieten', sell: 'Verkäufer verlangen' },
  'zh-CN': { line: 'Binance 上正在等待成交的订单', buy: '买方出价', sell: '卖方要价' },
  'ja-JP': { line: 'いま Binance で待機中の注文', buy: '買い手の提示', sell: '売り手の提示' },
};

const HeroBook: React.FC<{ locale: string }> = ({ locale }) => {
  const [q, setQ] = useState<Quote | null>(null);
  useEffect(() => {
    const on = (e: Event) => setQ((e as CustomEvent<Quote>).detail);
    window.addEventListener(BOOK_EVENT, on);
    return () => window.removeEventListener(BOOK_EVENT, on);
  }, []);
  const c = COPY[locale] || COPY['en-US'];
  const n = (v?: number) => (v === undefined ? '' : v.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  return (
    <div className="zs-book" aria-hidden="true">
      <div className="zs-book-top">
        <b>BTC/USDT</b>
        <strong>{n(q ? (q.bid + q.ask) / 2 : undefined)}</strong>
        <span>{c.line}</span>
      </div>
      <div className="zs-hero-stage" />
      <div className="zs-book-key">
        <span className="is-buy">
          {c.buy}
          <b>{n(q?.bid)}</b>
        </span>
        <span className="is-gap">
          Spread
          <b>{n(q ? q.ask - q.bid : undefined)}</b>
        </span>
        <span className="is-sell">
          {c.sell}
          <b>{n(q?.ask)}</b>
        </span>
      </div>
    </div>
  );
};

export default HeroBook;
