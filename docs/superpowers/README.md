# Specs, planos e decisões

Cada entrega tem uma spec (o quê e por quê) e um plano (como, em tarefas). As specs e os planos marcados como "escrito depois da entrega" foram reconstruídos em 2026-12-23 a partir do histórico do git, dos PRs e das conversas de trabalho, para manter um registro das decisões.

## Documentos

| Entrega | Spec | Plano | PRs |
|---|---|---|---|
| Landing cinematográfica em 3D (substituída) | `specs/2026-12-10-cinematic-landing-design.md` | `plans/2026-12-10-cinematic-landing.md` | #1 |
| Landing institucional | `specs/2026-12-18-institutional-landing-design.md` | `plans/2026-12-18-institutional-landing.md` | #2 |
| Refinamentos da landing | `specs/2026-12-19-landing-refinements-design.md` | `plans/2026-12-19-landing-refinements.md` | #3, #4, #5, #6 e commits diretos |
| SEO | `specs/2026-12-21-seo-design.md` | `plans/2026-12-21-seo.md` | commit direto `ab358c2` |
| Playground de backtest | `specs/2026-12-21-playground-design.md` | `plans/2026-12-21-playground.md` | #7 a #11 |
| Skeletons de carregamento | `specs/2026-12-23-loading-skeletons-design.md` | `plans/2026-12-23-loading-skeletons.md` | #12 |
| Landing profissional: imersão, dispositivos, SEO e desempenho | `specs/2026-12-29-landing-pro-design.md` | `plans/2026-12-29-landing-pro.md` | branch `feat/landing-pro` |

## Linha do tempo das decisões

- **2026-12-10:** landing como uma cena 3D contínua, com a câmera parando em cada capítulo.
- **2026-12-18:** troca pela landing institucional: scroll nativo, um acento de cor, dado real de mercado, camada de confiança. A versão cinematográfica fica no repositório, fora das rotas.
- **2026-12-18:** simulador desligado (`SHOW_SIMULATOR = false`), guardado para voltar como playground.
- **2026-12-19:** volta do glitch no título e números formados por esporos.
- **2026-12-19:** paginação por gesto no celular testada e revertida; o scroll continua nativo.
- **2026-12-20:** logos das 7 exchanges em cinza único; o número de exchanges passa a vir da lista.
- **2026-12-20:** hover dos letreiros só com ponteiro fino, porque no toque o hover ficava preso.
- **2026-12-21:** lista única de exchanges para a página e o SEO; descrições até 160 caracteres; rrweb com `defer`.
- **2026-12-21:** playground no navegador com ccxt e lightweight-charts, sem backend; Bitfinex por repasse no Netlify.
- **2026-12-21:** fator de lucro no lugar do Sharpe; custo por nível no grid.
- **2026-12-22:** chamada para o playground na landing; menu completo no playground; textos nos 8 idiomas.
- **2026-12-22:** gráfico do playground preso aos candles nos dois eixos.
- **2026-12-23:** livro de ofertas com metades iguais; skeletons onde o dado ainda está chegando.
- **2026-12-23:** `html.zs-page` passa a ter um único dono, a rota (em `App.tsx`). Antes, a landing e o playground punham e tiravam a classe por conta própria; ao voltar do playground, a limpeza dele rodava por último e apagava a classe, e o rodapé opaco escondia o Z de partículas. Foi a mesma causa do logo roxo corrigido no PR #8.
- **2026-12-29:** hero com o relevo do livro de ofertas real (BTC/USDT, Binance); sem dado, forma neutra e sem legenda.
- **2026-12-30:** o relevo virou gráfico de ofertas legível: barras, visão quase de frente, preço, compradores, vendedores e spread. O relevo era bonito, mas ninguém entendia o que via.
- **2026-12-30:** o scroll define o destino das partículas, não a velocidade delas: gráfico, Z e poeira seguem com inércia e velocidade máxima. O scroll da página não é segurado, porque isso atrapalha teclado, trackpad e leitores de tela.
- **2026-12-30:** livro lido com um snapshot e depois só as mudanças pelo websocket. Consultar o snapshot em intervalos fez a Binance bloquear o IP (HTTP 418) nos testes; não voltar a fazer isso.
- **2026-12-29:** playground com uma URL por idioma e indexável; antes a rota pedia `noindex`.
- **2026-12-29:** HTML pré-renderizado visível, como primeira pintura; `app.html` separado para as rotas da conta.
- **2026-12-29:** o link "Testar no playground" fica só em market making, a única das quatro estratégias que o playground roda.
- **2026-12-29:** simulador antigo removido de `Site.tsx`; o playground o substituiu.
- **2026-12-29:** login no celular volta a aceitar toque; antes, tocar num campo fechava a janela.
- **2026-12-29:** Three.js e Amplify fora do bundle principal; fontes no nosso domínio.
- **2026-12-31:** acesso ao dashboard com usuário e senha definidos por nós, sem Cognito por enquanto. A senha é conferida em `netlify/functions/login.mjs`; o dashboard só é servido com o cookie assinado (`gate.js`, no repositório `tbot-dashboard`). Uma checagem só no navegador não protegeria nada, porque o código e os arquivos continuariam públicos.
- **2026-12-31:** página `/dashboard-selector` removida: abria `localhost` em produção.
- **2026-12-31:** botões do Google e da Apple ficam no login, ligados ao Cognito, porque há planos para ele. Tinham saído por engano na entrega anterior. A Apple antes era simulada; agora usa o mesmo caminho do Google. Entrar pelo Cognito ainda não abre o dashboard.

