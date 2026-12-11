# Landing cinematográfica em 3D, especificação

Data: 2026-12-10. Branch: `feat/cinematic-landing`.

## Intenção

A landing atual é uma página longa: o visitante rola por sete seções empilhadas e os efeitos (galáxia, buraco negro, esporos, Z final) acontecem atrás do conteúdo. O pedido é inverter isso: o visitante fica **dentro de uma cena 3D contínua**, e cada gesto (roda, toque, tecla, clique na linha do tempo) move a câmera para o próximo "plano" do filme. A página não desce; o mundo se move em volta dele.

O que precisa sobreviver, porque o usuário gostou:

1. A órbita da galáxia girando no início.
2. Os efeitos do buraco negro (horizonte, anel de fótons, disco de acreção, partículas sendo engolidas, clique para alimentar).
3. Os "esporos": partículas cuspidas pelo buraco que se espalham pelo espaço.
4. Velas (candles) descendo.
5. O Z da Znit sendo preenchido por partículas no final.

## Objetivos

- Uma única cena WebGL (three.js) e uma única câmera percorrendo um caminho no espaço, do hero ao CTA.
- Cada capítulo é uma **parada** da câmera. Em repouso, o conteúdo do capítulo aparece nítido, 1:1 com a tela, como uma seção normal. Entre paradas, a câmera voa e o conteúdo é visto em perspectiva, de lado, de longe.
- Um gesto = um plano: cada gesto avança exatamente uma parada.
- Interações 3D: câmera reage ao ponteiro (paralaxe), arrastar gira a galáxia, clique alimenta o buraco negro, partículas reagem ao cursor, painéis inclinam com o ponteiro.
- HUD de filme: contador do capítulo, nome do capítulo, linha do tempo clicável com as paradas, dica de navegação.
- Desempenho de produção: tudo animado em shader ou instancing, nenhuma alocação por quadro, pausa com aba oculta, DPR limitado, menos partículas no mobile.

## Não objetivos

- Não reescrever o conteúdo, os textos nem as traduções existentes (só chaves novas para o HUD).
- Não mexer no login, no `DashboardSelector`, nas rotas, no SEO pré-renderizado (`scripts/seo.cjs`) nem nos scripts rrweb.
- Não recriar as cenas de estratégia, o simulador nem as exchanges: elas são reaproveitadas como estão, dentro dos novos painéis.
- Sem áudio.

## Anti-objetivos (falhar mesmo funcionando)

- Texto borrado ou ilegível quando a câmera está parada.
- Prender o usuário: ele precisa conseguir pular para qualquer capítulo (linha do tempo, menu do topo, teclado) e chegar ao rodapé.
- Travamentos (jank) perceptíveis em notebook comum, ou o celular esquentando.
- Perder a navegação por teclado, leitores de tela ou o modo de movimento reduzido.

## Arquitetura

### Trilho de scroll e progresso

- O documento continua rolando de verdade (preserva teclado, barra de rolagem, âncoras, inércia do toque). A `main` da landing tem um **trilho** com uma parada por capítulo, cada uma com `100svh` de altura e o `id` do capítulo (`top`, `manifesto`, `strategies`, ... `start`). Assim `scrollIntoView` do menu do topo continua funcionando sem alteração.
- O palco (`.cine-stage`) é `position: fixed` e ocupa a tela. Ele contém o canvas WebGL e a camada CSS3D.
- Progresso alvo `P* = scrollY / alturaDaParada` (número real entre 0 e N-1). O progresso da câmera `P` segue `P*` com uma mola criticamente amortecida, com velocidade máxima, para que saltos longos (menu) virem um voo de cerca de 1,5 s e não um corte.
- Um gesto (roda, swipe, tecla) avança uma parada, controlado em JavaScript. O `scroll-snap` do CSS foi testado e descartado: ele reencaixava sozinho quando o conteúdo mudava de tamanho.

### Paradas

| # | id | Plano | Conteúdo DOM |
| --- | --- | --- | --- |
| 0 | `top` | Galáxia em espiral girando, câmera de frente, levemente inclinada | título, descrição, botões, números, painel ZNIT.CORE (`HeroBot`) |
| 1 | `manifesto` | Câmera desce até o buraco negro; partículas da galáxia espiralam e são engolidas | manifesto acendendo palavra por palavra, dica de clique |
| 2 a 5 | `strategies`, `strategy-2`, `strategy-3`, `strategy-4` | Após atravessar o horizonte (flash + túnel de esporos), a câmera fica no centro de um anel e gira 90 graus por estratégia; colunas de velas descem entre os painéis | um painel por estratégia (texto + cena existente) |
| 6 | `simulator` | Câmera sobe para um deck e desliza lateralmente | `Simulator` |
| 7 | `venues` | continua o deslize lateral | `Venues` |
| 8 | `process` | Linha de luz em profundidade; etapas acendem ao chegar | 4 etapas |
| 9 | `why` | Cards dispostos em arco, inclinando com o ponteiro | 6 motivos |
| 10 | `start` | Câmera recua; as partículas preenchem um Z 3D gigante | CTA |

Depois da última parada vem o rodapé atual, transparente, rolando por cima do palco; nesse último scroll o Z de partículas pousa sobre o Z do wordmark ZNIT.IO.

### Mundo (three.js)

