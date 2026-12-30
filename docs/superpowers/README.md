# Specs, planos e decisões

Cada entrega tem uma spec (o quê e por quê) e um plano (como, em tarefas). As specs e os planos marcados como "escrito depois da entrega" foram reconstruídos em 2026-12-23 a partir do histórico do git, dos PRs e das conversas de trabalho, para manter um registro das decisões.

## Documentos

| Entrega | Spec | Plano | PRs |
|---|---|---|---|
| Landing cinematográfica em 3D (substituída) | `specs/2026-12-10-cinematic-landing-design.md` | `plans/2026-12-10-cinematic-landing.md` | #1 |
| Landing institucional | `specs/2026-12-18-institutional-landing-design.md` | `plans/2026-12-18-institutional-landing.md` | #2 |
| Refinamentos da landing | `specs/2026-12-19-landing-refinements-design.md` | `plans/2026-12-19-landing-refinements.md` | #3, #4, #5, #6 e commits diretos |
| SEO | `specs/2026-12-21-seo-design.md` | `plans/2026-12-21-seo.md` | commit direto `ab358c2` |
| Playground de backtest | `specs/2026-12-21-playground-design.md` | `plans/2026-12-21-playground.md` | #7 a #11 |
| Skeletons de carregamento | `specs/2026-12-23-loading-skeletons-design.md` | `plans/2026-12-23-loading-skeletons.md` | #12 |

## Linha do tempo das decisões

- **2026-12-10:** landing como uma cena 3D contínua, com a câmera parando em cada capítulo.
- **2026-12-18:** troca pela landing institucional: scroll nativo, um acento de cor, dado real de mercado, camada de confiança. A versão cinematográfica fica no repositório, fora das rotas.
- **2026-12-18:** simulador desligado (`SHOW_SIMULATOR = false`), guardado para voltar como playground.
- **2026-12-19:** volta do glitch no título e números formados por esporos.
- **2026-12-19:** paginação por gesto no celular testada e revertida; o scroll continua nativo.
- **2026-12-20:** logos das 7 exchanges em cinza único; o número de exchanges passa a vir da lista.
- **2026-12-20:** hover dos letreiros só com ponteiro fino, porque no toque o hover ficava preso.
- **2026-12-21:** lista única de exchanges para a página e o SEO; descrições até 160 caracteres; rrweb com `defer`.
- **2026-12-21:** playground no navegador com ccxt e lightweight-charts, sem backend; Bitfinex por repasse no Netlify.
- **2026-12-21:** fator de lucro no lugar do Sharpe; custo por nível no grid.
- **2026-12-22:** chamada para o playground na landing; menu completo no playground; textos nos 8 idiomas.
- **2026-12-22:** gráfico do playground preso aos candles nos dois eixos.
- **2026-12-23:** livro de ofertas com metades iguais; skeletons onde o dado ainda está chegando.
- **2026-12-23:** `html.zs-page` passa a ter um único dono, a rota (em `App.tsx`). Antes, a landing e o playground punham e tiravam a classe por conta própria; ao voltar do playground, a limpeza dele rodava por último e apagava a classe, e o rodapé opaco escondia o Z de partículas. Foi a mesma causa do logo roxo corrigido no PR #8.

## Pendências abertas

- `theme-color` e `og-image.png` com a paleta antiga.
- SEO do `/playground` (página pré-renderizada e sitemap).
- Schema `Organization`, páginas por estratégia e por exchange, FAQ.
- Estratégias de arbitragem e mais exchanges no playground.
- Testes automatizados (o projeto não tem nenhum).
- Dados do time: números reais, razão social, contato e redes sociais.
