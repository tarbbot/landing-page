# Landing profissional, plano de implementação

> **For agentic workers:** execute com superpowers:executing-plans, tarefa por tarefa.

**Status:** executado em 2026-12-29.

**Goal:** fechar os 18 achados da spec sem mudar a identidade da página.

**Spec:** `docs/superpowers/specs/2026-12-29-landing-pro-design.md`

## Global Constraints

- 8 idiomas em todo texto novo. Nenhum dado inventado.
- `prefers-reduced-motion`: um quadro parado, sem websocket.
- Commits sem atribuição de ferramenta.

## Tasks

- [x] **1. Rotas e SEO.** `locales.ts` (rotas do playground), `LanguageContext.tsx` (head por página), `seo.cjs` (snapshot visível, playground, FAQ, `app.html`), `craco.config.js` (sitemap), `seo.test.cjs`.
- [x] **2. Carregamento.** `lib/auth.ts` (Amplify sob demanda), `Lab.tsx` e `Spores.tsx` em chunks, fontes locais. Conferir o retorno do OAuth antes e depois.
- [x] **3. Hero.** `book.ts` (websocket) e relevo no shader de `Spores.tsx`; palco medido no DOM.
- [x] **4. Dispositivos.** Menu abaixo de 1024 px, painel dentro da estratégia, telas baixas, alvos de toque.
- [x] **5. Acabamento.** Títulos, progresso, card do playground, FAQ, rodapé com idiomas e playground.
- [x] **6. Marca e hospedagem.** Imagem de compartilhamento, manifest, 404, `theme-color`, `netlify.toml`.
- [x] **7. Verificação.** Tipos, build, testes, auditoria nas 7 telas, OAuth, revisão do diff.

## Resultado medido

Mesma máquina, build de produção local, antes e depois:

| Medida | Antes | Depois |
|---|---|---|
| JavaScript principal (gzip) | 357 kB | 177 kB |
| LCP, 390 x 844 | 408 ms | 128 ms |
| LCP, 1440 x 900 | 392 ms | 132 ms |
| Páginas no sitemap | 8 | 16 |
| Largura excedente, 7 telas em inglês e 8 idiomas em 360 e 1024 px | 0 | 0 |

São medidas de laboratório, sem rede lenta: servem para comparar, não como nota do PageSpeed.

## Verificado

- `tsc --noEmit`, build com `CI=true`, `npm run test:seo` (35 testes).
- Login com Google até a troca do código por token, na versão antiga e na nova, com o Cognito simulado. Login real não foi testado.
- HTML inicial e React na mesma posição (até 2 px) em 5 telas e 3 idiomas.
- Movimento reduzido: nenhum websocket. Sem dado de mercado: sem legenda e sem faixa. Sem JavaScript: texto legível.
- Não testado: aparelhos físicos, Safari e Firefox.
