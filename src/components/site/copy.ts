// Copy for the institutional landing, in the 8 site languages. Strategy, simulator, process, venue and
// "why" texts are reused from i18n/translations.ts; only what is new lives here. Dependency free on
// purpose: scripts/seo.cjs loads this file to prerender the page.

export interface SiteCopy {
  nav: { strategies: string; technology: string; security: string; simulator: string; venues: string; access: string };
  hero: { kicker: string; title: string; sub: string; primary: string; secondary: string };
  market: { label: string; source: string; spread: string };
  stats: { bots: string; strategies: string; venues: string; volume: string; uptime: string };
  strat: { kicker: string; sub: string; open: string };
  play: { kicker: string; badge: string; title: string; sub: string; cta: string; points: string[]; try: string };
  tech: { kicker: string; title: string; sub: string };
  sec: { kicker: string; title: string; sub: string; keysTitle: string; keys: string[]; gatesTitle: string; card: { read: string; trade: string; withdraw: string; ip: string; active: string; revoked: string } };
  sim: { kicker: string };
  venues: { kicker: string; strategies: string };
  cta: { title: string; to: string }[];
  foot: { product: string; platform: string; risk: string; data: string; rights: string };
}

const en: SiteCopy = {
  nav: { strategies: 'Strategies', technology: 'Technology', security: 'Security', simulator: 'Simulator', venues: 'Exchanges', access: 'Access platform' },
  hero: {
    kicker: 'Automated trading on centralized exchanges',
    title: 'Precision execution for crypto spreads',
    sub: 'Market making and arbitrage bots for Binance, OKX, Bybit, Coinbase, Kraken, Bitfinex and KuCoin, running around the clock inside risk limits set before the first order.',
    primary: 'Access platform',
    secondary: 'See strategies',
  },
  market: { label: 'Live market', source: 'Binance public order book', spread: 'Top-of-book spread' },
  stats: { bots: 'Active bots', strategies: 'Strategies', venues: 'Exchanges', volume: 'Monthly volume', uptime: 'Uptime' },
  strat: { kicker: 'Strategies', sub: 'Each strategy runs as a live model. Pick one and change its parameters.', open: 'Open' },
  play: { kicker: "Playground", badge: "New", title: "Test these strategies on real market data", sub: "Pick an exchange and a pair, run a bot over the real candles and watch every decision land on the chart. No account, right in your browser.", cta: "Open the playground", points: ["Binance, Bitfinex, Coinbase", "Live websocket prices", "Report at the end"], try: "Test in the playground" },
  tech: { kicker: 'Technology', title: 'Built for how exchanges work', sub: 'What sits behind every bot.' },
  sec: {
    kicker: 'Security and risk',
    title: 'Your funds stay where they are',
    sub: 'Bots trade through API keys on your own exchange account. Your assets never leave it.',
    keysTitle: 'API keys, set up right',
    keys: [
      'Trading permission only. Bots never need withdrawal rights, so keep them off.',
      'Restrict each key to known IP addresses where your exchange supports it.',
      'One key per exchange and per bot, so each can be revoked on its own.',
      'Revoke a key on the exchange and the bot stops at once.',
    ],
    gatesTitle: 'Every strategy passes the same four gates',
    card: { read: 'Read', trade: 'Spot trading', withdraw: 'Withdrawals', ip: 'IP allowlist', active: 'Bot running', revoked: 'Key revoked, bot stopped' },
  },
  sim: { kicker: 'Simulator' },
  venues: { kicker: 'Exchanges', strategies: 'Strategies' },
  cta: [
    { title: 'Access platform', to: 'To create and monitor your bots' },
    { title: 'See strategies', to: 'To watch each model run live' },
    { title: 'Review security', to: 'To see how keys and limits work' },
  ],
  foot: {
    product: 'Product',
    platform: 'Platform',
    risk: 'Trading digital assets involves significant risk, including the loss of your capital. Past or simulated performance does not guarantee future results. Nothing on this site is financial, investment or tax advice. The models and simulations on this page are illustrative.',
    data: 'Market data from the Binance public API, for information only.',
    rights: 'All rights reserved.',
  },
};