- **2027-01-01:** cada pessoa troca a própria senha e encerra os outros aparelhos em Meu Perfil, no dashboard (`/api/me`), sem depender de um admin.
- **2027-01-01:** pessoas têm perfil (admin ou membro), e o acesso é gerenciado na página Usuários do dashboard. Para desativar valer na hora, o dashboard pergunta a `/api/session` se a sessão ainda conta, em vez de confiar só na assinatura do cookie.

### Acesso ao dashboard

O dia a dia é na página **Usuários** do dashboard, visível para admins: criar, gerar nova senha, desativar, remover (dá para restaurar), mudar o perfil, encerrar sessões e ver logins. O comando abaixo serve para o primeiro admin ou se nenhum conseguir entrar.

1. `NETLIFY_AUTH_TOKEN=... NETLIFY_SITE_ID=... npm run access:user -- <email>` cria o acesso e mostra a senha inicial uma única vez. `--reset` dá uma nova a quem esqueceu, `--remove` apaga de vez, `--admin` e `--member` definem o perfil. Vale na hora, sem deploy.
2. A senha inicial não abre o dashboard: no primeiro login o painel pede uma nova (`/api/password`), e a inicial deixa de valer.
3. As pessoas ficam no Netlify Blobs do site da landing, em `dashboard-users`, só com o hash (scrypt com sal próprio). Não há como ler a senha a partir dele.
4. `SESSION_SECRET` (`openssl rand -hex 32`) tem o mesmo valor nos dois sites da Netlify. Alterada, só vale depois de um novo deploy.
5. `DASHBOARD_USERS` guarda os acessos anteriores a isso e continua valendo.

6. Logins, saídas e ações dos admins ficam no Netlify Blobs, em `dashboard-activity`: até 200 sessões por pessoa, com navegador e sistema, sem IP. Quem fecha a aba sem sair não gera logout; vale o último momento de uso.

A sessão dura 8 horas. Desativar, remover, gerar nova senha ou encerrar sessões derruba a sessão aberta em até um minuto. Apagar pelo comando também. Trocar `SESSION_SECRET` nos dois sites encerra todas.

## Pendências abertas

- Cognito: cadastrar Google e Apple como provedores, trocar o retorno de `localhost` para `https://znit.io/callback` (no Cognito e nas variáveis do build) e decidir como essa entrada abre o dashboard.
- **Segurança, prioridade:** `public/index.html` carrega `rrweb@latest` do unpkg e um gravador de um CloudFront de terceiros em todas as páginas, inclusive onde se digita senha. Sem versão fixa e sem `integrity`, quem controlar esses endereços roda código no site. O comentário no HTML pede para não remover; o time precisa decidir.

- Páginas por estratégia e por exchange, para buscas além de "znit".
- Estratégias de arbitragem e mais exchanges no playground.
- Testes automatizados da interface e do motor de backtest (hoje só o SEO tem: `npm run test:seo`, depois do build).
- Dados do time: números reais, razão social, contato e redes sociais.
