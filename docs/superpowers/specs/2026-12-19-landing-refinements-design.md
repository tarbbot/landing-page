# Refinamentos da landing institucional, especificação

Data: 2026-12-19 a 2026-12-20. PRs #3, #4, #5 e #6, mais commits diretos na `main`. Status: entregue.

Documento escrito depois da entrega, para registrar as decisões. Continua a spec `2026-12-18-institutional-landing-design.md`.

## Intenção

Com a landing institucional no ar, vieram ajustes de identidade e de uso no celular: trazer de volta efeitos da versão anterior que o time gostava, corrigir a primeira tela no celular, trocar os nomes das exchanges por logos e corrigir problemas vistos no uso real.

## O que mudou

1. **Título do hero com glitch** (PR #3): a cada 6 segundos o título se divide por um instante em fatias deslocadas, em ciano e vermelho.
2. **Números formados por esporos** (PR #3): os números da faixa de estatísticas caem de cima, assentam de baixo para cima e se espalham sob o cursor, como o Z do rodapé. O texto continua na página, invisível, para leitores de tela.
3. **Favicon no ciano novo** (PR #3): `favicon.svg`, `favicon-32x32.svg`, `favicon.ico` e `apple-touch-icon.png`.
4. **Primeira tela no celular** (PR #4): hero e faixa de números ocupam exatamente a primeira tela em todos os idiomas; o título perde o limite de 14 caracteres no celular; botões lado a lado quando cabem; números em 3 + 2.
5. **Divisão entre seções** (PR #4): uma linha e uma marca ciano curta acima do número de cada seção, fundo alternado quase opaco, header quase opaco depois de rolar.
6. **Rótulos das estatísticas no celular** (PR #5): os rótulos da segunda linha só apareciam depois do primeiro scroll em celulares altos. As células saíram da animação de entrada por scroll.
7. **Logos das exchanges** (PR #6): o letreiro troca as siglas pelos logos de 7 exchanges, em cinza `#606663`, num mesmo enquadramento. Kraken e KuCoin entram. O número de exchanges é derivado da lista e passa de 5 para 7.
8. **Texto do centro do triângulo** (commit `e3372e6`): a linha de spread e breakeven fica maior e mais curta (+35 / 30,1 bps), os rótulos encolhem para caber no anel, as reticências viram contador de pernas (1/3, 2/3, 3/3) e no celular o centro mostra só o resultado.
9. **Letreiros no celular** (commit `6ad5fc3`): um toque deixava o `:hover` preso e parava os letreiros. Pausar e clarear no hover só valem para ponteiro fino.

## Decisões

| Data | Decisão | Motivo | Alternativa descartada |
|---|---|---|---|
| 2026-12-19 | Trazer de volta o glitch do título | Efeito da versão anterior que o time gostava | Título estático |
| 2026-12-19 | Números desenhados por esporos, com o texto mantido para leitores de tela | Liga a faixa de números aos esporos da página | Contador animado |
| 2026-12-19 | Paginação por gesto no celular (estilo feed) testada e revertida (`3cb4a21`) | O scroll nativo ficou melhor; a primeira tela foi resolvida pelo layout | Manter a paginação |
| 2026-12-19 | Estatísticas fora da animação de entrada | O observador ignora os 8% de baixo da tela, onde a segunda linha fica no primeiro carregamento | Mudar o `rootMargin` de toda a página |
| 2026-12-20 | Logos em cinza único, redesenhados a partir das marcas oficiais quando não havia SVG fornecido | Letreiro uniforme, sem destaque para uma exchange | Logos coloridos |
| 2026-12-20 | Número de exchanges derivado da lista | Evita número e lista diferentes | Número fixo no texto |
| 2026-12-20 | Hover dos letreiros só com `(hover: hover) and (pointer: fine)` | No toque, o hover ficava preso e parava a animação | Remover a pausa no hover |

## Pendências registradas

- `theme-color` do `public/index.html` (`#06040d`) e `public/og-image.png` ainda usam a paleta antiga.
- Testes num celular de verdade: as medições foram feitas num frame de 390 x 844 e de 440 x 956.
