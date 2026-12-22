// Single ccxt exchange classes, reached through the 'ccxt-src' webpack alias (craco.config.js).
// The playground wraps them in src/components/playground/market.ts, which carries the real types.
declare module 'ccxt-src/pro/binance.js' {
  const Exchange: any;
  export default Exchange;
}
declare module 'ccxt-src/pro/bitfinex.js' {
  const Exchange: any;
  export default Exchange;
}
declare module 'ccxt-src/pro/coinbaseexchange.js' {
  const Exchange: any;
  export default Exchange;
}
