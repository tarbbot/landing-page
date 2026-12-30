# Playground de backtest, plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** executado. Plano escrito depois da entrega, para registro; as caixas marcadas apontam o commit de cada tarefa.

**Goal:** página `/playground` com dados reais de três exchanges, um bot simulado no navegador e um relatório no final.

**Architecture:** rota lazy com seu próprio chunk. `market.ts` cuida dos dados (ccxt REST e websocket), `engine.ts` simula um candle por passo e `Playground.tsx` repete a simulação na velocidade escolhida, desenhando em `Chart.tsx` e fechando em `Report.tsx`.

**Tech Stack:** React 19, CRA com craco, TypeScript, ccxt 4.5.98, lightweight-charts 5.4.0, Netlify.

**Spec:** `docs/superpowers/specs/2026-12-21-playground-design.md`

## Global Constraints

- O projeto não tem testes automatizados. A verificação de cada tarefa é `npx tsc --noEmit -p .`, `CI=true npm run build` e uma checagem no navegador.
- Visual com os tokens `--zs-*` de `site.css`: acento `#36e0ee`, alta `#3ddc97`, baixa `#f0616d`; fontes Space Grotesk e JetBrains Mono.
- Textos nos 8 idiomas; `en-GB` usa o texto `en-US`.
- Nenhuma credencial, nenhuma ordem real.
- Commits em nome de luisaugustomelo@gmail.com, sem linhas de coautoria do Claude.

## Review Focus

- Exchange fora do ar ou websocket caindo: a página deve reconectar sozinha e mostrar "Reconectando", sem travar o gráfico.
- Exchange sem CORS (Bitfinex): em produção, tudo passa por `/xapi/bitfinex`; se a regra do Netlify faltar, os candles não carregam.
- Janela sem execuções: o relatório deve dizer que o bot não operou, sem dividir por zero.
- Troca de par ou de exchange no meio do carregamento: o resultado antigo não pode sobrescrever o novo.
- Celular (390 px): sem rolagem horizontal, botões de janela compactos.

---

### Task 1: Build com ccxt no navegador

**Files:**
- Modify: `package.json`, `craco.config.js`
- Create: `src/types/ccxt-src.d.ts`, `src/components/playground/ccxt.ts`

**Interfaces:**
- Produces: `CLASSES = { binance, bitfinex, coinbase }` em `ccxt.ts`

- [x] **Step 1:** adicionar `ccxt@^4.5.98` e `lightweight-charts@^5.4.0`.
- [x] **Step 2:** em `craco.config.js`, alias `ccxt-src`, remoção do ModuleScopePlugin, `resolve.fallback.crypto = false`, alias `'protobufjs/minimal.js': false` e `ignoreWarnings` para "Critical dependency" em `node_modules/ccxt`.
- [x] **Step 3:** verificar com `CI=true npm run build`. Esperado: "Compiled successfully" e um chunk separado para o ccxt.

Commit: `35bae93` (entregue junto com as tarefas 2 a 6).

### Task 2: Dados de mercado

**Files:**
- Create: `src/components/playground/market.ts`
- Modify: `netlify.toml`
- Create: `src/setupProxy.js`

**Interfaces:**
- Produces: `VENUES`, `ASSETS`, `WINDOWS` (6h a 30d, com candle de 1m a 6h), `fetchCandles(id, symbol, win)`, `fetchTicker(id, symbol)`, `watchLive(id, symbol, handlers): { stop() }`, `foldTrades(last, trades, tfSec)`.

- [x] **Step 1:** `exchange(id)` cria e guarda a instância; a Bitfinex usa `origin + '/xapi/bitfinex'` como URL pública.
- [x] **Step 2:** `fetchCandles` busca em páginas (1000 na Binance e na Bitfinex, 300 na Coinbase) e inclui 120 candles de aquecimento.
- [x] **Step 3:** `watchLive` roda laços separados para negócios, ticker e livro; o livro passa a "off" depois de 3 falhas.
- [x] **Step 4:** regra `/xapi/bitfinex/*` para `https://api-pub.bitfinex.com/:splat` no `netlify.toml` e o mesmo repasse no `setupProxy.js`.
- [x] **Step 5:** verificar no navegador as três exchanges. Esperado: candles e preço ao vivo; Coinbase com o aviso do livro.

### Task 3: Motor de backtest

**Files:**
- Create: `src/components/playground/engine.ts`

