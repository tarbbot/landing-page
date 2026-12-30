// Load configuration from environment or config file
const path = require('path');
const SitemapPlugin = require('sitemap-webpack-plugin').default;
const { SITE, load } = require('./scripts/shared.cjs');

// Environment variable overrides
const config = {
  disableHotReload: process.env.DISABLE_HOT_RELOAD === 'true',
};

module.exports = {
  webpack: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      // single ccxt exchange classes for the playground, past the package's exports map, so the bundle
      // carries only the exchanges it uses instead of all of ccxt
      'ccxt-src': path.resolve(__dirname, 'node_modules/ccxt/js/src'),
    },
    configure: (webpackConfig, { env }) => {
      // the 'ccxt-src' alias points into node_modules, which CRA's ModuleScopePlugin refuses; let it through
      webpackConfig.resolve.plugins = (webpackConfig.resolve.plugins || []).filter((p) => p.constructor.name !== 'ModuleScopePlugin');
      // ccxt only reaches node's crypto for signing private requests, which the playground never makes
      webpackConfig.resolve.fallback = { ...(webpackConfig.resolve.fallback || {}), crypto: false };
      // dydx and mexc protobuf code sits behind dynamic imports ccxt never runs for these exchanges
      webpackConfig.resolve.alias = { ...webpackConfig.resolve.alias, 'protobufjs/minimal.js': false };
      // ccxt loads optional modules by computed name (proxy agents, wasm); harmless in the browser, but CI
      // builds treat the resulting warning as an error
      webpackConfig.ignoreWarnings = [...(webpackConfig.ignoreWarnings || []), { module: /node_modules[\\/]ccxt[\\/]/, message: /Critical dependency/ }];
      // sitemap.xml for https://znit.io: one entry per language page, each listing every alternate
      // (hreflang) so search engines connect the translations.
      if (env === 'production') {
        const { LANG_PATH, PLAYGROUND_PATH, HREFLANG, LANG_CODES } = load('src/i18n/locales.ts');
        // the landing and the playground, each with one entry per language
        const entries = [LANG_PATH, PLAYGROUND_PATH].flatMap((paths, page) =>
          LANG_CODES.map((c) => ({
            path: paths[c],
            priority: page ? 0.7 : c === 'en-US' ? 1.0 : 0.8,
            changefreq: 'weekly',
            links: [
              ...LANG_CODES.map((x) => ({ lang: HREFLANG[x], url: SITE + paths[x] })),
              { lang: 'x-default', url: SITE + paths['en-US'] },
            ],
          }))
        );
        webpackConfig.plugins.push(
          new SitemapPlugin({
            base: SITE,
            paths: entries,
            options: { filename: 'sitemap.xml', lastmod: true, skipgzip: true },
          })
        );
      }

      // Disable hot reload completely if environment variable is set
      if (config.disableHotReload) {
        // Remove hot reload related plugins
        webpackConfig.plugins = webpackConfig.plugins.filter(plugin => {
          return !(plugin.constructor.name === 'HotModuleReplacementPlugin');
        });
        
        // Disable watch mode
        webpackConfig.watch = false;
        webpackConfig.watchOptions = {
          ignored: /.*/, // Ignore all files
        };
      } else {
        // Add ignored patterns to reduce watched directories
        webpackConfig.watchOptions = {
          ...webpackConfig.watchOptions,
          ignored: [
            '**/node_modules/**',
            '**/.git/**',
            '**/build/**',
            '**/dist/**',
            '**/coverage/**',
            '**/public/**',
          ],
        };
      }
      
      return webpackConfig;
    },
  },
  // The landing shows and hides canvas panels as its camera moves; browsers report the harmless
  // "ResizeObserver loop" notice for that, which the dev overlay would otherwise show as a crash.
  devServer: (devServerConfig) => {
    devServerConfig.client = {
      ...(devServerConfig.client || {}),
      overlay: {
        errors: true,
        warnings: false,
        runtimeErrors: (error) => !/ResizeObserver loop/.test(String(error && error.message)),
      },
    };
    return devServerConfig;
  },
};