export const SITE_COPY: Record<string, SiteCopy> = {
  'en-US': en,
  'en-GB': en,
  'pt-BR': {
    nav: { strategies: 'Estratégias', technology: 'Tecnologia', security: 'Segurança', simulator: 'Simulador', venues: 'Exchanges', access: 'Acessar plataforma' },
    hero: {
      kicker: 'Trading automatizado em exchanges centralizadas',
      title: 'Execução precisa para spreads de cripto',
      sub: 'Bots de market making e arbitragem para Binance, OKX, Bybit, Coinbase, Kraken, Bitfinex e KuCoin, rodando o tempo todo dentro de limites de risco definidos antes da primeira ordem.',
      primary: 'Acessar plataforma',
      secondary: 'Ver estratégias',
    },
    market: { label: 'Mercado ao vivo', source: 'Livro de ofertas público da Binance', spread: 'Spread do topo do livro' },
    stats: { bots: 'Bots ativos', strategies: 'Estratégias', venues: 'Exchanges', volume: 'Volume mensal', uptime: 'Disponibilidade' },
    strat: { kicker: 'Estratégias', sub: 'Cada estratégia roda como um modelo ao vivo. Escolha uma e mude os parâmetros.', open: 'Abrir' },
    play: { kicker: "Playground", badge: "Novo", title: "Teste estas estratégias com dados reais de mercado", sub: "Escolha a exchange e o par, rode um bot sobre os candles reais e veja cada decisão aparecer no gráfico. Sem conta, direto no navegador.", cta: "Abrir o playground", points: ["Binance, Bitfinex, Coinbase", "Preços ao vivo por websocket", "Relatório no final"], try: "Testar no playground" },
    tech: { kicker: 'Tecnologia', title: 'Feito para o jeito que as exchanges funcionam', sub: 'O que existe por trás de cada bot.' },
    sec: {
      kicker: 'Segurança e risco',
      title: 'Seus fundos ficam onde estão',
      sub: 'Os bots operam por chaves de API na sua própria conta da exchange. Seus ativos nunca saem dela.',
      keysTitle: 'Chaves de API bem configuradas',
      keys: [
        'Só permissão de trade. Os bots nunca precisam de saque, então deixe essa opção desligada.',
        'Restrinja cada chave a IPs conhecidos quando a exchange permitir.',
        'Uma chave por exchange e por bot, para revogar cada uma separadamente.',
        'Revogue a chave na exchange e o bot para na hora.',
      ],
      gatesTitle: 'Toda estratégia passa pelas mesmas quatro etapas',
    card: { read: 'Leitura', trade: 'Negociação spot', withdraw: 'Saques', ip: 'IPs permitidos', active: 'Bot rodando', revoked: 'Chave revogada, bot parado' },
    },
    sim: { kicker: 'Simulador' },
    venues: { kicker: 'Exchanges', strategies: 'Estratégias' },
    cta: [
      { title: 'Acessar plataforma', to: 'Para criar e acompanhar seus bots' },
      { title: 'Ver estratégias', to: 'Para ver cada modelo rodando ao vivo' },
      { title: 'Ver a segurança', to: 'Para entender chaves e limites' },
    ],
    foot: {
      product: 'Produto',
      platform: 'Plataforma',
      risk: 'Operar ativos digitais envolve risco alto, inclusive a perda do capital. Resultados passados ou simulados não garantem resultados futuros. Nada neste site é recomendação financeira, de investimento ou tributária. Os modelos e simulações desta página são ilustrativos.',
      data: 'Dados de mercado da API pública da Binance, apenas para informação.',
      rights: 'Todos os direitos reservados.',
    },
  },
  'es-ES': {
    nav: { strategies: 'Estrategias', technology: 'Tecnología', security: 'Seguridad', simulator: 'Simulador', venues: 'Exchanges', access: 'Acceder a la plataforma' },
    hero: {
      kicker: 'Trading automatizado en exchanges centralizados',
      title: 'Ejecución precisa para spreads cripto',
      sub: 'Bots de market making y arbitraje para Binance, OKX, Bybit, Coinbase, Kraken, Bitfinex y KuCoin, funcionando sin pausa dentro de límites de riesgo fijados antes de la primera orden.',
      primary: 'Acceder a la plataforma',
      secondary: 'Ver estrategias',
    },
    market: { label: 'Mercado en vivo', source: 'Libro de órdenes público de Binance', spread: 'Spread del mejor precio' },
    stats: { bots: 'Bots activos', strategies: 'Estrategias', venues: 'Exchanges', volume: 'Volumen mensual', uptime: 'Disponibilidad' },
    strat: { kicker: 'Estrategias', sub: 'Cada estrategia funciona como un modelo en vivo. Elige una y cambia sus parámetros.', open: 'Abrir' },
    play: { kicker: "Playground", badge: "Nuevo", title: "Prueba estas estrategias con datos reales de mercado", sub: "Elige el exchange y el par, ejecuta un bot sobre las velas reales y mira cada decisión en el gráfico. Sin cuenta, en tu navegador.", cta: "Abrir el playground", points: ["Binance, Bitfinex, Coinbase", "Precios en vivo por websocket", "Informe al final"], try: "Probar en el playground" },
    tech: { kicker: 'Tecnología', title: 'Hecho para cómo funcionan los exchanges', sub: 'Lo que hay detrás de cada bot.' },
    sec: {
      kicker: 'Seguridad y riesgo',
      title: 'Tus fondos se quedan donde están',
      sub: 'Los bots operan con claves API en tu propia cuenta del exchange. Tus activos nunca salen de ella.',
      keysTitle: 'Claves API bien configuradas',
      keys: [
        'Solo permiso de trading. Los bots nunca necesitan retirar fondos, así que deja esa opción desactivada.',
        'Limita cada clave a IP conocidas cuando el exchange lo permita.',
        'Una clave por exchange y por bot, para revocar cada una por separado.',
        'Revoca la clave en el exchange y el bot se detiene al instante.',
      ],
      gatesTitle: 'Cada estrategia pasa por las mismas cuatro etapas',
    card: { read: 'Lectura', trade: 'Trading spot', withdraw: 'Retiros', ip: 'IPs permitidas', active: 'Bot en marcha', revoked: 'Clave revocada, bot detenido' },
    },
    sim: { kicker: 'Simulador' },
    venues: { kicker: 'Exchanges', strategies: 'Estrategias' },
    cta: [
      { title: 'Acceder a la plataforma', to: 'Para crear y seguir tus bots' },
      { title: 'Ver estrategias', to: 'Para ver cada modelo en vivo' },
      { title: 'Ver la seguridad', to: 'Para entender claves y límites' },
    ],
    foot: {
      product: 'Producto',
      platform: 'Plataforma',
      risk: 'Operar activos digitales implica un riesgo alto, incluida la pérdida del capital. Los resultados pasados o simulados no garantizan resultados futuros. Nada en este sitio es asesoramiento financiero, de inversión ni fiscal. Los modelos y simulaciones de esta página son ilustrativos.',
      data: 'Datos de mercado de la API pública de Binance, solo a título informativo.',
      rights: 'Todos los derechos reservados.',
    },
  },
  'fr-FR': {
    nav: { strategies: 'Stratégies', technology: 'Technologie', security: 'Sécurité', simulator: 'Simulateur', venues: 'Plateformes', access: 'Accéder à la plateforme' },
    hero: {
      kicker: 'Trading automatisé sur les plateformes centralisées',
      title: 'Une exécution précise pour les spreads crypto',
      sub: 'Des bots de market making et d’arbitrage pour Binance, OKX, Bybit, Coinbase, Kraken, Bitfinex et KuCoin, actifs en continu dans des limites de risque fixées avant le premier ordre.',
      primary: 'Accéder à la plateforme',
      secondary: 'Voir les stratégies',
    },
    market: { label: 'Marché en direct', source: 'Carnet d’ordres public de Binance', spread: 'Spread au meilleur prix' },
    stats: { bots: 'Bots actifs', strategies: 'Stratégies', venues: 'Plateformes', volume: 'Volume mensuel', uptime: 'Disponibilité' },
    strat: { kicker: 'Stratégies', sub: 'Chaque stratégie tourne comme un modèle en direct. Choisissez-en une et changez ses paramètres.', open: 'Ouvrir' },
    play: { kicker: "Playground", badge: "Nouveau", title: "Testez ces stratégies sur des données de marché réelles", sub: "Choisissez la plateforme et la paire, lancez un bot sur les vraies bougies et voyez chaque décision sur le graphique. Sans compte, dans votre navigateur.", cta: "Ouvrir le playground", points: ["Binance, Bitfinex, Coinbase", "Prix en direct par websocket", "Rapport à la fin"], try: "Tester dans le playground" },
    tech: { kicker: 'Technologie', title: 'Conçu pour le fonctionnement réel des plateformes', sub: 'Ce qu’il y a derrière chaque bot.' },
    sec: {
      kicker: 'Sécurité et risque',
      title: 'Vos fonds restent où ils sont',
      sub: 'Les bots passent par des clés API sur votre propre compte. Vos actifs n’en sortent jamais.',
      keysTitle: 'Des clés API bien configurées',
      keys: [
        'Permission de trading uniquement. Les bots n’ont jamais besoin de retrait, laissez-le désactivé.',
        'Limitez chaque clé à des adresses IP connues quand la plateforme le permet.',
        'Une clé par plateforme et par bot, pour révoquer chacune séparément.',
        'Révoquez la clé sur la plateforme et le bot s’arrête aussitôt.',
      ],
      gatesTitle: 'Chaque stratégie passe les quatre mêmes étapes',
    card: { read: 'Lecture', trade: 'Trading spot', withdraw: 'Retraits', ip: 'IP autorisées', active: 'Bot actif', revoked: 'Clé révoquée, bot arrêté' },
    },
    sim: { kicker: 'Simulateur' },
    venues: { kicker: 'Plateformes', strategies: 'Stratégies' },
    cta: [
      { title: 'Accéder à la plateforme', to: 'Pour créer et suivre vos bots' },
      { title: 'Voir les stratégies', to: 'Pour voir chaque modèle en direct' },
      { title: 'Voir la sécurité', to: 'Pour comprendre clés et limites' },
    ],
    foot: {
      product: 'Produit',
      platform: 'Plateforme',
      risk: 'Le trading d’actifs numériques comporte un risque élevé, y compris la perte du capital. Les performances passées ou simulées ne garantissent pas les résultats futurs. Rien sur ce site ne constitue un conseil financier, d’investissement ou fiscal. Les modèles et simulations de cette page sont illustratifs.',
      data: 'Données de marché issues de l’API publique de Binance, à titre informatif.',
      rights: 'Tous droits réservés.',
    },
  },
  'de-DE': {
    nav: { strategies: 'Strategien', technology: 'Technologie', security: 'Sicherheit', simulator: 'Simulator', venues: 'Börsen', access: 'Zur Plattform' },
    hero: {
      kicker: 'Automatisierter Handel an zentralen Börsen',
      title: 'Präzise Ausführung für Krypto-Spreads',
      sub: 'Market-Making- und Arbitrage-Bots für Binance, OKX, Bybit, Coinbase, Kraken, Bitfinex und KuCoin, rund um die Uhr aktiv, innerhalb von Risikolimits, die vor der ersten Order feststehen.',
      primary: 'Zur Plattform',
      secondary: 'Strategien ansehen',
    },
    market: { label: 'Live-Markt', source: 'Öffentliches Orderbuch von Binance', spread: 'Spread am besten Kurs' },
    stats: { bots: 'Aktive Bots', strategies: 'Strategien', venues: 'Börsen', volume: 'Monatsvolumen', uptime: 'Verfügbarkeit' },
    strat: { kicker: 'Strategien', sub: 'Jede Strategie läuft als Live-Modell. Wählen Sie eine und ändern Sie die Parameter.', open: 'Öffnen' },
    play: { kicker: "Playground", badge: "Neu", title: "Testen Sie diese Strategien mit echten Marktdaten", sub: "Wählen Sie Börse und Paar, lassen Sie einen Bot über die echten Kerzen laufen und sehen Sie jede Entscheidung im Chart. Ohne Konto, direkt im Browser.", cta: "Playground öffnen", points: ["Binance, Bitfinex, Coinbase", "Live-Kurse per Websocket", "Bericht am Ende"], try: "Im Playground testen" },
    tech: { kicker: 'Technologie', title: 'Gebaut für die Arbeitsweise der Börsen', sub: 'Was hinter jedem Bot steckt.' },
    sec: {
      kicker: 'Sicherheit und Risiko',
      title: 'Ihr Kapital bleibt, wo es ist',
      sub: 'Die Bots handeln über API-Schlüssel auf Ihrem eigenen Börsenkonto. Ihre Assets verlassen es nie.',
      keysTitle: 'API-Schlüssel richtig einrichten',
      keys: [
        'Nur Handelsrechte. Bots brauchen nie Auszahlungsrechte, lassen Sie sie deaktiviert.',
        'Beschränken Sie jeden Schlüssel auf bekannte IP-Adressen, wo die Börse das erlaubt.',
        'Ein Schlüssel pro Börse und Bot, damit sich jeder einzeln widerrufen lässt.',
        'Widerrufen Sie den Schlüssel an der Börse und der Bot stoppt sofort.',
      ],
      gatesTitle: 'Jede Strategie durchläuft dieselben vier Schritte',
    card: { read: 'Lesen', trade: 'Spot-Handel', withdraw: 'Auszahlungen', ip: 'IP-Freigabe', active: 'Bot läuft', revoked: 'Schlüssel widerrufen, Bot gestoppt' },
    },
    sim: { kicker: 'Simulator' },
    venues: { kicker: 'Börsen', strategies: 'Strategien' },
    cta: [
      { title: 'Zur Plattform', to: 'Bots anlegen und überwachen' },
      { title: 'Strategien ansehen', to: 'Jedes Modell live erleben' },
      { title: 'Sicherheit ansehen', to: 'Schlüssel und Limits verstehen' },
    ],
    foot: {
      product: 'Produkt',
      platform: 'Plattform',
      risk: 'Der Handel mit digitalen Assets ist mit hohen Risiken verbunden, bis hin zum Verlust des Kapitals. Vergangene oder simulierte Ergebnisse garantieren keine künftigen Ergebnisse. Nichts auf dieser Website ist Finanz-, Anlage- oder Steuerberatung. Die Modelle und Simulationen auf dieser Seite dienen der Veranschaulichung.',
      data: 'Marktdaten aus der öffentlichen Binance-API, nur zur Information.',
      rights: 'Alle Rechte vorbehalten.',
    },
  },
  'zh-CN': {
    nav: { strategies: '策略', technology: '技术', security: '安全', simulator: '模拟器', venues: '交易所', access: '进入平台' },
    hero: {
      kicker: '中心化交易所自动化交易',
      title: '为加密价差而生的精准执行',
      sub: '面向 Binance、OKX、Bybit、Coinbase、Kraken、Bitfinex 和 KuCoin 的做市与套利机器人，全天候运行，在首笔订单前就设定好风险限额。',
      primary: '进入平台',
      secondary: '查看策略',
    },
    market: { label: '实时行情', source: 'Binance 公开订单簿', spread: '最优买卖价差' },
    stats: { bots: '活跃机器人', strategies: '策略', venues: '交易所', volume: '月交易量', uptime: '可用率' },
    strat: { kicker: '策略', sub: '每种策略都以实时模型运行。选择一种并调整参数。', open: '打开' },
    play: { kicker: "Playground", badge: "\u65b0", title: "用真实市场数据测试这些策略", sub: "选择交易所和交易对，让机器人在真实K线上运行，并在图表上看到每个决策。无需账户，直接在浏览器中运行。", cta: "打开 Playground", points: ["Binance、Bitfinex、Coinbase", "Websocket 实时价格", "结束后生成报告"], try: "在 Playground 中测试" },
    tech: { kicker: '技术', title: '按交易所的真实运作方式构建', sub: '每个机器人背后的支撑。' },
    sec: {
      kicker: '安全与风险',
      title: '资金始终留在原处',
      sub: '机器人通过您交易所账户的 API 密钥交易，资产从不离开您的账户。',
      keysTitle: '正确配置 API 密钥',
      keys: [
        '只开启交易权限。机器人从不需要提现权限，请保持关闭。',
        '在交易所支持时，将每个密钥限制在已知 IP 地址。',
        '每个交易所、每个机器人使用独立密钥，可单独撤销。',
        '在交易所撤销密钥，机器人立即停止。',
      ],
      gatesTitle: '每个策略都经过相同的四个关口',
    card: { read: '读取', trade: '现货交易', withdraw: '提现', ip: 'IP 白名单', active: '机器人运行中', revoked: '密钥已撤销，机器人已停止' },
    },
    sim: { kicker: '模拟器' },
    venues: { kicker: '交易所', strategies: '策略' },
    cta: [
      { title: '进入平台', to: '创建并监控您的机器人' },
      { title: '查看策略', to: '观看每个模型实时运行' },
      { title: '了解安全', to: '理解密钥与限额' },
    ],
    foot: {
      product: '产品',
      platform: '平台',
      risk: '数字资产交易风险很高，可能损失本金。过往或模拟表现不代表未来结果。本网站内容均不构成财务、投资或税务建议。本页的模型与模拟仅作示意。',
      data: '行情数据来自 Binance 公开 API，仅供参考。',
      rights: '保留所有权利。',
    },
  },
  'ja-JP': {
    nav: { strategies: '戦略', technology: 'テクノロジー', security: 'セキュリティ', simulator: 'シミュレーター', venues: '取引所', access: 'プラットフォームへ' },
    hero: {
      kicker: '中央集権型取引所での自動売買',
      title: '暗号資産スプレッドのための精密な執行',
      sub: 'Binance、OKX、Bybit、Coinbase、Kraken、Bitfinex、KuCoin 向けのマーケットメイクとアービトラージのボット。最初の注文の前に決めたリスク上限の中で、24時間稼働します。',
      primary: 'プラットフォームへ',
      secondary: '戦略を見る',
    },
    market: { label: 'ライブ市場', source: 'Binance 公開板情報', spread: '最良気配のスプレッド' },
    stats: { bots: '稼働中のボット', strategies: '戦略', venues: '取引所', volume: '月間取引高', uptime: '稼働率' },
    strat: { kicker: '戦略', sub: '各戦略はライブモデルとして動きます。ひとつ選んでパラメーターを変えてください。', open: '開く' },
    play: { kicker: "Playground", badge: "\u65b0\u6a5f\u80fd", title: "実際の市場データでこれらの戦略を試す", sub: "取引所とペアを選び、実際のローソク足でボットを動かして、すべての判断をチャートで確認できます。アカウント不要、ブラウザだけで。", cta: "Playground を開く", points: ["Binance、Bitfinex、Coinbase", "Websocket のライブ価格", "最後にレポート"], try: "Playground で試す" },
    tech: { kicker: 'テクノロジー', title: '取引所の実際の仕組みに合わせて設計', sub: 'すべてのボットを支えるもの。' },
    sec: {
      kicker: 'セキュリティとリスク',
      title: '資金はそのままの場所に',
      sub: 'ボットはお客様自身の取引所口座の API キーで取引します。資産が口座から出ることはありません。',
      keysTitle: 'API キーの正しい設定',
      keys: [
        '取引権限のみ。ボットに出金権限は不要なので、オフのままにしてください。',
        '取引所が対応していれば、各キーを既知の IP アドレスに限定してください。',
        '取引所ごと、ボットごとに別のキーを使えば、個別に無効化できます。',
        '取引所でキーを無効化すれば、ボットはすぐに止まります。',
      ],
      gatesTitle: 'すべての戦略が同じ4つの関門を通ります',
    card: { read: '読み取り', trade: '現物取引', withdraw: '出金', ip: 'IP 制限', active: 'ボット稼働中', revoked: 'キー失効、ボット停止' },
    },
    sim: { kicker: 'シミュレーター' },
    venues: { kicker: '取引所', strategies: '戦略' },
    cta: [
      { title: 'プラットフォームへ', to: 'ボットの作成と監視' },
      { title: '戦略を見る', to: '各モデルをライブで見る' },
      { title: 'セキュリティを見る', to: 'キーと上限の仕組み' },
    ],
    foot: {
      product: 'プロダクト',
      platform: 'プラットフォーム',
      risk: 'デジタル資産の取引には元本を失う可能性を含む高いリスクがあります。過去またはシミュレーション上の成績は将来の結果を保証しません。本サイトの内容は金融、投資、税務の助言ではありません。このページのモデルとシミュレーションは説明用です。',
      data: '市場データは Binance 公開 API によるもので、情報提供のみを目的とします。',
      rights: '無断転載を禁じます。',
    },
  },
};

export const siteCopy = (lang: string): SiteCopy => SITE_COPY[lang] || en;
