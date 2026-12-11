# Znit.io, Landing Page

Landing page do ecossistema de bots de trading da Znit: market making, arbitragem simples e arbitragem triangular em exchanges centralizadas (Binance, OKX, Bybit, Coinbase e Bitfinex). É uma página de uma só rota por idioma, com visual cyberpunk e conteúdo em 8 idiomas, construída como um filme 3D contínuo: cada gesto do visitante move a câmera pela cena até o próximo capítulo.

Este documento serve de guia para quem vai trabalhar na página: como rodar, como o código está organizado, quais padrões seguir e como fazer as alterações mais comuns.

## Sumário

1. [Stack](#stack)
2. [Como rodar](#como-rodar)
3. [Estrutura do projeto](#estrutura-do-projeto)
4. [Como a landing funciona](#como-a-landing-funciona)
5. [Versão mobile](#versão-mobile)
6. [Sistema de design](#sistema-de-design)
7. [Animação e performance](#animação-e-performance)
8. [Internacionalização](#internacionalização)
9. [SEO](#seo)
10. [Rotas, login e dashboard](#rotas-login-e-dashboard)
11. [Receitas](#receitas)
12. [Testar visualmente](#testar-visualmente)
13. [Convenções e cuidados](#convenções-e-cuidados)
14. [Deploy](#deploy)
15. [Documentos relacionados](#documentos-relacionados)

## Stack

| Área | Tecnologia |
| --- | --- |
| Base | Create React App com CRACO (`craco.config.js`), React 19, TypeScript (strict) |
| Rotas | react-router-dom 7, uma rota por idioma |
| Estilo | Tailwind 3 + CSS próprio (`landing.css`, `nav.css`, `App.css`) |
| Fontes | Space Grotesk (títulos), Inter (texto), JetBrains Mono (dados e rótulos) |
| 3D e animação | three.js (WebGL + `CSS3DRenderer`), shaders próprios, Canvas 2D nas cenas, CSS (`@property`, `conic-gradient`, `clip-path`), sem biblioteca de animação |
| Auth | AWS Amplify / Cognito (somente o botão de login e o seletor de dashboards) |
| Build | `craco build` seguido de `node scripts/seo.cjs` |
| Deploy | Netlify (`netlify.toml`) |

Gerenciador de pacotes: **yarn** (`packageManager` no `package.json`, `yarn.lock` versionado).

## Como rodar

```bash
yarn install
yarn start                 # http://localhost:3000
PORT=3002 yarn start       # porta usada no fluxo local com os outros apps (veja LOCAL_ENVIRONMENT_FLOW.md)
yarn build                 # gera build/ + páginas por idioma + robots.txt + sitemap.xml
npx tsc --noEmit -p .      # checagem de tipos, rode antes de abrir PR
```

Variáveis de ambiente (arquivo `.env`, modelo em `env.txt`):

| Variável | Uso |
| --- | --- |
| `REACT_APP_COGNITO_USER_POOL_ID`, `REACT_APP_COGNITO_APP_CLIENT_ID`, `REACT_APP_COGNITO_DOMAIN`, `REACT_APP_COGNITO_REDIRECT_SIGN_IN`, `REACT_APP_COGNITO_REDIRECT_SIGN_OUT` | Login via Cognito (`src/amplifyConfig.ts`) |
| `REACT_APP_BACKEND_URL` | URL do backend |
| `SITE_URL` ou `REACT_APP_SITE_URL` | Endereço público para canonical, hreflang, sitemap e robots (padrão `https://znit.io`) |
| `DISABLE_HOT_RELOAD=true` | Desliga o hot reload (útil se algo recarregar a página durante testes) |

A landing em si não precisa de nenhuma variável para renderizar. Sem as do Cognito, só o login não funciona.

## Estrutura do projeto

```
landing-page/
  public/                  index.html, favicons, og-image.png, robots.txt
  scripts/
    seo.cjs                pós-build: HTML por idioma, meta tags, JSON-LD, robots.txt
    shared.cjs             SITE e loader de TS usado pelo build e pelo craco
  craco.config.js          alias @, sitemap.xml (apenas em produção), filtro do overlay de dev
  netlify.toml             build, rotas do app (dashboard-selector, callback), 404 real e X-Robots-Tag
  docs/
    screenshots/           imagens deste README (da versão anterior da landing)
    superpowers/specs/     especificação da landing cinematográfica
  src/
    App.tsx                BrowserRouter, navegação, rotas por idioma, login
    nav.css, App.css       barra de navegação e estilos globais
    landing.css            tokens e peças visuais compartilhadas (painéis, botões, simulador, exchanges)
    components/
      cinema/              a landing (um filme 3D contínuo)
        Cinema.tsx         trilho de scroll, painéis de cada capítulo, HUD, teclado
        world.ts           renderers WebGL e CSS3D, mola da câmera, estados do universo, interações
        layout.ts          capítulos (STOPS), posições no mundo e caminho da câmera
        galaxy.ts          nuvem de partículas: galáxia, espiral no buraco, esporos, Z final, logo
        blackhole.ts       horizonte, disco de acreção, anel de fótons
        props.ts           velas descendo, estrelas, túnel de esporos, núcleo do anel
        glyphs.ts          amostragem do Z (wordmark e logo)
        inst.ts            base dos instrumentos 3D: interface, rótulos, pontos, linhas, faixas e anéis suavizados, fade
        mm.ts              market making: cânion de liquidez (livro de ofertas no tempo)
        arb.ts             arbitragem simples: dois livros frente a frente, latência
        tri.ts             arbitragem triangular: triângulo USDT, BTC, ETH e a conta cycleMath
        waterfall.ts       simulador: cascata 3D do ciclo em bps
        regime.ts          modelos adaptativos: espaço de regimes e superfície de decisão
        globe.ts           exchanges: globo de pontos com tráfego de ordens
        cinema.css         layout dos painéis, HUD, flash, faixas de cinema, mobile
      CyberBackground.tsx  fundo de malha 2D (somente fora da landing)
      Footer.tsx, Login.tsx, DashboardSelector.tsx, LanguageSelector.tsx
      brand/ZMark.tsx      logotipo (Z)
      landing/
        HeroBot.tsx        gráfico de velas do hero (ZNIT.CORE)
        fx.tsx             Scramble, Counter, useReveal, useInView, reducedMotion
        Manifesto.tsx, BlackHole.tsx   versão 2D antiga do manifesto (sem uso)
      ui/                  componentes shadcn/Radix (usados fora da landing)
    lib/lens.ts            cometa que acompanha o mouse nos painéis
    lib/wells.ts           massas publicadas para o fundo de malha (cometas, buraco negro 2D)
    i18n/                  translations.ts, locales.ts, LanguageContext.tsx, types.ts
    contexts/AuthProvider.tsx
```

`graphify-out/` (grafo de conhecimento do código) é gerado localmente e está no `.gitignore`.

## Como a landing funciona

A página não desce: o visitante fica dentro de uma cena 3D e cada gesto leva a câmera ao próximo capítulo. A especificação completa está em `docs/superpowers/specs/2026-12-10-cinematic-landing-design.md`.

### Trilho de scroll, palco e câmera

- O documento continua rolando de verdade. `Cinema.tsx` renderiza um **trilho** com um bloco de uma tela de altura (`--stop-h`) por capítulo, cada um com o id do capítulo. O menu do topo continua usando `scrollIntoView` nesses ids.
- Um gesto avança exatamente um capítulo: `Cinema.tsx` intercepta a roda (uma sequência de eventos com intervalos curtos, inércia do trackpad incluída, conta como um gesto), o swipe vertical e as teclas (setas, PageUp/PageDown, espaço, Home/End) e pula o scroll para o próximo bloco. O rodapé conta como uma última parada. Se a barra de rolagem deixar a página entre dois blocos, ela se acomoda no mais próximo. Painéis mais altos que a tela (celular) rolam por dentro antes de o filme avançar. Não use `scroll-snap` do CSS aqui: ele reencaixava sozinho quando algo dentro da página mudava de tamanho.
- O **palco** (`.cine-stage`) é fixo e ocupa a tela. Nele ficam o canvas WebGL e a camada CSS3D (`CSS3DRenderer` do three.js), as duas com a mesma câmera.
- O progresso alvo é `scrollY / --stop-h`. A câmera persegue esse alvo com uma mola criticamente amortecida (com velocidade máxima), então um salto do menu vira um voo e não um corte. Na abertura, a câmera faz um dolly até o hero.
- O header é `position: fixed` na landing, para que o capítulo 0 comece no topo da página.

### Capítulos

| # | id | Plano |
| --- | --- | --- |
| 0 | `top` | Galáxia em espiral girando, velas caindo ao fundo, painel ZNIT.CORE. Arrastar gira a galáxia; algumas partículas desenham o logo do header |
| 1 | `manifesto` | Buraco negro com lente gravitacional; as partículas espiralam e são engolidas; o manifesto acende palavra por palavra; clicar alimenta o buraco |
| 2 a 5 | `strategies`, `strategy-2`, `strategy-3`, `strategy-4` | A câmera atravessa o horizonte (clarão e túnel de esporos) e chega a um anel: gira 90° por estratégia, com colunas de velas descendo. Cada estratégia tem um instrumento 3D ao lado do texto (veja abaixo) |
| 6, 7 | `simulator`, `venues` | A câmera sobe para um deck e desliza lateralmente entre os dois: a cascata do ciclo e o globo das exchanges |
| 8 | `process` | Uma luz percorre as quatro etapas, que acendem em ordem |
| 9 | `why` | Seis motivos entram em cascata |
| 10 | `start` | As partículas preenchem um Z 3D de baixo para cima; arrastar gira o Z |

Depois do último capítulo vem o rodapé, que sobe por cima da cena. Nesse último scroll o Z de partículas voa e pousa achatado sobre o Z do wordmark ZNIT.IO; o painel do CTA e o HUD somem conforme o rodapé sobe (`--foot`), porque o rodapé é transparente para deixar as partículas aparecerem.

### Mundo 3D

- **Unidade do mundo = 1 px CSS.** A câmera em repouso fica à distância em que 1 unidade = 1 pixel (`D1` em `layout.ts`). Assim cada painel DOM, posicionado no seu capítulo e virado para a câmera, é exatamente uma tela quando a câmera para: texto nítido, formulários e leitores de tela funcionam.
- `layout.ts` define os capítulos por um ponto (`look`) e uma orientação (yaw, pitch). Tudo é medido em alturas de tela (`S`), e o layout é recalculado no `resize`.
- Painéis longe da câmera ficam ocultos; só o painel do capítulo atual recebe ponteiro e foco (os outros ficam `inert` e `aria-hidden`). Quando a câmera chega, o painel ganha a classe `is-here`, que dispara as entradas em CSS (palavras do manifesto, etapas do processo, cards).
- A câmera inclina levemente com o ponteiro (no máximo cerca de 1 grau), o que faz os painéis "olharem" para o cursor.
- Camadas de tela: vinheta, faixas de cinema que fecham em voos rápidos (`--vel`), clarão da travessia (`--flash`) e HUD com capítulo atual e linha do tempo clicável (`--cp`). As variáveis são escritas por `world.ts` no elemento raiz.

### Partículas (`galaxy.ts`)

Uma única nuvem de pontos (9.500 no desktop, 3.800 no mobile). Cada posição é calculada no vertex shader a partir de poucos uniforms, então o custo de CPU é constante:

1. `u_h` e `u_g`: o disco espiral do hero vai para o buraco negro e é engolido partícula por partícula. O buraco puxa sozinho enquanto está na tela; clicar acelera.
2. `u_e`: o buraco devolve as partículas como esporos, por trajetórias curvas, até preencher o volume que a câmera percorre.
3. `u_z`: elas voam e preenchem um Z 3D (glifo do wordmark em Space Grotesk), de baixo para cima.
4. `u_f`: quando o rodapé sobe, o Z inteiro voa para cima da primeira letra do wordmark ZNIT.IO (posição medida pelo range de texto da letra e pelas métricas do glifo, `zMetrics` em `glyphs.ts`).
5. `u_l`: as menores desenham o Z do logo do header enquanto a página está no topo; a logo real fica quase transparente nesse momento.

A lente gravitacional e o cursor agem em espaço de tela, depois da projeção. Um clique espalha as partículas a partir das estratégias.

### Buraco negro (`blackhole.ts`)

Dois quads virados para a câmera no mesmo ponto: o horizonte, opaco e gravando profundidade (esconde as partículas que estão atrás dele), e a luz, aditiva e procedural (anel de fótons, disco inclinado com brilho Doppler e a parte de trás do disco lenteada por cima). Ele some pouco antes da câmera atravessá-lo; o clarão cobre a travessia.

### Instrumentos dos capítulos (`inst.ts` e módulos)

Os capítulos 2 a 7 têm um painel com o texto e um console ao vivo à esquerda e, à direita, um instrumento em WebGL que fica no mundo, um pouco atrás do painel (`slots` em `layout.ts`). Tudo é simulado e marcado como simulação.

| Capítulo | Módulo | O que mostra | Controle |
| --- | --- | --- | --- |
| Market making | `mm.ts` | Livro de ofertas no tempo como relevo de calor (preço, tempo, tamanho), preço médio, cotações de compra e venda do bot, faíscas em cada execução, escada do livro atual | Spread cotado: menor executa mais, ganha menos por execução e sofre mais com saltos |
| Arbitragem simples | `arb.ts` | Dois livros (A e B) no mesmo eixo de preço, faixa de custo das taxas, diferença atual, feixes das duas pernas, histórico da diferença em profundidade | Latência: a diferença fecha sozinha, então um bot lento chega tarde |
| Arbitragem triangular | `tri.ts` | USDT, BTC e ETH num triângulo equilátero, um pacote de capital com rastro percorrendo o ciclo, onda de choque e mordida da taxa a cada chegada, aresta de fechamento mais larga com a distorção, anel central que se completa e mostra o resultado | Roda cenários sozinho |
| Modelos adaptativos | `regime.ts` | Leituras de mercado agrupadas em regimes (lateral, tendência, volátil), sonda do estado atual, superfície de decisão, parâmetros do bot | Botão ou clique injeta um choque de volatilidade |
| Simulador | `waterfall.ts` | Cascata 3D do ciclo em bps: as três taxas descem, a distorção sobe e a última coluna é o líquido contra a linha do zero; a conta é a mesma de `cycleMath` | Capital, distorção e taxa no console; arrastar o gráfico na vertical muda a distorção |
| Exchanges | `globe.ts` | Globo de pontos (continentes por polígonos aproximados), cinco exchanges, núcleo Znit em órbita, arcos de ordens por estratégia. Posições ilustrativas | Arrastar gira o globo; clicar numa exchange (no globo ou na lista) vira o globo para ela; filtro por estratégia |

Cada instrumento implementa `Instrument` (`inst.ts`): `update(dt, time, act, camera)`, onde `act` (0 a 1) é a proximidade da câmera, e opcionalmente `set`, `drag`, `tap` e `hover`. Em `world.ts`, um controle do painel chama `world.setParam(capítulo, chave, valor)`, e algumas vezes por segundo `onReadout` entrega ao `Cinema.tsx` os números do instrumento atual. Arrastar inclina os instrumentos, que voltam sozinhos (o globo gira em vez disso). Fora do alcance da câmera eles não simulam nem desenham. O renderizador roda sem MSAA, então linhas e anéis usam `ribbon()` e `sdfRing()` de `inst.ts`, que suavizam a borda no shader; `THREE.Line` de 1 px fica serrilhado.

Para trocar o instrumento de um capítulo: crie o módulo com a interface `Instrument`, registre-o em `inst` e o ângulo em `TILT` de `world.ts`, e o console no painel correspondente de `Cinema.tsx`. Palavras para o leitor ficam no DOM; em 3D, só números e tickers.

### Velas, estrelas, túnel e núcleo (`props.ts`)

- Velas: `InstancedMesh` de corpos e pavios em colunas que descem lentamente, todo o movimento no vertex shader.
- Estrelas: casca distante e estática, para dar referência de movimento.
- Túnel de esporos: segmentos ao redor da câmera, esticados na direção do movimento, visíveis na travessia e em voos rápidos.
- Núcleo do anel: icosaedro e octaedro em wireframe girando; arrastar no anel acelera o giro.

## Versão mobile

No mobile (`max-width: 900px`) o filme é o mesmo, com menos partículas e velas e DPR menor:

- O hero fica em uma tela: título, descrição, botão, um gráfico menor e os números em 2 x 2 (as linhas de boot e a faixa de spreads somem).
- O buraco negro fica centralizado e mais baixo; as estratégias mostram a cena acima do texto; as etapas do processo e os motivos mostram só os títulos.
- Painéis que não cabem na tela rolam por dentro.
- O toque não move a câmera com o ponteiro nem arrasta objetos; toques alimentam o buraco negro e espalham as partículas. Redimensionamentos só de altura (barra de URL) são ignorados.

## Sistema de design

Tokens (em `landing.css`, `:root`):

| Token | Valor | Uso |
| --- | --- | --- |
| `--zn-cy` | `#22e6ff` | ciano, destaque principal e bids |
| `--zn-mg` | `#ff3ccf` | magenta, vendas e asks |
| `--zn-vi` | `#8b5cf6` | violeta, malha e curvas |
| `--zn-lm` | `#b6ff3b` | lima, lucro, estado ativo |
| `--zn-ink`, `--zn-dim` | `#eef0ff`, `#a9a6c6` | texto principal e secundário |
| fundo | `#06040d` | base escura |

Blocos que se repetem:

- **`.zn-panel`**: painel chanfrado. O anel de 1 px é o próprio fundo do elemento e o preenchimento escuro está no `::before`. Classes irmãs: `.hud` (cantos), `.beam` (luz que percorre a borda via `@property --a`/`--o` e `conic-gradient`).
- **`.cp`** (`cinema.css`): o conteúdo de um capítulo, do tamanho da tela, com espaço para o header em cima e o HUD embaixo.
- **`Scramble` e `Counter`** (`fx.tsx`): texto que se decifra e números que contam ao aparecer.
- **`.mani-k`**: rótulo verde em mono com traço e ponto (usado como chamada de cada capítulo).
- Tipografia: títulos em Space Grotesk, dados em JetBrains Mono com `letter-spacing` aberto.
- Para japonês e chinês há ajustes específicos (`:lang(ja)`, `:lang(zh)`) em `landing.css`.

## Animação e performance

Padrões que valem para qualquer efeito novo:

- **Um só loop** de `requestAnimationFrame` em `world.ts`, parado com a aba oculta. Nada de `getBoundingClientRect` por quadro: medidas só no `resize`.
- **Tudo no shader ou em instancing**: partículas, velas, túnel e buraco negro não têm custo de CPU por elemento. Nenhuma alocação por quadro.
- **Escritas mínimas no DOM**: opacidade, `is-here`, `inert` e variáveis CSS só são escritas quando mudam.
- **DPR do WebGL limitado** a 1,5 (1,25 no mobile).
- **Instrumentos só perto da câmera**: simulam e desenham apenas a menos de um capítulo e pouco de distância; os números do console são lidos 5 vezes por segundo. Animações CSS de painéis que não são o atual ficam pausadas.
- **Movimento reduzido**: sem voo, sem mola, sem clarão nem faixas; a câmera troca de capítulo direto e cada mudança desenha um único quadro.
- **Sem WebGL**: a camada CSS3D funciona sozinha (não depende de WebGL) e o fundo fica no gradiente do palco.
- O bundle inclui three.js (cerca de 150 kB gzip). Avalie desempenho em GPU real; renderização por software (headless) é muito lenta.

### Fundo das outras páginas (`CyberBackground.tsx`)

Fora da landing (por exemplo `/dashboard-selector`) continua o fundo de malha 2D: poço gravitacional sob o cursor, feixe de varredura e ticks subindo. Ele tem cópia no `tbot-dashboard`.

### Cometa nos painéis (`lib/lens.ts`)

Ao ficar com o mouse dentro de um `.zn-panel` por 1 s (`DWELL`), um cometa passa a acompanhar o cursor (com inércia). Passadas rápidas sobre os cards não disparam nada, e a rolagem da página (`SCROLL_QUIET`) também não. Atravessar uma camada provoca uma explosão no ponto de cruzamento. Ao sair do card, o cometa se solta com o impulso e voa até sumir da tela, em um canvas fixo (`.lens-fly`). `lens.ts` e `wells.ts` existem também no `tbot-dashboard`, mantenha as cópias iguais.

## Internacionalização

Idiomas: `en-US`, `en-GB`, `pt-BR`, `es-ES`, `fr-FR`, `de-DE`, `zh-CN`, `ja-JP`.

- **Textos**: `src/i18n/translations.ts`, um objeto por idioma com a mesma forma. Use `t('landing.hero.title')` do `useLanguage()`. Chave ausente cai em `en-US`.
- **URLs**: uma rota por idioma, definida em `src/i18n/locales.ts` (`/`, `/en-gb/`, `/pt-br/`, `/es/`, `/fr/`, `/de/`, `/zh/`, `/ja/`). Nas rotas da landing o idioma vem da URL; fora delas vale a preferência salva em `localStorage` (`preferred-language`).
- O `<html lang>`, o título e as meta tags são atualizados em runtime pelo `LanguageContext`.
- **Todo texto visível novo precisa de chave nos 8 idiomas**, inclusive rótulos dentro de canvas (as cenas usam `L('chave')` com o prefixo `landing.diagrams.`). Siglas e nomes de marca (BTC/USDT, Binance, OKX) não se traduzem.
- `translations.ts` é um objeto literal grande. Para alterações em lote, o jeito mais seguro foi transpilar o arquivo com `typescript` num script Node, alterar o objeto e gravar de volta com `JSON.stringify`.

## SEO

Páginas com JavaScript desligado e rastreadores precisam do conteúdo real, por isso o build gera HTML por idioma:

- `scripts/seo.cjs` (rodado após `craco build`) escreve `build/<idioma>/index.html` com o texto da página, `<title>`, descrição, canonical, `hreflang`, Open Graph, JSON-LD e um snapshot oculto do hero (visível só com `<noscript>`), e também o `robots.txt`.
- O `sitemap.xml` vem do `sitemap-webpack-plugin`, configurado em `craco.config.js` (somente em produção), com `hreflang` entre os idiomas.
- `netlify.toml` envia `X-Robots-Tag: noindex, nofollow` para `/dashboard-selector*`.
- `public/og-image.png` é a imagem de compartilhamento.
- Os `<script>` do rrweb em `public/index.html` estão marcados como "não editar nem remover". Não mexa.

## Rotas, login e dashboard

- Rotas: as 8 rotas de idioma renderizam `Cinema` (`components/cinema/Cinema.tsx`), mais `/dashboard-selector` (área de conta, fora da indexação).
- O botão de login abre um menu na navegação (`App.tsx`) que autentica no Cognito. A criação de conta está comentada.
- `DashboardSelector.tsx` leva o usuário aos aplicativos internos passando o token. Detalhes do fluxo local (cada app em uma porta, `localStorage` isolado por origem) em `LOCAL_ENVIRONMENT_FLOW.md`, e da infraestrutura de autenticação em `COGNITO_AUTH_IMPLEMENTATION.md`.
- `../tbot-dashboard` é o painel do portfólio, com o mesmo visual. Compartilha cópias de `CyberBackground.tsx` e `lib/lens.ts`.

## Receitas

### Mudar um texto

Edite a chave em `src/i18n/translations.ts`, em todos os idiomas. O texto no HTML pré-renderizado também vem desse arquivo.

### Adicionar uma estratégia ou trocar o instrumento de uma delas

1. Texto: `landing.strategies.items` (título, descrição, tags) nos 8 idiomas; rótulos do console em `landing.lab`.
2. Instrumento: veja "Instrumentos dos capítulos" acima.
3. O anel tem quatro posições: para mudar a quantidade, ajuste `STOPS`, `RING_LAST`, o laço do anel e `slots` em `layout.ts`.

### Adicionar uma seção

1. Inclua o id em `STOPS` (`cinema/layout.ts`) e a posição da câmera para ele em `makeLayout` (um `look` e uma orientação). Se for aparecer no menu, inclua também em `NAV_SECTIONS` de `App.tsx`.
2. Acrescente o painel na lista `panels` de `Cinema.tsx`, na mesma posição, e o rótulo em `labels`. Estilos em `cinema.css`, com um bloco para `max-width: 900px`; o painel precisa caber em uma tela.
3. Textos nos 8 idiomas. Se a seção deve ser indexada, inclua o texto no snapshot de `scripts/seo.cjs`.

### Adicionar um idioma

1. `LangCode`, `LANG_PATH` e `HREFLANG` em `src/i18n/locales.ts`.
2. Um novo objeto em `translations.ts` com todas as chaves.
3. `NAMES` e `OG_LOCALE` em `scripts/seo.cjs`, e a bandeira e o nome na lista `getAvailableLanguages` de `src/i18n/LanguageContext.tsx`.
4. Se a escrita não usa espaços (como japonês e chinês), confira o manifesto em `Cinema.tsx`: ele segmenta por palavra com `Intl.Segmenter` quando o texto tem poucos espaços.

## Testar visualmente

Não há testes automatizados de interface. O fluxo usado no projeto é um script Playwright que sobe o dev server, rola até a seção e tira capturas. Exemplo mínimo:

```js
// shot.cjs: CHR=<caminho do headless_shell> node shot.cjs
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHR });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await p.goto('http://localhost:3111/');
  await p.waitForTimeout(4000);
  // cada capítulo ocupa uma tela do trilho: role até ele e espere a câmera chegar
  await p.evaluate(() => scrollTo(0, document.getElementById('strategies').offsetTop));
  await p.waitForTimeout(3000);
  await p.screenshot({ path: 'strategies.png' });
  await b.close();
})();
```

```bash
BROWSER=none PORT=3111 yarn start          # em um terminal
node shot.cjs                              # em outro
pkill -f craco                             # ao terminar, não deixe o servidor rodando
```

Dicas: o WebGL precisa do Chromium completo (o `headless_shell` não tem WebGL; use `--use-angle=swiftshader`, que é lento). Mate sempre o servidor anterior (um bundle antigo na mesma porta engana), espere "compiled successfully" e use `deviceScaleFactor: 2` para ver texto pequeno de canvas. As imagens em `docs/screenshots/` foram geradas assim, com `type: 'jpeg'`, e mostram a versão anterior da landing.

## Convenções e cuidados

- Rode `npx tsc --noEmit -p .` antes de subir alterações. Um erro de lint do CRA (por exemplo regra de ESLint inexistente em comentário) também derruba o dev server com tela de erro.
- Todo efeito visual precisa de versão para `prefers-reduced-motion` e não pode causar rolagem horizontal no mobile.
- Na landing, o overlay de erros do dev server ignora o aviso "ResizeObserver loop" (`craco.config.js`): os canvases dos painéis mudam de tamanho quando aparecem, e o navegador emite esse aviso inofensivo.
- Evite criar gradientes ou objetos por quadro em loops de animação, principalmente em canvas que rodam no mobile.
- Não use `!important` para vencer especificidade em `.zn-panel`. Os estilos do painel dependem de `::before` e `::after`, e `.zn-panel.tone-*` já resolve variações de cor.
- Texto novo sem chave nos 8 idiomas vai aparecer em inglês nos demais. Evite.
- Não edite nem remova os scripts do rrweb em `public/index.html`.
- O desvio de autenticação de desenvolvimento do dashboard (`../tbot-dashboard/src/AuthGuard.tsx`) e a pasta `build/` versionada de lá são do time do dashboard, não alterar daqui.
- `lib/lens.ts` e `CyberBackground.tsx` têm cópia no dashboard. Mudou em um, avalie copiar para o outro.

## Deploy

Netlify: `npm run build` publica `build/`. Só as rotas de cliente do app (`/dashboard-selector` e `/callback`) caem no `index.html`; os idiomas são arquivos pré-renderizados e qualquer outro caminho responde 404 de verdade com `public/404.html`. Isso evita que URLs antigas (por exemplo `/rankings`) sigam respondendo 200 e ocupando o índice do Google. Se criar uma nova rota de cliente, adicione uma regra para ela em `netlify.toml`. Confirme em produção que `/robots.txt` e `/sitemap.xml` respondem e que cada rota de idioma abre com o texto no HTML (visualizar código-fonte). O endereço do site vem de `SITE_URL`.

## Documentos relacionados

- `LOCAL_ENVIRONMENT_FLOW.md`: como o login passa entre as aplicações no ambiente local.
- `COGNITO_AUTH_IMPLEMENTATION.md`: autenticação Cognito, restrição de domínio e infraestrutura.
