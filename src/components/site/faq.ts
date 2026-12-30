// Frequently asked questions, in the 8 site languages. Every answer repeats something the page already states:
// no new claims here. Dependency free on purpose: scripts/seo.cjs loads this file for the prerendered page and its
// FAQPage schema.
export interface Faq {
  kicker: string;
  title: string;
  sub: string;
  items: [question: string, answer: string][];
}

const en: Faq = {
  kicker: 'Questions',
  title: 'Before you connect a key',
  sub: 'Short answers about custody, permissions and risk.',
  items: [
    ['Does Znit.io hold my funds?', 'No. Bots trade through API keys on your own exchange account, and your assets never leave it.'],
    ['Which API key permissions does a bot need?', 'Reading and spot trading. Bots never need withdrawal rights, so keep them off. Where your exchange supports it, restrict each key to known IP addresses.'],
    ['How do I stop a bot?', 'Revoke its key on the exchange and the bot stops at once. With one key per exchange and per bot, you can stop one without touching the others.'],
    ['Which exchanges can the bots trade on?', 'Binance, OKX, Bybit, Coinbase, Kraken, Bitfinex and KuCoin.'],
    ['What is the difference between simple and triangular arbitrage?', 'Simple arbitrage buys an asset on one exchange and sells it on another where it costs more. Triangular arbitrage stays on one exchange and chains three pairs, such as USDT to BTC to ETH and back to USDT.'],
    ['Can I test a bot without an account?', 'Yes. The playground replays real candles from Binance, Bitfinex or Coinbase in your browser, with market making, grid, mean reversion and trend bots. It sends no orders.'],
    ['Are results guaranteed?', 'No. Trading digital assets can lose your capital, and past or simulated results do not guarantee future ones. Position, loss and exposure limits are set before a strategy goes live.'],
  ],
};

