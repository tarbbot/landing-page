# Landing profissional: imersão, dispositivos, SEO e desempenho, especificação

Data: 2026-12-29. Branch: `feat/landing-pro`, sobre `fix/page-class`.

## Intenção

Revisão crítica da landing inteira, para fechar as lacunas de acabamento, deixar a abertura mais imersiva, tratar todos os tamanhos de tela e corrigir o SEO técnico. O pedido foi analisar, propor e aplicar.

## Como foi medido

Build de produção servido localmente, Chrome, 7 telas: 360 x 740, 390 x 844, 844 x 390 (celular deitado), 768 x 1024, 1024 x 768, 1440 x 900 e 2560 x 1440. Em cada uma: captura por seção, largura excedente, alvos de toque, textos pequenos, CLS, LCP e tarefas longas. Também foram lidos os cabeçalhos do site no ar.

## Achados

### Graves

1. **`/playground` pede para não ser indexado.** O `LanguageContext` põe `noindex` em toda rota que não é a landing. A página também sai com título, descrição e canonical da home.
2. **Tablets sem menu.** Entre 768 e 1023 px os links do header somem e o botão de menu também.
3. **Estratégias no celular.** O painel 3D fica acima da lista. Tocar na terceira estratégia muda um painel que está fora da tela.
4. **Texto da página escondido no HTML.** O conteúdo pré-renderizado fica recortado em 1 px até o React montar: a primeira pintura espera o JavaScript, e texto escondido é um sinal ruim para buscadores.

4a. **Login quebrado no celular** (achado na revisão final). Tocar em qualquer campo fechava a janela: o toque contava como clique fora do menu do desktop. Já acontecia na versão no ar. O botão de usuário no celular também não abria nada.

### Médios

5. Metade direita do hero vazia; as partículas parecem poeira uniforme e passam por cima do texto.
6. Celular deitado: os botões do hero ficam fora da primeira tela.
7. Card do playground: as marcas de compra e venda aparecem antes de a linha chegar nelas.
8. Three.js e Amplify no bundle principal (357 kB gzip).
9. Fontes em três famílias vindas do Google, bloqueando a primeira pintura.
10. Imagem de compartilhamento, `theme-color` e página 404 na paleta antiga.
11. Sem cabeçalhos de segurança e sem cache longo para arquivos com hash.
12. Idiomas só acessíveis por menu em JavaScript, sem links reais entre as páginas.

### Leves

13. Alvos de toque pequenos: slider com 2 px, links do rodapé com 18 px, bandeira e login com 34 px.
14. Aviso de marcas colado na linha do letreiro (a margem era anulada por `.zs p`).
15. Célula vazia nos números do console no celular; rótulos de 9,5 e 10 px.
16. Faixa de números rotulada como "Bots ativos" para leitores de tela, e `dd` antes de `dt`.
17. Login sem `autocomplete`; botão de fechar do menu sem nome; página rola atrás do menu aberto.
18. `lang` do documento perde a região (`pt` em vez de `pt-BR`).

## O que muda

- **Hero, livro de ofertas** (o desenho mudou em 2026-12-30: barras com rótulos, ver README)**.** As partículas que saem do Z do logo formam um vale em perspectiva: compras de um lado, vendas do outro, o spread no meio. A forma é o livro público de BTC/USDT da Binance por websocket, uma fatia por segundo, com as antigas indo para o fundo. Ao rolar, o relevo se desfaz e as partículas seguem até o Z do rodapé, como antes.
- **Dado real ou nada:** antes do primeiro dado, ou sem conexão, a forma é neutra e sem legenda. A legenda com par e fonte só aparece com o livro chegando.
- **Títulos de seção** sobem de trás de uma máscara; **progresso de leitura** numa linha no header.
- **Estratégias:** até 980 px, o painel abre dentro da estratégia tocada.
- **Menu** em toda tela abaixo de 1024 px; hero próprio para telas baixas.
- **Perguntas frequentes** nos 8 idiomas, só com afirmações que a página já fazia, com schema `FAQPage`.
- **Playground com uma URL por idioma** (`/playground/`, `/pt-br/playground/`), pré-renderizado, com hreflang, sitemap e schema `WebApplication`.
- **HTML pré-renderizado visível**, com as mesmas classes do hero, trocado pelo React sem salto.
- **Peso:** Three.js e Amplify em chunks próprios; fontes no nosso domínio.
- **Netlify:** cabeçalhos de segurança, cache, e `app.html` (sem conteúdo de SEO, `noindex`) para as rotas da conta.
- **Testes** do resultado de SEO (`npm run test:seo`).

## Decisões

| Decisão | Motivo | Alternativa descartada |
|---|---|---|
| Relevo com o livro real | O produto opera spread; o efeito mostra o produto | Galáxia (já removida em 2026-12-18), vídeo, forma abstrata |
| Compras em ciano e vendas em branco | Verde e vermelho são só para ganho e perda | Livro verde e vermelho |
| Simulador antigo removido de `Site.tsx` | Estava desligado e o playground o substituiu; segue no git | Manter código morto |
| Uma URL de playground por idioma | A página já tem os 8 idiomas; assim cada um é indexável | Uma URL só, em inglês |
| `<details>` nativo no FAQ | Funciona sem JavaScript e o texto fica no HTML | Accordion do Radix |
| Sem nota, avaliação ou preço da plataforma no schema | Não temos esses dados | Schema com dados inventados |

## Fora do escopo

- Fluxo e aparência do login, além da correção do toque no celular e dos atributos de acessibilidade.
- Números da empresa, razão social, contato e redes sociais: dependem do time.
- Scripts rrweb: o comentário no HTML pede para não mexer. O risco está nas pendências do README.
