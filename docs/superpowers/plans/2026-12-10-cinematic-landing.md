# Landing cinematográfica em 3D, plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** executado e depois substituído pela landing institucional (spec de 2026-12-18). O código fica em `src/components/cinema`; parte dele (os instrumentos de `inst.ts`, `tri.ts`, `mm.ts`, `arb.ts` e `regime.ts`) segue em uso nos palcos da landing atual. Plano escrito depois da entrega, para registro.

**Goal:** uma cena WebGL contínua com uma câmera que percorre os capítulos da landing.

**Architecture:** uma cena three.js e uma câmera num caminho; cada capítulo é uma parada; um gesto avança uma parada.

**Tech Stack:** React 19, three.js, CRA com craco.

**Spec:** `docs/superpowers/specs/2026-12-10-cinematic-landing-design.md`

## Global Constraints

- Sem testes automatizados: verificação com `tsc` e build.
- Não mexer no login, no `DashboardSelector`, nas rotas nem no SEO pré-renderizado.

## Review Focus

- Um gesto de trackpad deve avançar exatamente uma parada.
- Aba oculta: a cena pausa.
- Celular: menos partículas e DPR limitado.

---

### Task 1: Cena, câmera e capítulos

**Files:** `src/components/cinema/{Cinema.tsx,blackhole.ts,galaxy.ts,glyphs.ts,layout.ts,props.ts,cinema.css}`, `src/components/LandingPage.tsx`, `src/App.tsx`

- [x] Galáxia, buraco negro, esporos, candles e Z final numa cena só. Commit `0b6d3f8`.

### Task 2: Instrumentos 3D

**Files:** `src/components/cinema/{inst.ts,mm.ts,arb.ts,tri.ts,regime.ts,globe.ts,world.ts}`

- [x] Instrumentos de estratégia, simulador e exchanges. Commit `f328df6`.
- [x] Arbitragem triangular mais suave e cascata no simulador. Commit `82b1e88`.

### Task 3: Ajustes

- [x] Colunas de candles fora do texto do hero. Commit `950823d`.
- [x] Logo de partículas no header. Commit `e6d224c`.
- [x] Um gesto de trackpad move exatamente uma parada. Commit `a3c05f1`, direto na `main` depois do merge do PR #1.

Entrega: PR #1, merge `7f35067`.
