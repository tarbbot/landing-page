# Playground de backtest, especificação

Data: 2026-12-21. Branch: `feat/playground` (PR #7), com ajustes nos PRs #8 a #12. Status: entregue na `main`.

Documento escrito depois da entrega, para registrar as decisões. As datas das decisões vêm do histórico do git e dos PRs.

## Intenção

A landing explica as estratégias, mas o visitante não tem como ver uma delas funcionando. O pedido foi uma área de playground com cara de tela de exchange, no mesmo visual da landing, onde a pessoa escolhe a exchange e o par, roda um bot sobre dados reais e vê cada decisão no gráfico, com um relatório no final. Tudo no navegador, sem conta e sem enviar ordens.

## Objetivos

- Rota `/playground`, carregada sob demanda, sem pesar no bundle da landing.
- Exchanges Binance, Bitfinex e Coinbase. Ativos BTC, ETH e SOL.
- Dados reais via ccxt, sem credenciais: histórico de candles por REST e atualização ao vivo por websocket (negócios, ticker e livro de ofertas).
- Saldo simulado e taxa por execução configuráveis.
- Quatro estratégias com parâmetros: market making, grid, reversão à média e tendência.
- Replay com seletor de velocidade (1x, 2x, 5x, 10x, 50x e Máx), pausa e parada.
- No gráfico: faixa do período já simulado, marcas de início e fim e uma seta por compra e por venda.
- Relatório no final, com indicadores, curva de patrimônio contra comprar e manter, drawdown e a lista de execuções.
- Textos nos 8 idiomas da landing.

## Não objetivos

- Nenhuma ordem real, nenhuma conta, nenhum backend próprio. A simulação roda só no navegador.
- Nada de margem, alavancagem ou venda a descoberto: o motor é só spot e só comprado.
- Estratégias de arbitragem ficaram de fora: precisam de várias exchanges ou de três pares ao mesmo tempo.
- Sem página pré-renderizada de SEO e sem entrada no sitemap para `/playground` (pendência).

## Estrutura da página

1. Cabeçalho: kicker "Playground", título curto numa linha e uma frase de apoio.
2. Barra de mercado: abas de par, abas de exchange, último preço, indicador de ao vivo e estatísticas de 24h (variação, máxima, mínima e volume).
3. Terminal em grade:
   - gráfico de candles com volume e seletor de janela (6h, 24h, 3d, 7d e 30d);
   - painel do bot: estratégia, parâmetros, saldo, taxa, velocidade, botões de simular, pausar, parar e nova simulação, e a carteira simulada;
   - decisões do bot, em lista;
   - livro de ofertas e negócios, em abas.
4. Relatório, que aparece ao fim da simulação.
5. Aviso de que é só simulação.

Layout: três colunas no desktop (`chart chart bot` / `log book bot`), duas até 1180 px e uma coluna até 760 px.

## Arquitetura

- `src/components/playground/ccxt.ts`: importa só as três classes de exchange (`ccxt-src/pro/{binance,bitfinex,coinbaseexchange}.js`).
- `src/components/playground/market.ts`: exchanges, ativos, janelas, busca de candles paginada, ticker e `watchLive()`, que mantém negócios, ticker e livro por websocket, cada um com sua própria repetição em caso de falha.
- `src/components/playground/engine.ts`: as estratégias, os parâmetros e a classe `Backtest`, que avança um candle por passo para a página poder repetir em qualquer velocidade.
- `src/components/playground/Chart.tsx`: gráfico de preço (lightweight-charts), com faixa simulada, marcas e foco no período.
- `src/components/playground/Report.tsx`: indicadores, curva de patrimônio e tabela de execuções.
- `src/components/playground/Playground.tsx`: a página, o estado e o laço de replay.
- `src/components/playground/copy.ts` e `playground.css`: textos e estilos.
- `src/App.tsx`: rota lazy, link no menu e o menu completo também no playground.
- `craco.config.js`, `netlify.toml` e `src/setupProxy.js`: ajustes de build e o repasse da Bitfinex.

## Regras do motor

- Uma execução acontece no preço que a estratégia pede, quando a faixa do candle alcança esse preço.
- Toda execução paga a taxa configurada (em bps).
- No grid, cada nível guarda o custo do seu próprio lote. A venda de um nível é medida contra esse custo, não contra o custo médio.
- Indicadores do relatório: retorno, retorno de comprar e manter, resultado, drawdown máximo, execuções, ciclos, saídas com ganho, taxas pagas, tempo em posição, fator de lucro, melhor e pior saída.

## Decisões

| Data | Decisão | Motivo | Alternativa descartada |
|---|---|---|---|
| 2026-12-21 | Usar ccxt no navegador, importando só três classes de exchange | Uma API única para três exchanges e chunk de cerca de 222 kB gzip, carregado só no `/playground` | Importar o pacote inteiro (pesado demais) ou escrever um cliente por exchange |
| 2026-12-21 | Alias `ccxt-src` para `node_modules/ccxt/js/src`, sem o ModuleScopePlugin do CRA, `crypto: false` e protobuf desligado | O mapa de exports do ccxt não expõe as classes isoladas; `crypto` só serve para assinar requisições; o protobuf fica atrás de imports nunca usados aqui | Ejetar o CRA |
| 2026-12-21 | Ignorar o aviso "Critical dependency" do ccxt | Com `CI=true`, o aviso derrubaria o build | Corrigir dentro do pacote |
| 2026-12-21 | REST da Bitfinex por `/xapi/bitfinex` (regra no `netlify.toml`; `setupProxy.js` em desenvolvimento) | A API pública da Bitfinex não envia cabeçalhos CORS. Binance, Coinbase, OKX, Kraken e Bybit enviam | Backend próprio |
| 2026-12-21 | Livro da Coinbase mostra aviso de indisponível | O websocket da Coinbase só envia o livro para contas autenticadas | Esconder a Coinbase |
| 2026-12-21 | lightweight-charts 5 para os gráficos, mantendo o logo de atribuição | Leve (cerca de 61 kB), feito para candles; a licença pede a atribuição | Biblioteca genérica de gráficos |
| 2026-12-21 | Fator de lucro no lugar do Sharpe | O Sharpe anualizado dava valores extremos (como -31) em janelas curtas | Sharpe sem anualizar |
| 2026-12-21 | Custo por nível no grid | Com custo médio, vendas de grid lucrativas apareciam como perda | Custo médio |
| 2026-12-21 | Configuração travada durante a simulação | Mudar par, janela ou parâmetro no meio do replay deixaria o resultado sem sentido | Reiniciar sozinho a cada mudança |
| 2026-12-22 | Chamada na landing: card depois das estratégias e link "Testar no playground" em cada estratégia aberta | Só o link no menu passava despercebido | Só o menu |
| 2026-12-22 | Menu completo no playground: seções voltam para a landing já na seção, no idioma atual, e o login aparece | O menu mostrava só "Playground", sem volta | Botão "voltar" isolado |
| 2026-12-22 | Textos do playground nos 8 idiomas | Antes só havia inglês e português | Manter só os dois |
| 2026-12-22 | Logo do header ciano como padrão em `App.css` (PR #8) | O ciano dependia da classe `zs-page`; entre páginas voltava o degradê antigo | Manter a classe nas rotas |
| 2026-12-22 | Título curto e sem o limite de 14 caracteres herdado da landing (PR #9) | Quebrava em duas linhas em todos os idiomas, menos o chinês | Só reduzir a fonte |
| 2026-12-22 | Gráfico preso aos candles nos dois eixos (PR #10) | Arrastar mostrava espaço vazio, dos lados e na vertical | Deixar o arraste livre |
| 2026-12-23 | Livro com metades iguais e altura para 10 linhas de cada lado (PR #11) | O corte embaixo tirava linhas só das compras | Rolagem dentro do livro |
| 2026-12-23 | Skeletons onde o dado ainda está chegando (PR #12, spec própria) | Traços e textos de carregamento pareciam erro | Spinner |
| 2026-12-23 | `html.zs-page` controlado só pela rota, num `useLayoutEffect` em `App.tsx` | Voltando do playground, a limpeza dele rodava depois da landing e apagava a classe; o rodapé ficava opaco e escondia o Z de partículas | Cada página pôr e tirar a classe |

## Acessibilidade e desempenho

- O chunk do playground só carrega na rota; a landing cresceu menos de 1 kB.
- O replay usa `requestAnimationFrame`, com até 400 candles por quadro e pintura a cada 90 ms.
- `prefers-reduced-motion`: sem animações de entrada no playground.
- Os textos de carregamento continuam na página, ocultos, com `role="status"`.

## Pendências

- Página pré-renderizada e entrada no sitemap para `/playground`.
- Estratégias de arbitragem.
- Mais exchanges (OKX, Kraken e Bybit aceitam CORS).
- Testes automatizados do motor: a checagem com candles sintéticos foi feita à parte e não está no repositório.
