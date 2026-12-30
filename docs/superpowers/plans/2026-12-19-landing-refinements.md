# Refinamentos da landing institucional, plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** executado. Plano escrito depois da entrega, para registro.

**Goal:** ajustes de identidade e de celular na landing institucional.

**Architecture:** mudanças pontuais em `Site.tsx`, `site.css` e nos componentes de efeito (`StatsField.tsx`, `cinema/tri.ts`), mais os arquivos de logo e favicon em `public/`.

**Tech Stack:** React 19, WebGL, CSS.

**Spec:** `docs/superpowers/specs/2026-12-19-landing-refinements-design.md`

## Global Constraints

- Sem testes automatizados: verificação com `npx tsc --noEmit -p .`, `CI=true npx craco build` e checagem no navegador.
- Medições de celular num frame de 390 x 844, em en, pt, es, fr, de, zh e ja.
- `prefers-reduced-motion`: glitch desligado e números já formados.

## Review Focus

- Celular com tela alta (440 x 956): rótulos visíveis sem rolar.
- Toque no letreiro: a animação continua.
- Mudança de layout com um número sem tamanho: os esporos não podem quebrar a página.

---

### Task 1: Glitch, números por esporos e favicon (PR #3)

**Files:**
- Create: `src/components/site/StatsField.tsx`
- Modify: `src/components/site/Site.tsx`, `src/components/site/site.css`, `public/favicon.svg`, `public/favicon-32x32.svg`, `public/favicon.ico`, `public/apple-touch-icon.png`

- [x] **Step 1:** glitch do título a cada 6 s. Commit `ded9ee3`.
- [x] **Step 2:** `StatsField.tsx` desenha os números com esporos; o texto fica oculto para leitores de tela. Commit `ded9ee3`.
- [x] **Step 3:** favicon no ciano. Commit `58371f1`.
- [x] **Step 4:** verificar no desktop com a animação congelada no meio do efeito. Merge `8c22ba8`.

### Task 2: Primeira tela no celular e divisão entre seções (PR #4)

**Files:**
- Modify: `src/components/site/Site.tsx`, `src/components/site/site.css`, `src/components/site/StatsField.tsx`

- [x] **Step 1:** hero e números ocupando a primeira tela; seções com linha e marca ciano. Commit `c39ba63`.
- [x] **Step 2:** esporos pulam um número sem tamanho. Commit `76c3bb8`.
- [x] **Step 3:** paginação por gesto removida, scroll nativo de volta. Commit `3cb4a21`.
- [x] **Step 4:** verificar a 390 x 844 nos 7 idiomas. Esperado: a seção 01 começa abaixo da primeira tela. Merge `e3d8160`.

### Task 3: Rótulos das estatísticas no celular (PR #5)

**Files:**
- Modify: `src/components/site/Site.tsx`

- [x] **Step 1:** células das estatísticas sem a classe de entrada por scroll.
- [x] **Step 2:** verificar a 440 x 956 em pt-BR. Esperado: rótulos visíveis sem rolar. Commit `5d136e7`, merge `4bc3ab3`.

### Task 4: Logos das exchanges (PR #6)

**Files:**
- Create: `public/exchanges/{binance,bitfinex,bybit,coinbase,kraken,kucoin,okx}.svg`
- Modify: `src/components/site/Site.tsx`, `src/components/site/site.css`

- [x] **Step 1:** SVGs em cinza `#606663`, com o mesmo enquadramento; `<img>` com o nome da exchange no `alt`.
- [x] **Step 2:** verificar os 7 logos no mesmo tamanho visual. Commit `1e737b2`, merge `467b643`.

### Task 5: Correções vistas no uso

**Files:**
- Modify: `src/components/cinema/inst.ts`, `src/components/cinema/tri.ts`, `src/components/site/site.css`

- [x] **Step 1:** texto do centro do triângulo legível e dentro do anel, também no celular. Commit `e3372e6`.
- [x] **Step 2:** pausa dos letreiros só com ponteiro fino. Commit `6ad5fc3`.
