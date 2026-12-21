// The exchanges the bots trade on. Dependency free on purpose: the landing and the SEO prerender
// (scripts/seo.cjs) read this same list, so the page, the stats and the snapshot never disagree.
export const VENUES = ['Binance', 'OKX', 'Bybit', 'Coinbase', 'Kraken', 'Bitfinex', 'KuCoin'];
