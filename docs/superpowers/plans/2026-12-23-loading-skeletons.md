# Skeletons de carregamento, plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** executado. Plano escrito depois da entrega, para registro.

**Goal:** mostrar uma barra com brilho no lugar de todo valor que ainda está carregando.

**Architecture:** uma classe CSS compartilhada (`.zs-skel`) no CSS da landing, usada pela faixa de mercado, pelo fallback da rota do playground e pelos painéis do playground.

**Tech Stack:** React 19, CSS.

**Spec:** `docs/superpowers/specs/2026-12-23-loading-skeletons-design.md`

## Global Constraints

- Sem testes automatizados: verificação com `npx tsc --noEmit -p .`, `CI=true npm run build` e checagem no navegador.
- Cores: `--zs-bg3` com brilho `#20262c`.
- `prefers-reduced-motion`: sem animação.

## Review Focus

- Websocket que nunca conecta: o gráfico mostra o erro com "Tentar de novo", mas os skeletons do preço, do livro e dos negócios ficam na tela sem tempo limite (pendência aberta).
- Coinbase sem livro: deve aparecer o aviso, não o skeleton.
- Troca de par: o skeleton volta enquanto os novos candles carregam.
- Leitor de tela: o texto de carregamento é anunciado uma vez.

---

### Task 1: Classe compartilhada e faixa de mercado da landing

**Files:**
- Modify: `src/components/site/site.css`, `src/components/site/Spreads.tsx`

- [x] **Step 1:** `.zs-skel`, `@keyframes zs-skel` (1,4 s), `.zs-sr` e a regra de movimento reduzido.
- [x] **Step 2:** em `Spreads.tsx`, barras de 9ch (preço), 6ch (variação) e 7ch (spread) enquanto não há dado.
- [x] **Step 3:** verificar na landing. Esperado: 48 barras antes da primeira resposta e nenhuma depois.

### Task 2: Fallback da rota do playground

**Files:**
- Modify: `src/App.tsx`, `src/components/site/site.css`

- [x] **Step 1:** `.zs-pg-fallback` com cabeçalho, barra de 54 px e grade `2fr 340px` de 520 px (uma coluna até 760 px).
- [x] **Step 2:** verificar inserindo a marcação na página. Esperado: contorno alinhado ao layout real.

### Task 3: Skeletons do playground

**Files:**
- Modify: `src/components/playground/Playground.tsx`, `src/components/playground/playground.css`

**Interfaces:**
- Produces: `Skel: React.FC<{ w: string }>`, `SKEL_ROWS: string[]` (10 larguras), `SKEL_CANDLES: [top%, altura%][]` (48 candles).

- [x] **Step 1:** barra de mercado: preço e estatísticas com `Skel` enquanto não há ticker.
- [x] **Step 2:** gráfico: `.pg-chart-skel` com os 48 candles fantasmas e o texto oculto com `role="status"`.
- [x] **Step 3:** livro: as duas metades com `SKEL_ROWS` e a linha do meio; negócios: 20 linhas enquanto a lista está vazia.
- [x] **Step 4:** verificar no navegador. Esperado: skeletons na abertura e dados reais logo depois.
- [x] **Step 5:** commit `d9a7001`, PR #12, merge `9de6b43`.