**Interfaces:**
- Produces: `STRATEGIES`, `defaults()`, `class Backtest { step(); snapshot(); result() }`, com `result()` trazendo `ret, hold, maxDd, fills, rounds, winRate, fees, exposure, profitFactor, best, worst, curve, holdCurve, drawdown, trades`.

- [x] **Step 1:** parâmetros padrão: mm (spread 30 bps, tamanho 10%, estoque máximo 60%), grid (amplitude 4%, 12 níveis), meanrev (período 20, desvio 2, tamanho 50%, stop 3%), trend (rápida 9, lenta 26, tamanho 90%).
- [x] **Step 2:** execução no preço pedido quando o candle alcança; taxa em toda execução; grid com custo por nível (`gridLot[j]`).
- [x] **Step 3:** checagem com candles sintéticos em seno. Esperado: patrimônio fecha em todas as estratégias, nenhuma venda de grid com perda e caixa nunca negativo. Resultado registrado: mm +5,80%, grid +3,80%, meanrev -16,23%, trend +47,08%.

### Task 4: Gráfico de preço e relatório

**Files:**
- Create: `src/components/playground/Chart.tsx`, `src/components/playground/Report.tsx`

**Interfaces:**
- Produces: `PriceChart` com `setCandles(c, digits)`, `update(c)`, `setMarks(Mark[])`, `setZone(from, to)`, `focus(from, to)`; `Report` com `{ r, copy, locale, quote, asset, digits }`.

- [x] **Step 1:** faixa simulada numa série de área em escala oculta, com `autoscaleInfoProvider` de 0 a 1 para ocupar a altura toda.
- [x] **Step 2:** marcas: compra com seta para cima em verde, venda com seta para baixo em vermelho, início e fim em ciano.
- [x] **Step 3:** relatório com 8 indicadores, curva da estratégia contra comprar e manter e drawdown num painel de 90 px.
- [x] **Step 4:** verificar uma simulação a 10x e em Máx. Esperado: faixa, marcas, decisões e relatório no final.

### Task 5: Página, rota e textos

**Files:**
- Create: `src/components/playground/Playground.tsx`, `copy.ts`, `playground.css`
- Modify: `src/App.tsx`

- [x] **Step 1:** rota `/playground` com `React.lazy` e `Suspense`; link "Playground" no menu do desktop e do celular.
- [x] **Step 2:** replay com `requestAnimationFrame`: 2 candles por segundo em 1x, até 400 por quadro, pintura a cada 90 ms; configuração travada enquanto roda.
- [x] **Step 3:** layout em três, duas e uma coluna (1180 px e 760 px).
- [x] **Step 4:** verificar a 390 px. Esperado: sem rolagem horizontal.

### Task 6: Chamada na landing, menu e idiomas

**Files:**
- Modify: `src/components/site/Site.tsx`, `src/components/site/copy.ts`, `src/components/site/site.css`, `src/App.tsx`, `src/components/playground/copy.ts`

- [x] **Step 1:** seção `zs-play` depois das estratégias, com mini gráfico animado, e link `zs-try` em cada estratégia aberta.
- [x] **Step 2:** menu completo no playground; `goSection()` navega para `${home}#${id}` fora da landing.
- [x] **Step 3:** textos em espanhol, francês, alemão, chinês e japonês.
- [x] **Step 4:** verificar a volta do playground para `/zh/#technology`. Esperado: landing em chinês, parada na seção.

Commit da entrega: `35bae93`, PR #7, merge `3ce61e4`.

### Task 7: Ajustes depois da entrega

- [x] **Logo ciano em toda página:** `.nav-logo` com `#36e0ee` em `App.css`. Commit `be19b60`, PR #8.
- [x] **Título numa linha:** `max-width: none`, coluna `1.5fr`, fonte até 44 px e títulos mais curtos. Verificado em 1440, 1280 e 1024 px. Commit `71244e1`, PR #9.
- [x] **Gráfico preso aos candles:** `fixLeftEdge` e `fixRightEdge` nos dois gráficos; eixo de preço sem arraste e sem reset por clique duplo; `vertTouchDrag: false`. Commits `8ca7056` e `8203fd1`, PR #10.
- [x] **Livro com metades iguais:** `.pg-side` com `flex: 1 1 0`; painéis com 420 px no desktop e 430 px no celular. Verificado: 10 linhas de cada lado. Commit `de4b9b8`, PR #11.
- [x] **Skeletons:** ver `docs/superpowers/plans/2026-12-23-loading-skeletons.md`. PR #12.
