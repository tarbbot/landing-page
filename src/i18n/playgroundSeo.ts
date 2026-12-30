// Title and description of the playground's page in each language, for the head tags (LanguageContext) and the
// prerender (scripts/seo.cjs). Dependency free; descriptions stay within 160 characters.
const en = {
  title: 'Crypto Trading Bot Backtest on Real Market Data | Znit.io',
  description: 'Backtest market making, grid, mean reversion and trend bots on real Binance, Bitfinex and Coinbase candles. Free, in your browser, no account needed.',
};

export const PLAYGROUND_SEO: Record<string, { title: string; description: string }> = {
  'en-US': en,
  'en-GB': en,
  'pt-BR': {
    title: 'Backtest de Bots de Cripto com Dados Reais | Znit.io',
    description: 'Teste bots de market making, grid, reversão à média e tendência com candles reais da Binance, Bitfinex e Coinbase. Grátis, no navegador e sem conta.',
  },
  'es-ES': {
    title: 'Backtest de Bots Cripto con Datos Reales | Znit.io',
    description: 'Prueba bots de market making, grid, reversión a la media y tendencia con velas reales de Binance, Bitfinex y Coinbase. Gratis, en tu navegador y sin cuenta.',
  },
  'fr-FR': {
    title: 'Backtest de Bots Crypto sur Données Réelles | Znit.io',
    description: 'Testez des bots de market making, grille, retour à la moyenne et tendance sur les vraies bougies de Binance, Bitfinex et Coinbase. Gratuit et sans compte.',
  },
  'de-DE': {
    title: 'Krypto-Bot-Backtest mit echten Marktdaten | Znit.io',
    description: 'Market-Making-, Grid-, Mean-Reversion- und Trend-Bots mit echten Kerzen von Binance, Bitfinex und Coinbase testen. Kostenlos, im Browser, ohne Konto.',
  },
  'zh-CN': {
    title: '用真实市场数据回测加密货币交易机器人 | Znit.io',
    description: '用 Binance、Bitfinex 和 Coinbase 的真实K线回测做市、网格、均值回归和趋势机器人。免费，在浏览器中运行，无需账户。',
  },
  'ja-JP': {
    title: '実際の市場データで暗号資産ボットをバックテスト | Znit.io',
    description: 'Binance、Bitfinex、Coinbase の実際のローソク足で、マーケットメイク、グリッド、平均回帰、トレンドのボットを検証。無料、ブラウザだけ、アカウント不要。',
  },
};