- **Unidade do mundo = 1 px CSS.** Assim cada painel DOM pode ser um `CSS3DObject` com escala 1, e a distância 1:1 é `D1 = (altura/2) / tan(fov/2)`.
- Cada parada define `look` (ponto do mundo), `yaw`, `pitch` e `dist` (múltiplo de `D1`). A câmera em repouso fica em `look + direção(yaw, pitch) · dist · D1`. O painel da parada fica em `look`, virado para a câmera, do tamanho da tela. Em repouso ele é exatamente uma seção normal.
- Interpolação: posição e alvo da câmera em curva Catmull-Rom sobre as paradas, com pontos extras onde o caminho precisa (passar por dentro do buraco negro entre 1 e 2).
- Paralaxe do ponteiro: desvio pequeno de órbita (no máximo cerca de 1,5 grau) para não borrar o texto.
- Camada CSS3D (`CSS3DRenderer`) acima do canvas WebGL, mesma câmera. Painéis longe da câmera (`|P - i| > 1.2`) ficam `display: none`; só o painel ativo recebe eventos de ponteiro. A opacidade cai com a distância ao capítulo.

Sistemas (cada um em seu módulo, todos com material próprio e custo de CPU constante):

1. **Galáxia/partículas** (`galaxy.ts`): uma nuvem de pontos com estados calculados no vertex shader a partir de uniforms, como hoje: disco espiral 3D girando (hero), espiral até o buraco (manifesto), ejeção em esporos que enchem o volume do caminho (estratégias em diante), voo até o Z 3D (CTA). Cursor puxa com giro; arrastar gira o disco com inércia; clique espalha. Lente gravitacional: perto do buraco, os pontos são deslocados em espaço de tela (`r' = r + Rs²/r`).
2. **Buraco negro** (`blackhole.ts`): quad que sempre encara a câmera, com shader procedural: horizonte, anel de fótons, disco inclinado com brilho Doppler, parte traseira do disco lenteada por cima. Pulsa ao engolir; clique libera uma rajada de partículas.
3. **Velas** (`candles.ts`): `InstancedMesh` de corpos e pavios, ciano (alta) e magenta (baixa), em colunas que descem lentamente em volta do anel das estratégias e, discretas, no fundo do hero.
4. **Túnel de esporos** (`warp.ts`): segmentos de linha esticados pela velocidade da câmera, visíveis só na travessia do horizonte e em voos rápidos.
5. **Estrelas de fundo**: pontos distantes estáticos para dar referência de movimento.

### HUD (camada fixa, DOM)

- Topo esquerdo abaixo do header: `03 / 11`, nome do capítulo.
- Base: linha do tempo com um tique por parada (clicável, com `aria-label`), barra de progresso contínua.
- Dica "role, arraste ou use as setas" que some depois do primeiro movimento.
- Cantos de enquadramento sutis (estética de visor).

### Acessibilidade e fallback

- Todo o conteúdo continua sendo DOM real, com títulos e ordem lógica; painéis fora da tela ficam `aria-hidden` e `inert`.
- `prefers-reduced-motion`: sem voo nem mola; a câmera troca de parada com um fade curto, partículas desenhadas em quadro estático, sem snap obrigatório.
- Sem WebGL: a camada CSS3D funciona sozinha (não depende de WebGL); o fundo fica no gradiente escuro.
- O menu do topo, a trilha lateral (substituída pela linha do tempo) e o evento `znit:section` continuam funcionando.

### Desempenho

- 9.000 partículas no desktop, 3.500 no mobile; DPR do WebGL limitado a 1,5 (1 no mobile).
- Nenhum `getBoundingClientRect` por quadro; medidas em `resize`.
- Loop único de `requestAnimationFrame`, parado com a aba oculta; as cenas em canvas existentes continuam pausando fora da tela (o `IntersectionObserver` delas vê o painel escondido).

## Decisões tomadas pelo construtor (Claude)

- three.js 0.170 imperativo (sem react-three-fiber) para ter controle total do loop e menos dependências.
- `CSS3DRenderer` para o conteúdo, em vez de texturas: mantém texto nítido, seleção, formulários e leitores de tela.
- Scroll nativo do documento, com o passo de um capítulo por gesto feito em JavaScript.
- O `CyberBackground` (malha 2D) e o `GalaxyLayer` antigo deixam de ser renderizados na landing; o `CyberBackground` continua nas outras rotas. Os arquivos antigos (`LandingPage.tsx`, `GalaxyLayer.tsx`) ficam no repositório, sem uso, até o usuário decidir removê-los.
- Textos novos do HUD ganham chaves nos 8 idiomas.

## Fica para o construtor

- Posições exatas, cores finais, curvas de easing e tempos.
- Layout interno de cada painel (reaproveitando os estilos de `landing.css`).

## Revisão: instrumentos 3D nas estratégias, simulador e exchanges (2026-12-11)

As cenas 2D dentro de painéis foram trocadas por instrumentos 3D no próprio mundo, ao lado de um painel com texto e um console ao vivo. Referências: o mapa de calor do livro de ofertas do Bookmap, o globo de pontos com arcos da Stripe e do GitHub, e a ideia de mostrar o mecanismo funcionando em vez de descrevê-lo.

- Market making: cânion de liquidez; o leitor controla o spread e vê execuções, estoque e resultado.
- Arbitragem simples: dois livros frente a frente; o leitor controla a latência e vê capturas e perdas.
- Arbitragem triangular: triângulo USDT, BTC, ETH com pacote de capital e mordidas das taxas, em modo automático.
- Modelos adaptativos: regimes em um espaço de leituras, superfície de decisão e parâmetros; choque de volatilidade sob demanda.
- Simulador: o mesmo triângulo, controlado pelo console ou arrastando.
- Exchanges: globo de pontos com as cinco exchanges, núcleo em órbita e arcos por estratégia; posições ilustrativas.

Tudo simulado e rotulado como simulação. Palavras ficam no DOM (SEO, 8 idiomas, leitores de tela); em 3D só números e tickers. No celular, o instrumento ocupa o topo da tela e o console fica abaixo, sem textos secundários.