const FAQ: Record<string, Faq> = {
  'en-US': en,
  'en-GB': en,
  'pt-BR': {
    kicker: 'Perguntas',
    title: 'Antes de conectar uma chave',
    sub: 'Respostas curtas sobre custódia, permissões e risco.',
    items: [
      ['A Znit.io guarda meus fundos?', 'Não. Os bots operam por chaves de API na sua própria conta da exchange, e seus ativos nunca saem dela.'],
      ['Quais permissões a chave de API precisa ter?', 'Leitura e negociação spot. Os bots nunca precisam de saque, então deixe essa opção desligada. Quando a exchange permitir, restrinja cada chave a IPs conhecidos.'],
      ['Como eu paro um bot?', 'Revogue a chave dele na exchange e o bot para na hora. Com uma chave por exchange e por bot, você para um sem mexer nos outros.'],
      ['Em quais exchanges os bots operam?', 'Binance, OKX, Bybit, Coinbase, Kraken, Bitfinex e KuCoin.'],
      ['Qual a diferença entre arbitragem simples e triangular?', 'A arbitragem simples compra um ativo em uma exchange e vende em outra onde ele custa mais. A triangular fica em uma só exchange e encadeia três pares, como USDT para BTC, para ETH e de volta para USDT.'],
      ['Posso testar um bot sem ter conta?', 'Sim. O playground reproduz candles reais da Binance, Bitfinex ou Coinbase no seu navegador, com bots de market making, grid, reversão à média e tendência. Nenhuma ordem é enviada.'],
      ['Os resultados são garantidos?', 'Não. Operar ativos digitais pode levar à perda do capital, e resultados passados ou simulados não garantem resultados futuros. Os limites de posição, perda e exposição são definidos antes de a estratégia entrar no ar.'],
    ],
  },
  'es-ES': {
    kicker: 'Preguntas',
    title: 'Antes de conectar una clave',
    sub: 'Respuestas breves sobre custodia, permisos y riesgo.',
    items: [
      ['¿Znit.io guarda mis fondos?', 'No. Los bots operan con claves API en tu propia cuenta del exchange y tus activos nunca salen de ella.'],
      ['¿Qué permisos necesita la clave API?', 'Lectura y trading spot. Los bots nunca necesitan retirar fondos, así que deja esa opción desactivada. Si el exchange lo permite, limita cada clave a IP conocidas.'],
      ['¿Cómo detengo un bot?', 'Revoca su clave en el exchange y el bot se detiene al instante. Con una clave por exchange y por bot, puedes detener uno sin tocar los demás.'],
      ['¿En qué exchanges operan los bots?', 'Binance, OKX, Bybit, Coinbase, Kraken, Bitfinex y KuCoin.'],
      ['¿En qué se diferencian el arbitraje simple y el triangular?', 'El arbitraje simple compra un activo en un exchange y lo vende en otro donde cuesta más. El triangular se queda en un solo exchange y encadena tres pares, como USDT a BTC, a ETH y de vuelta a USDT.'],
      ['¿Puedo probar un bot sin cuenta?', 'Sí. El playground reproduce velas reales de Binance, Bitfinex o Coinbase en tu navegador, con bots de market making, grid, reversión a la media y tendencia. No envía ninguna orden.'],
      ['¿Los resultados están garantizados?', 'No. Operar activos digitales puede suponer la pérdida del capital, y los resultados pasados o simulados no garantizan resultados futuros. Los límites de posición, pérdida y exposición se fijan antes de activar la estrategia.'],
    ],
  },
  'fr-FR': {
    kicker: 'Questions',
    title: 'Avant de connecter une clé',
    sub: 'Des réponses courtes sur la garde des fonds, les permissions et le risque.',
    items: [
      ['Znit.io détient-il mes fonds ?', 'Non. Les bots passent par des clés API sur votre propre compte, et vos actifs n’en sortent jamais.'],
      ['Quelles permissions la clé API doit-elle avoir ?', 'La lecture et le trading spot. Les bots n’ont jamais besoin du retrait, laissez-le désactivé. Quand la plateforme le permet, limitez chaque clé à des adresses IP connues.'],
      ['Comment arrêter un bot ?', 'Révoquez sa clé sur la plateforme et le bot s’arrête aussitôt. Avec une clé par plateforme et par bot, vous en arrêtez un sans toucher aux autres.'],
      ['Sur quelles plateformes les bots tradent-ils ?', 'Binance, OKX, Bybit, Coinbase, Kraken, Bitfinex et KuCoin.'],
      ['Quelle différence entre arbitrage simple et triangulaire ?', 'L’arbitrage simple achète un actif sur une plateforme et le vend sur une autre où il vaut plus cher. L’arbitrage triangulaire reste sur une seule plateforme et enchaîne trois paires, par exemple USDT vers BTC, vers ETH, puis retour en USDT.'],
      ['Puis-je tester un bot sans compte ?', 'Oui. Le playground rejoue de vraies bougies de Binance, Bitfinex ou Coinbase dans votre navigateur, avec des bots de market making, de grille, de retour à la moyenne et de tendance. Aucun ordre n’est envoyé.'],
      ['Les résultats sont-ils garantis ?', 'Non. Le trading d’actifs numériques peut entraîner la perte du capital, et les résultats passés ou simulés ne garantissent pas les résultats futurs. Les limites de position, de perte et d’exposition sont fixées avant la mise en service.'],
    ],
  },
  'de-DE': {
    kicker: 'Fragen',
    title: 'Bevor Sie einen Schlüssel verbinden',
    sub: 'Kurze Antworten zu Verwahrung, Rechten und Risiko.',
    items: [
      ['Verwahrt Znit.io mein Kapital?', 'Nein. Die Bots handeln über API-Schlüssel auf Ihrem eigenen Börsenkonto, und Ihre Assets verlassen es nie.'],
      ['Welche Rechte braucht der API-Schlüssel?', 'Lesen und Spot-Handel. Bots brauchen nie Auszahlungsrechte, lassen Sie sie deaktiviert. Wo die Börse es erlaubt, beschränken Sie jeden Schlüssel auf bekannte IP-Adressen.'],
      ['Wie stoppe ich einen Bot?', 'Widerrufen Sie seinen Schlüssel an der Börse und der Bot stoppt sofort. Mit einem Schlüssel pro Börse und Bot stoppen Sie einen, ohne die anderen anzufassen.'],
      ['An welchen Börsen handeln die Bots?', 'Binance, OKX, Bybit, Coinbase, Kraken, Bitfinex und KuCoin.'],
      ['Was unterscheidet einfache Arbitrage von Dreiecksarbitrage?', 'Einfache Arbitrage kauft ein Asset an einer Börse und verkauft es an einer anderen, an der es mehr kostet. Dreiecksarbitrage bleibt an einer Börse und verkettet drei Paare, etwa USDT zu BTC zu ETH und zurück zu USDT.'],
      ['Kann ich einen Bot ohne Konto testen?', 'Ja. Der Playground spielt echte Kerzen von Binance, Bitfinex oder Coinbase in Ihrem Browser ab, mit Bots für Market Making, Grid, Mean Reversion und Trend. Es werden keine Orders gesendet.'],
      ['Sind Ergebnisse garantiert?', 'Nein. Der Handel mit digitalen Assets kann zum Verlust des Kapitals führen, und vergangene oder simulierte Ergebnisse garantieren keine künftigen. Limits für Position, Verlust und Exposure stehen fest, bevor eine Strategie live geht.'],
    ],
  },
  'zh-CN': {
    kicker: '常见问题',
    title: '连接密钥之前',
    sub: '关于资金托管、权限和风险的简短回答。',
    items: [
      ['Znit.io 会保管我的资金吗？', '不会。机器人通过您自己交易所账户的 API 密钥交易，资产从不离开您的账户。'],
      ['API 密钥需要哪些权限？', '读取和现货交易。机器人从不需要提现权限，请保持关闭。在交易所支持时，请将每个密钥限制在已知 IP 地址。'],
      ['如何停止机器人？', '在交易所撤销它的密钥，机器人立即停止。每个交易所、每个机器人使用独立密钥，就可以只停止其中一个而不影响其他。'],
      ['机器人可以在哪些交易所交易？', 'Binance、OKX、Bybit、Coinbase、Kraken、Bitfinex 和 KuCoin。'],
      ['简单套利和三角套利有什么区别？', '简单套利在一家交易所买入资产，再到价格更高的另一家卖出。三角套利只在一家交易所内进行，依次串联三个交易对，例如 USDT 换 BTC，再换 ETH，最后换回 USDT。'],
      ['没有账户也能测试机器人吗？', '可以。Playground 在您的浏览器中回放 Binance、Bitfinex 或 Coinbase 的真实K线，提供做市、网格、均值回归和趋势机器人。不会发送任何订单。'],
      ['收益有保证吗？', '没有。数字资产交易可能损失本金，过往或模拟结果不代表未来结果。仓位、亏损和敞口限额在策略上线前就已设定。'],
    ],
  },
  'ja-JP': {
    kicker: 'よくある質問',
    title: 'キーを接続する前に',
    sub: '資産の保管、権限、リスクについての短い回答です。',
    items: [
      ['Znit.io は資金を預かりますか？', 'いいえ。ボットはお客様自身の取引所口座の API キーで取引し、資産が口座から出ることはありません。'],
      ['API キーにはどの権限が必要ですか？', '読み取りと現物取引です。ボットに出金権限は不要なので、オフのままにしてください。取引所が対応していれば、各キーを既知の IP アドレスに限定してください。'],
      ['ボットを止めるには？', '取引所でそのキーを無効化すれば、ボットはすぐに止まります。取引所ごと、ボットごとに別のキーを使えば、ほかに影響を与えずにひとつだけ止められます。'],
      ['どの取引所で取引できますか？', 'Binance、OKX、Bybit、Coinbase、Kraken、Bitfinex、KuCoin です。'],
      ['単純裁定と三角裁定の違いは？', '単純裁定は、ある取引所で買った資産を、より高い別の取引所で売ります。三角裁定はひとつの取引所の中で、USDT から BTC、ETH、そして USDT へと3つのペアをつなぎます。'],
      ['アカウントなしでボットを試せますか？', 'はい。Playground は Binance、Bitfinex、Coinbase の実際のローソク足をブラウザで再生し、マーケットメイク、グリッド、平均回帰、トレンドのボットを試せます。注文は送信されません。'],
      ['成果は保証されますか？', 'いいえ。デジタル資産の取引では元本を失う可能性があり、過去またはシミュレーション上の成績は将来の結果を保証しません。ポジション、損失、エクスポージャーの上限は、戦略の稼働前に設定されます。'],
    ],
  },
};

export const faqCopy = (lang: string): Faq => FAQ[lang] || en;
