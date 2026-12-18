# Landing institucional, especificação

Data: 2026-12-18. Branch: `feat/institutional-landing`. Referência: wintermute.com (home e /algorithmic-trading), analisada em 2026-12-18.

## Intenção

A landing cinematográfica (spec de 2026-12-10) chama atenção, mas não passa confiança: muitas cores e efeitos ao mesmo tempo, scroll travado em 11 paradas, primeira tela com dados simulados e nenhuma camada de confiança (segurança, avisos legais, links reais). A releitura troca espetáculo por clareza, no padrão de empresas de trading institucionais, e mantém o nosso diferencial: os instrumentos 3D interativos de cada estratégia e o simulador.

## O que aprendemos com a Wintermute

- Uma frase de posicionamento, uma linha de apoio, um botão principal.
- Faixa de números logo depois do hero, rótulos pequenos em caixa alta.
- Dado real de mercado na página (cotação ao vivo), nunca dado inventado.
- Linhas de negócio em lista: título, uma frase, miniatura visual, seta.
- Páginas internas em sequência fixa: afirmação, números, pontos de prova, como funciona, CTA.
- Faixa final com três chamadas, cada uma com o motivo ("Contact, to access top crypto liquidity").
- Rodapé com aviso legal completo.
- Sistema visual contido: duas fontes, cinzas neutros, um único acento, títulos com peso 400, seções separadas por tom de fundo, movimento só de ambiente, scroll normal.

## Objetivos

- Página de scroll nativo, sem sequestro de roda, toque ou teclado.
- Um acento de cor (ciano da marca, `#36E0EE`); verde e vermelho só em dados (alta e baixa).
- Duas famílias: Space Grotesk (títulos e texto) e JetBrains Mono (rótulos, números, tickers). Títulos com peso 400 a 500, tracking negativo.
- Dado ao vivo real: spreads do livro público da Binance, com fonte indicada. Se a API não responder, a faixa some (não cai para simulação).
- Instrumentos 3D reaproveitados, cada um num palco próprio, só ativo quando visível.
- Camada de confiança: seção de segurança e controle de risco, aviso de risco e de marcas no rodapé, nenhum link morto.
- 8 idiomas, como hoje.

## Não objetivos

- Não mexer no login, `DashboardSelector`, rotas não-landing, autenticação.
- Não inventar fatos: números, entidade legal, contato e redes sociais só entram quando o time fornecer. Os números atuais (50+ bots, $15M+ por mês, 99.9%) são mantidos como estão; "3+ estratégias" vira 4, que é o que a página mostra.
- Não apagar a versão cinematográfica: `src/components/cinema` fica no repositório, fora das rotas, até o time decidir.

## Estrutura da página

1. Header: marca, links (Estratégias, Tecnologia, Segurança, Simulador, Exchanges), idioma, botão principal "Acessar plataforma" (abre o login existente).
2. Hero: título de posicionamento, linha de apoio, dois botões (Acessar plataforma, Ver estratégias). Fundo: campo de pontos em canvas 2D, discreto, reage de leve ao ponteiro. Na base, a faixa de spreads ao vivo.
3. Números: bots ativos, estratégias, exchanges, volume mensal, uptime.
4. Estratégias: lista de 4 linhas (índice, título, uma frase, seta). A linha ativa abre tags e o console ao vivo; ao lado, um palco 3D com o instrumento da estratégia ativa (market making, arbitragem simples, triangular, modelos adaptativos).
5. Tecnologia: seis pontos de prova, todos derivados de afirmações que a página já fazia.
6. Segurança e risco: custódia na exchange e orientação sobre chaves de API (permissão só de trade, saque desligado, lista de IPs, revogar a qualquer momento); ao lado, as quatro etapas de controle (Escopo, Backtest, Limites, Monitoramento).
7. Simulador: controles e cascata 3D do ciclo triangular, como hoje.
8. Exchanges: grade com as cinco exchanges e as estratégias suportadas; nota de marcas.
9. Faixa final com três chamadas: Acessar plataforma, Testar o simulador, Ver a segurança.
10. Rodapé: marca, colunas de navegação, aviso de risco, nota de marcas, copyright.

## Arquitetura

