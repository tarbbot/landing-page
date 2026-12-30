# Skeletons de carregamento, especificação

Data: 2026-12-23. Branch: `feat/skeletons` (PR #12). Status: entregue na `main`.

Documento escrito depois da entrega, para registrar as decisões.

## Intenção

Na landing e no playground, vários valores chegam depois da página: cotações, candles, livro e negócios. Enquanto isso apareciam traços, um texto de "carregando" ou espaço em branco, o que lembrava erro. O pedido foi um efeito de skeleton em todo lugar onde se espera dado.

## Objetivos

- Uma barra com brilho no lugar de cada valor ainda não carregado, no tamanho aproximado do valor.
- Pontos cobertos:
  - landing, faixa "Mercado ao vivo": preço, variação e spread;
  - playground, enquanto o código da página carrega: contorno com cabeçalho, barra de mercado e painéis;
  - playground, preço e estatísticas de 24h;
  - playground, gráfico: candles fantasmas;
  - playground, livro de ofertas: 10 linhas de venda, a linha do meio e 10 de compra;
  - playground, aba Negócios: 20 linhas até chegar o primeiro negócio.
- Leitores de tela continuam ouvindo o texto de carregamento.
- Com `prefers-reduced-motion`, a barra fica parada.

## Não objetivos

- Valores que não estão carregando continuam com "—", por exemplo a carteira antes da primeira simulação.
- Sem skeleton para o relatório: ele é calculado na hora, sem espera.

## Arquitetura

- `src/components/site/site.css`: classe `.zs-skel`, animação `zs-skel`, classe `.zs-sr` (texto só para leitor de tela) e `.zs-pg-fallback` (contorno da página). Fica no CSS da landing, que está no bundle principal, para o fallback do playground poder usá-la antes do chunk carregar.
- `src/components/site/Spreads.tsx`: barras no lugar de preço, variação e spread enquanto não há linhas.
- `src/App.tsx`: fallback do `Suspense` da rota `/playground`.
- `src/components/playground/Playground.tsx`: componente `Skel`, listas `SKEL_ROWS` e `SKEL_CANDLES`, e os skeletons da barra de mercado, do gráfico, do livro e da aba de negócios.
- `src/components/playground/playground.css`: `.pg-chart-skel`.

## Decisões

| Data | Decisão | Motivo | Alternativa descartada |
|---|---|---|---|
| 2026-12-23 | Skeleton em vez de spinner | Mostra o formato do que vai chegar e não salta o layout | Spinner central |
| 2026-12-23 | Uma classe só, no CSS da landing | Serve à landing, ao fallback do playground e ao playground | Uma classe por página |
| 2026-12-23 | Gráfico com candles fantasmas num caminho de seno | Dá a ideia de gráfico sem sugerir um preço real | Retângulo cinza |
| 2026-12-23 | Texto de carregamento oculto com `role="status"` | Mantém o anúncio para leitores de tela | Remover o texto |

## Verificação registrada

- Skeletons apareceram e deram lugar aos dados na landing e no playground.
- O fallback da rota foi conferido inserindo a marcação na página. No uso normal ele some rápido demais para observar, com o chunk em cache.
- `tsc --noEmit` e `CI=true` build passaram.
