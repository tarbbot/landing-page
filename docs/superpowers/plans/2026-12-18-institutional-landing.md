# Landing institucional, plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** executado. Plano escrito depois da entrega, para registro.

**Goal:** trocar a landing cinematográfica por uma página institucional de scroll nativo, mantendo os instrumentos 3D.

**Architecture:** seções em DOM normal em `src/components/site/`, cada instrumento num palco WebGL próprio (`Stage.tsx`), uma camada fixa de esporos (`Spores.tsx`) atrás das seções e dado real de mercado (`Spreads.tsx`).

**Tech Stack:** React 19, three.js, CSS com tokens `--zs-*`.

**Spec:** `docs/superpowers/specs/2026-12-18-institutional-landing-design.md`

## Global Constraints

- Um acento de cor, `#36E0EE`; verde e vermelho só em dados.
- Space Grotesk e JetBrains Mono.
- No máximo dois contextos WebGL de palco.
- 8 idiomas.
- Sem testes automatizados: verificação com `tsc` e build.

## Review Focus

- API da Binance fora do ar: a faixa de mercado some, sem cair para dados simulados.
- Sem WebGL: o palco não aparece e o console continua.
- `prefers-reduced-motion`: desenhos parados, trilho cheio, sem decodificação.

---

### Task 1: Paleta dos instrumentos

**Files:** `src/components/cinema/{arb.ts,inst.ts,mm.ts,regime.ts,tri.ts,waterfall.ts}`

- [x] Paleta neutra com um acento ciano. Commit `1e04c6e`.

### Task 2: Página institucional

**Files:** `src/components/site/{Site.tsx,Spores.tsx,Spreads.tsx,Stage.tsx,copy.ts,site.css}`, `src/App.tsx`, `scripts/seo.cjs`

- [x] Hero, faixa de mercado ao vivo, números, estratégias com palco 3D, tecnologia, segurança, exchanges e faixa final. Commit `0af5fa9`.

### Task 3: Rodapé

**Files:** `src/components/Footer.tsx`

- [x] Wordmark ZNIT.IO e avisos legais. Commit `ede9f86`.
- [x] Z do rodapé preenchido num ritmo limitado, para o voo aparecer mesmo com scroll rápido. Commit `2cbbd90`.

### Task 4: Revisões

**Files:** `src/components/site/{Decode.tsx,Motif.tsx,Panels.tsx,Site.tsx,copy.ts,site.css}`, `src/components/cinema/tri.ts`, `src/components/site/Stage.tsx`

- [x] Arbitragem triangular maior, rótulos ao lado dos ativos. Commit `227f454`.
- [x] Desenhos de pontos nos cards de tecnologia, cartão de chave de API e trilho na segurança. Commit `60fe0ff`.

Entrega: PR #2, merge `9b29b7e`.