- `src/components/site/Site.tsx`: a página. Seções em DOM normal, `id` por seção para o menu, evento `znit:section` para o realce do menu (IntersectionObserver).
- `src/components/site/Stage.tsx`: canvas WebGL próprio para um `Instrument` (`cinema/inst.ts`). Câmera de FOV 40 a `D1 = (H/2)/tan(fov/2)`, então 1 unidade = 1 px CSS e `px()` dos shaders segue valendo. Escala = metade do menor lado. Arrastar gira (mola de volta), toque e hover em coordenadas do canvas. Renderiza só com o palco visível e a aba ativa; DPR até 1,5. `onReadout` a cada 200 ms.
- `src/components/site/Field.tsx`: campo de pontos do hero em canvas 2D, pausado fora da tela e estático com `prefers-reduced-motion`.
- `src/components/site/Spreads.tsx`: busca `bookTicker` público (api.binance.com, com data-api.binance.vision de reserva) a cada 5 s, com a aba visível; mostra par, preço médio e spread em bps.
- `src/components/site/copy.ts`: textos novos nos 8 idiomas (o `t()` existente continua servindo login, menu e SEO).
- `src/components/site/site.css`: tokens e estilos, escopo `.zs`.
- `cinema/inst.ts`: paleta trocada para acento, neutro, alta e baixa; as cores fixas dos instrumentos acompanham.
- `nav.css` e `Footer.tsx`: novo visual; rodapé sem os ícones sociais com `href="#"`.
- `scripts/seo.cjs`: snapshot pré-renderizado com a nova estrutura.

## Acessibilidade e desempenho

- Conteúdo todo em DOM, ordem lógica de títulos, palcos 3D com `aria-hidden` e os números equivalentes no console.
- `prefers-reduced-motion`: sem animação de entrada, campo de pontos estático, instrumentos com um quadro por mudança.
- Sem WebGL: o palco não aparece e o console continua funcionando.
- No máximo dois contextos WebGL (estratégias e simulador).

## Pendências do time

- Números reais e a data de referência de cada um.
- Razão social, jurisdição e e-mail de contato (para o rodapé e um CTA de contato).
- URLs reais das redes sociais.
- Público-alvo (para uma seção "Para quem é").

## Revisão: partículas e simulador (2026-12-18)

- `site/Spores.tsx`: uma camada WebGL fixa atrás das seções, com as partículas posicionadas no vertex shader em pixels de tela. No hero, a galáxia em espiral gira à direita do título. Ao rolar, as partículas saem em arco e viram esporos que flutuam pela página, com paralaxe e reação ao cursor. No fim da página, preenchem o Z do wordmark "ZNIT.IO" do rodapé, de baixo para cima. Só a cor de destaque, branco e cinza.
- As seções com fundo próprio ficaram semitransparentes para os esporos aparecerem entre elas. O rodapé da landing ficou transparente.
- O campo de pontos 2D do hero (`Field.tsx`) saiu.
- Simulador desligado pela constante `SHOW_SIMULATOR` em `Site.tsx`. O código continua lá, para voltar depois como playground. Saíram também o link no menu e no rodapé, o botão "Abrir o simulador" e a seção do snapshot de SEO. A chamada do meio da faixa final passou a levar às estratégias.

## Revisão: esporos do logo, letreiros (2026-12-18)

- Os esporos agora nascem do centro do Z do logo do header, que fica fixo na tela. A maioria sai nos primeiros segundos e fica flutuando. Cerca de um terço continua saindo do logo em ciclo e some ao chegar. Todos terminam no Z do rodapé. A galáxia do hero saiu.
- O header da landing fica transparente no topo e sem desfoque depois de rolar, para os esporos aparecerem saindo do logo. O degradê escuro do hero saiu.
- A faixa de mercado ao vivo rola continuamente da direita para a esquerda, com bordas esmaecidas, e pausa com o mouse em cima. Com movimento reduzido, fica parada e rola pela barra.
- A seção de exchanges segue o padrão "Where Wintermute trades": a primeira palavra do título na cor de destaque e um letreiro com os nomes das exchanges em cinza, rolando. São wordmarks em texto, não os logos oficiais.

## Revisão: tecnologia e segurança interativas (2026-12-18)

Adaptado de elementos da wintermute.com: desenhos de pontos animados nos cards, rede de nós que reage ao cursor, texto que se decodifica e linhas que acendem no hover.

- Tecnologia: cada card ganha um desenho vivo em pontos quadrados (`Motif.tsx`), um por tema: pacotes em pistas, livro de ofertas, batimento com blocos de uptime, log de ordens, rede de exchanges ligada ao dashboard e cofre com radar. O cursor acende os pontos por perto; o hover acelera o desenho e decodifica o título (`Decode.tsx`). Uma luz segue o cursor pelas linhas entre os cards.
- Segurança: um cartão de chave de API (leitura e negociação ligadas, saque travado, IPs permitidos) liga as chaves ao entrar na tela. Passar o mouse num item da lista acende a parte correspondente; o último item revoga a chave e mostra o bot parado.
- As quatro etapas ficam num trilho que se preenche com o scroll; cada etapa acende quando o preenchimento chega nela.
- Movimento reduzido: desenhos parados, trilho cheio, sem decodificação.
