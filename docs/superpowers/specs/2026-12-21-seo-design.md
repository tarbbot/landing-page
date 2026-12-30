# SEO da landing, especificação

Data: 2026-12-21. Commit direto na `main`: `ab358c2`. Status: entregue; parte das sugestões aguarda decisão.

Documento escrito depois da entrega, para registrar as decisões.

## Intenção

Depois da entrada da Kraken e da KuCoin no letreiro (PR #6), os textos, as descrições de SEO e o snapshot pré-renderizado ainda citavam só cinco exchanges. O pedido foi revisar o que precisava mudar para melhorar a indexação e o ranqueamento no Google.

## Situação medida no Search Console (2026-12-21)

- Sitemap `znit.io/sitemap.xml` processado, com 8 páginas (uma por idioma).
- Desempenho: 12 cliques, 207 impressões, CTR de 5,8%, posição média 7,1.
- Busca "znit": 3 cliques, 133 impressões, CTR de 2,3%, posição 6,2.

## O que foi feito

- As 7 exchanges em todos os textos, nas descrições de cada idioma e no snapshot pré-renderizado.
- Uma lista única, `src/components/site/venues.ts`, lida pela página (`Site.tsx`) e pelo `scripts/seo.cjs`, para os dois não se separarem de novo.
- Descrições cortadas para no máximo 160 caracteres.
- Scripts de gravação de sessão (rrweb) com `defer`, para não travar a primeira pintura.
- Um `</a>` solto removido do `public/index.html`.

## Decisões

| Data | Decisão | Motivo | Alternativa descartada |
|---|---|---|---|
| 2026-12-21 | Fonte única de exchanges em `venues.ts` | Página e snapshot ficaram fora de sincronia uma vez | Manter a lista em dois lugares |
| 2026-12-21 | Descrições de até 160 caracteres | O Google corta descrições maiores | Descrições longas |
| 2026-12-21 | rrweb com `defer` | O script bloqueava a primeira pintura | Remover a gravação de sessão |
| 2026-12-21 | Sitemap mantido como está | Já estava processado e com as 8 páginas | Regerar o sitemap |

## Sugestões em aberto (sem decisão)

- Schema `Organization` com `sameAs`, que depende das URLs reais das redes sociais.
- Páginas por estratégia e por exchange, para buscas além de "znit".
- Seção de perguntas frequentes com schema `FAQPage`.
- Página pré-renderizada e entrada no sitemap para `/playground`.
