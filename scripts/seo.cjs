/* Post-build SEO step (runs after `craco build`).
 * - writes one prerendered HTML page per language for the landing (build/<lang>/index.html) and for the playground
 *   (build/<lang>/playground/index.html), with the real text, <title>, description, canonical, hreflang, Open Graph
 *   and JSON-LD, so crawlers do not depend on running the React app to see the content;
 * - writes app.html, the bare shell netlify.toml serves on the account routes;
 * - writes robots.txt (sitemap.xml comes from sitemap-webpack-plugin).
 * The prerendered page is visible and wears the page's own classes: it is the first paint, and React replaces it in
 * place as soon as it mounts. Site address: SITE_URL (default https://znit.io). */
const fs = require('fs');
const path = require('path');
const { ROOT, SITE, load } = require('./shared.cjs');

const BUILD = path.join(ROOT, 'build');
const { translations } = load('src/i18n/translations.ts');
const { LANG_PATH, PLAYGROUND_PATH, HREFLANG, LANG_CODES } = load('src/i18n/locales.ts');
const { PLAYGROUND_SEO } = load('src/i18n/playgroundSeo.ts');
const { siteCopy } = load('src/components/site/copy.ts');
const { faqCopy } = load('src/components/site/faq.ts');
const { pgCopy } = load('src/components/playground/copy.ts');
const { VENUES } = load('src/components/site/venues.ts');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const OG_LOCALE = { 'en-US': 'en_US', 'en-GB': 'en_GB', 'pt-BR': 'pt_BR', 'es-ES': 'es_ES', 'fr-FR': 'fr_FR', 'de-DE': 'de_DE', 'zh-CN': 'zh_CN', 'ja-JP': 'ja_JP' };
const NAMES = { 'en-US': 'English (US)', 'en-GB': 'English (UK)', 'pt-BR': 'Português', 'es-ES': 'Español', 'fr-FR': 'Français', 'de-DE': 'Deutsch', 'zh-CN': '中文', 'ja-JP': '日本語' };
const li = (a) => a.map((x) => `<li>${esc(x)}</li>`).join('');

// ---------- structured data: only what the pages say ----------
const ORG = { '@type': 'Organization', '@id': SITE + '/#org', name: 'Znit.io', url: SITE + '/', logo: SITE + '/icon-512.png' };
const site = (code) => ({ '@type': 'WebSite', '@id': SITE + '/#site', url: SITE + '/', name: 'Znit.io', inLanguage: HREFLANG[code], publisher: { '@id': ORG['@id'] } });
const webPage = (code, url, seo) => ({ '@type': 'WebPage', '@id': url + '#page', url, name: seo.title, description: seo.description, inLanguage: HREFLANG[code], isPartOf: { '@id': SITE + '/#site' } });

const landingLd = (code, url, seo) => [
  ORG,
  site(code),
  webPage(code, url, seo),
  {
    '@type': 'FAQPage',
    '@id': url + '#faq',
    inLanguage: HREFLANG[code],
    mainEntity: faqCopy(code).items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  },
];
const playgroundLd = (code, url, seo) => [
  ORG,
  site(code),
  webPage(code, url, seo),
  {
    '@type': 'WebApplication',
    '@id': url + '#app',
    name: 'Znit.io Playground',
    url,
    description: seo.description,
    inLanguage: HREFLANG[code],
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web browser',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    publisher: { '@id': ORG['@id'] },
  },
  {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Znit.io', item: SITE + LANG_PATH[code] },
      { '@type': 'ListItem', position: 2, name: 'Playground', item: url },
    ],
  },
];

