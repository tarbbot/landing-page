// The three exchange classes the playground offers, in one lazy chunk: the landing never downloads ccxt.
import binance from 'ccxt-src/pro/binance.js';
import bitfinex from 'ccxt-src/pro/bitfinex.js';
import coinbaseexchange from 'ccxt-src/pro/coinbaseexchange.js';

export const CLASSES = { binance, bitfinex, coinbase: coinbaseexchange };
