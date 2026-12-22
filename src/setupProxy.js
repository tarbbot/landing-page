// Development only (react-scripts loads this file): the same Bitfinex pass-through that netlify.toml
// gives production, so the playground can read Bitfinex candles from localhost.
const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = (app) => {
  app.use(
    '/xapi/bitfinex',
    createProxyMiddleware({
      target: 'https://api-pub.bitfinex.com',
      changeOrigin: true,
      pathRewrite: { '^/xapi/bitfinex': '' },
    })
  );
};