const head = (code, paths, seo, ld) => {
  const url = (c) => SITE + paths[c];
  const t = esc(seo.title);
  const d = esc(seo.description);
  return (
    `<link rel="canonical" href="${url(code)}">` +
    LANG_CODES.map((c) => `<link rel="alternate" hreflang="${HREFLANG[c]}" href="${url(c)}">`).join('') +
    `<link rel="alternate" hreflang="x-default" href="${url('en-US')}">` +
    `<meta name="robots" content="index, follow, max-image-preview:large">` +
    `<meta property="og:type" content="website"><meta property="og:site_name" content="Znit.io"><meta property="og:title" content="${t}">` +
    `<meta property="og:description" content="${d}"><meta property="og:url" content="${url(code)}"><meta property="og:locale" content="${OG_LOCALE[code]}">` +
    LANG_CODES.filter((c) => c !== code).map((c) => `<meta property="og:locale:alternate" content="${OG_LOCALE[c]}">`).join('') +
    `<meta property="og:image" content="${SITE}/og-image.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Znit.io">` +
    `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${t}"><meta name="twitter:description" content="${d}"><meta name="twitter:image" content="${SITE}/og-image.png">` +
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': ld(code, url(code), seo) }).replace(/</g, '\\u003c')}</script>` +
    // a visitor about to be sent from the English page to another language (LanguageContext) does not see it flash
    (code === 'en-US'
      ? `<script>try{if(/^(pt|es|fr|de|zh|ja|en-GB)/.test(localStorage.getItem('preferred-language')||navigator.language))document.documentElement.classList.add('zs-wait')}catch(e){}</script>`
      : '')
  );
};

// ---------- the page before React: same header, same opening, then the text of every section ----------
const langLinks = (paths) => LANG_CODES.map((x) => `<li><a href="${paths[x]}" hreflang="${HREFLANG[x]}" lang="${HREFLANG[x]}">${esc(NAMES[x])}</a></li>`).join('');
const shell = (code, paths, body) => {
  const c = siteCopy(code);
  return (
    `<div id="seo-snapshot" class="App"><nav class="cyber-nav sticky top-0 z-50"><div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"><div class="flex justify-between items-center h-20">` +
    `<a class="nav-brand" href="${LANG_PATH[code]}" aria-label="Znit.io"><div class="nav-logo"><svg viewBox="11 11 42 42" class="h-7 w-7" aria-hidden="true"><path d="M13 13 H51 V23 L30 41 H51 V51 H13 V41 L34 23 H13 Z" fill="#06040d"/></svg></div>` +
    `<div><span class="nav-name">Znit<i>.io</i></span><span class="nav-tag">${esc(translations[code].landing.tagline || translations['en-US'].landing.tagline)}</span></div></a>` +
    `</div></div></nav><main class="relative z-10">${body}</main>` +
    `<footer class="zs-foot"><div class="zs-foot-legal"><p>${esc(c.foot.risk)}</p><nav aria-label="Languages"><ul class="zs-foot-langs">${langLinks(paths)}</ul></nav></div></footer></div>`
  );
};

