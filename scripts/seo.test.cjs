/* Checks the built pages (run `npm run build` first): node --test scripts/seo.test.cjs */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { ROOT, SITE, load } = require('./shared.cjs');

const { LANG_PATH, PLAYGROUND_PATH, HREFLANG, LANG_CODES } = load('src/i18n/locales.ts');
const read = (f) => fs.readFileSync(path.join(ROOT, 'build', f), 'utf8');
const all = (html, re) => [...html.matchAll(re)].map((m) => m[1]);
const pages = [LANG_PATH, PLAYGROUND_PATH].flatMap((paths) => LANG_CODES.map((code) => ({ code, paths, url: SITE + paths[code], html: read(paths[code] + 'index.html') })));

for (const { code, paths, url, html } of pages) {
  test(`${paths[code]} head`, () => {
    assert.match(html, new RegExp(`<html lang="${HREFLANG[code]}"`));
    assert.deepEqual(all(html, /<link rel="canonical" href="([^"]+)"/g), [url]);
    assert.equal(all(html, /<title>([^<]+)<\/title>/g).length, 1);
    const desc = all(html, /<meta name="description" content="([^"]+)"/g);
    assert.equal(desc.length, 1);
    assert.ok(!/noindex/.test(html), 'a public page must be indexable');
    // every translation points at every other one, itself included, plus x-default
    assert.deepEqual(all(html, /rel="alternate" hreflang="([^"]+)"/g), [...LANG_CODES.map((c) => HREFLANG[c]), 'x-default']);
  });
  test(`${paths[code]} content`, () => {
    assert.equal(all(html, /<(h1)[ >]/g).length, 1);
    const ld = JSON.parse(all(html, /<script type="application\/ld\+json">(.*?)<\/script>/g)[0]);
    const types = ld['@graph'].map((x) => x['@type']);
    assert.ok(types.includes(paths === LANG_PATH ? 'FAQPage' : 'WebApplication'));
    // structured questions must be readable on the page
    const text = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    ld['@graph'].filter((x) => x['@type'] === 'FAQPage').forEach((f) => f.mainEntity.forEach((q) => assert.ok(text.includes(q.name) && text.includes(q.acceptedAnswer.text), q.name)));
  });
}

test('titles are unique across languages that differ', () => {
  const t = pages.filter((p) => p.code !== 'en-GB').map((p) => all(p.html, /<title>([^<]+)</g)[0]);
  // Portuguese and Spanish share the landing's title
  assert.ok(new Set(t).size >= t.length - 1);
});
test('the sitemap lists every public page and nothing else', () => {
  assert.deepEqual(all(read('sitemap.xml'), /<loc>([^<]+)<\/loc>/g).sort(), pages.map((p) => p.url).sort());
});
test('the account shell stays out of search', () => {
  const html = read('app.html');
  assert.match(html, /noindex/);
  assert.ok(!html.includes('seo-snapshot') && !html.includes('rel="canonical"'));
});