const landing = (code) => {
  const l = translations[code].landing;
  const en = translations['en-US'].landing;
  const c = siteCopy(code);
  const faq = faqCopy(code);
  const pick = (k) => (l[k] !== undefined ? l[k] : en[k]);
  const why = pick('why').reasons;
  const sec = (id, title, sub, body) => `<section id="${id}" class="zs-sec"><div class="zs-wrap"><header class="zs-head"><h2>${esc(title)}</h2><p>${esc(sub)}</p></header>${body}</div></section>`;
  return shell(
    code,
    LANG_PATH,
    `<div class="zs"><section class="zs-hero"><div class="zs-book"><div class="zs-hero-stage"></div></div><div class="zs-wrap zs-hero-in"><span class="zs-k zs-hero-k">${esc(c.hero.kicker)}</span><h1>${esc(c.hero.title)}</h1><p class="zs-lead">${esc(c.hero.sub)}</p>` +
      `<div class="zs-actions"><a class="zs-btn primary" href="#strategies">${esc(c.hero.secondary)}</a><a class="zs-btn ghost" href="${PLAYGROUND_PATH[code]}">${esc(c.play.cta)}</a></div></div><div class="zs-mkt"><div class="zs-mkt-in"></div></div></section>` +
      `<div class="zs-stats zs-stats-hold"></div>` +
      sec('strategies', pick('strategies').title, c.strat.sub, pick('strategies').items.map((s) => `<article><h3>${esc(s.title)}</h3><p>${esc(s.description)}</p><ul>${li(s.tags)}</ul></article>`).join('')) +
      sec('playground', c.play.title, c.play.sub, `<ul>${li(c.play.points)}</ul><p><a href="${PLAYGROUND_PATH[code]}">${esc(c.play.cta)}</a></p>`) +
      sec('technology', c.tech.title, c.tech.sub, ['speed', 'technology', 'performance', 'transparency', 'community', 'security'].map((k) => `<article><h3>${esc(why[k].title)}</h3><p>${esc(why[k].description)}</p></article>`).join('')) +
      sec(
        'security',
        c.sec.title,
        c.sec.sub,
        `<h3>${esc(c.sec.keysTitle)}</h3><ul>${li(c.sec.keys)}</ul><h3>${esc(c.sec.gatesTitle)}</h3><ol>` +
          pick('process').steps.map((s) => `<li><strong>${esc(s.title)}</strong> ${esc(s.description)}</li>`).join('') +
          `</ol>`
      ) +
      sec('venues', pick('venues').title, pick('venues').subtitle, `<ul>${li(VENUES)}</ul><p>${esc(pick('venues').note)}</p>`) +
      sec('faq', faq.title, faq.sub, faq.items.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')) +
      `</div>`
  );
};

const playground = (code) => {
  const p = pgCopy(code);
  return shell(
    code,
    PLAYGROUND_PATH,
    `<div class="zs"><section><div class="zs-wrap zs-pg-pre"><span class="zs-k">${esc(p.kicker)}</span><h1>${esc(p.title)}</h1><p class="zs-lead">${esc(p.sub)}</p><p class="zs-note">${esc(p.disclaimer)}</p>` +
      Object.values(p.strategies).map((s) => `<article><h2>${esc(s.name)}</h2><p>${esc(s.desc)}</p></article>`).join('') +
      `<p><a href="${LANG_PATH[code]}">Znit.io</a></p></div></section></div>`
  );
};

// ---------- write ----------
const templateFile = path.join(BUILD, 'index.html');
const template = fs.readFileSync(templateFile, 'utf8');
if (!template.includes('<div id="root"></div>')) throw new Error('seo: <div id="root"></div> not found in build/index.html');

fs.writeFileSync(path.join(BUILD, 'app.html'), template.replace('</head>', '<meta name="robots" content="noindex, nofollow"></head>'));

const write = (code, paths, seo, ld, body) => {
  if (seo.description.length > 160) throw new Error(`seo: the ${code} description of ${paths[code]} has ${seo.description.length} characters (160 at most)`);
  const html = template
    .replace(/<html lang="[^"]*"/, `<html lang="${HREFLANG[code]}" class="zs-page"`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(seo.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"/, () => `<meta name="description" content="${esc(seo.description)}"`)
    .replace('</head>', () => head(code, paths, seo, ld) + '</head>')
    .replace(/<noscript>[^<]*<\/noscript>/, '') // without JavaScript the prerendered text is the page
    .replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
  const out = path.join(BUILD, paths[code], 'index.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
};
for (const code of LANG_CODES) {
  write(code, LANG_PATH, translations[code].seo, landingLd, landing(code));
  write(code, PLAYGROUND_PATH, PLAYGROUND_SEO[code], playgroundLd, playground(code));
}

// sitemap.xml is emitted by sitemap-webpack-plugin (craco.config.js); fail loudly if it is missing.
const sitemapFile = path.join(BUILD, 'sitemap.xml');
if (!fs.existsSync(sitemapFile)) throw new Error('seo: build/sitemap.xml not found, check SitemapPlugin in craco.config.js');
fs.writeFileSync(path.join(BUILD, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`seo: ${LANG_CODES.length * 2} pages, app.html and robots.txt written for ${SITE}; sitemap.xml has ${(fs.readFileSync(sitemapFile, 'utf8').match(/<loc>/g) || []).length} URLs`);
