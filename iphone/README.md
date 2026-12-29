# MaisUfac para iPhone (PWA)

**No ar:** app em https://ufac-plus-ios.pages.dev (instalar: https://ufac-plus-ios.pages.dev/instalar/) e Worker em https://ufac-plus-ios.ufacplus.workers.dev, na conta Cloudflare do Matheus (publicado em 12/11/2026).

Versão do MaisUfac para iPhone, como app da web instalável (PWA). Fica na pasta `iphone/` do repositório público [`ufac-plus/ufac-plus`](https://github.com/ufac-plus/ufac-plus), ao lado do Android (`android/`), na branch `main`.

**Código aberto:** tudo aqui é público. Nunca commitar `.env.production`, `.dev.vars`, `fixtures/raw/`, CPF, matrícula, número do QR, cookies ou prints com dados reais.

**Por que PWA:** desde o acordo com o CADE (iOS 26.5), a Apple aceita apps fora da App Store, mas exige notarização, que pede a conta Apple Developer paga (US$ 99/ano). Sem pagar, a via viável é o site instalado pelo Safari (Compartilhar › Adicionar à Tela de Início), que no iOS 26 abre como app.

## O que tem

| Pasta | O quê |
|---|---|
| `web/` | O app (HTML/CSS/JS com Vite, sem Flutter web). Telas, extratores, cache em IndexedDB, service worker e visual Liquid Glass em CSS. |
| `web/src/lib/extratores/` | Porte dos extratores Dart (`lib/extractors/`) para JS, testados com os mesmos HTML de `fixtures/`. |
| `worker/` | Cloudflare Worker: repassa `/portal/*` e `/eticket/*` para a Ufac (o Safari bloqueia por CORS) e manda as notificações (Web Push + Cron). |
| `docs/` | Página `/instalar` (3 passos) e `/privacidade` (política nova, citando o Worker e o push). |
| `e2e/` | Testes com Playwright num iPhone emulado (WebKit), com um Worker falso que serve as fixtures. |
| `tools/gerar-splash.mjs` | Gera as telas de abertura do iOS. |

### Diferenças em relação ao Android

| Android | iPhone (PWA) | Por quê |
|---|---|---|
| WebView escondida lê as páginas | Worker repassa os pedidos; o HTML é lido no iPhone | O Safari não deixa um site ler outro (CORS). |
| Login na página oficial dentro da WebView | Duas etapas próprias, uma senha por sistema (Portal, depois eTICKET), que vão pelo Worker para a Ufac | A página oficial não pode ser embutida com sessão. As senhas podem ser diferentes. Com a chave “Entrar sozinho quando a sessão cair” (ligada por padrão), o app guarda o CPF e as duas senhas cifrados (AES-GCM, chave do WebCrypto não exportável) no IndexedDB e refaz o login sozinho quando a sessão cai: uma tentativa; senha recusada, senha vencida ou CAPTCHA param até a pessoa entrar à mão (`web/src/lib/credenciais.js`). Além disso, o Chaves do iCloud salva cada uma como um item à parte, com o usuário rotulado ("CPF · Portal do Aluno" e "CPF · eTICKET"), porque com o mesmo CPF no mesmo site a segunda sobrescreveria a primeira. |
| Cookies na WebView | Cookies cifrados (AES-GCM) pelo Worker, guardados só no iPhone | O Worker não guarda nada. |
| `flutter_secure_storage` | IndexedDB do app instalado | Não há cofre do sistema para apps da web. |
| Brilho no máximo no QR | Aviso “Aumente o brilho” + tela sempre acesa (Wake Lock) | A web não controla o brilho. |
| Live Activities / avisos locais | Web Push (aula 15 min antes, refeição, Classroom às 19h) + selo no ícone | Live Activities não existem em PWA. |
| Recarga, chamada e notas do professor dentro do app | Abrem o site oficial no Safari (a Ufac pede login lá) | Pagamento e lançamentos só no fluxo oficial. |
| Classroom com o SDK do Android | Fluxo de código com PKCE por redirecionamento, só leitura; leituras direto do iPhone para o Google | O Worker só troca o código e renova (precisa do client secret) e devolve a autorização cifrada, que fica no iPhone. Nada é guardado no Worker. |
| Fonte Plus Jakarta Sans, títulos 24–26 px peso 800 | Fonte do sistema (SF), título grande do iOS (34/700), rótulos em frase normal | Mesma marca, convenções da plataforma (revisão de design de 17/11/2026). |
| Escuro azulado (`#0A0F1A`) | Escuro “blackout” (preto puro e cinzas do iOS), com a marca por cima | Padrão do iPhone e economiza bateria na tela OLED; contrastes AA conferidos. |
| Cartões de vidro | Cartões sólidos; vidro só nos controles que flutuam (abas, botões do topo, folhas, avisos) | O HIG do Liquid Glass pede vidro só na camada de controles; no conteúdo ele custa desempenho e atrapalha a leitura. |
| Tamanhos fixos | Texto em `rem` sobre `-apple-system-body`: acompanha Ajustes › Tamanho do Texto, com teto nos tamanhos extremos | Dynamic Type do iPhone. |

## Novidades da 1.23 (28/12/2026)
- **O iPhone não pergunta mais sobre "Movimento e Orientação" por causa da capivara.** O pedido saía no primeiro toque nela, e o iOS esquece a resposta quando o app fecha, então a pergunta voltava a cada abertura. Agora ela só escuta o sensor; quem pede é o botão "Sacudir o celular", nas Configurações, e vale até fechar o app (`web/src/lib/sensorMovimento.js`). Sem a permissão, todo o resto dela funciona. No Android o sacudir continua direto, sem pergunta.

## Novidades da 1.22 (25/12/2026)
- **Capivara sem travar:** a folha é ampliada uma vez só e reduzida para o tamanho da tela antes de desenhar, a placa do nome fica pronta e, parada, ela só é redesenhada quando algo muda. `renomear()` troca só a placa, sem montar de novo.
- **Uma das secretas mudou:** no lugar da speedrun, ela voa soltando um arco-íris (`nyan`).
- **Site:** `web/src/demo/site.js` gera o teste da capivara da página inicial (`assets/capivara.js`; comando no topo do arquivo).

## Novidades da 1.21 (25/12/2026)
- **Capivara em 16 bits (#64):** desenho e animações novos, do Arthur, sobre o comportamento da primeira. Folha de quadros em `web/src/ui/capivara.png` (grade de 56 px), tabela das animações em `web/src/ui/capivaraSprites.js`, estados e física em `web/src/lib/capivara.js`. Baralho novo e quatro secretas (speedrun, come-come, paciência e setas), raras: no sorteio quando ela está parada ou em cerca de 5% dos toques. Com "Reduzir movimento" ligado, as secretas nunca aparecem.
- **Nome da capivara** nas Configurações: até 16 letras, com acento, em cima da cabeça dela. Fica só no aparelho, nas preferências.
- **Lembrar devolução de livro:** o sino na Biblioteca avisa 2 dias antes do prazo; o servidor recebe só a data. **Carteira de estudante** também no Menu.

## Novidades da 1.20 (22/12/2026)
- **Carteirinha:** o desenho ocupa a moldura inteira (sobrava um fio branco nas laterais) e o avatar da foto virou o perfil de uma capivara.

## Novidades da 1.19 (22/12/2026)
- **Grade completa em Horários:** o botão "Ver grade completa" abre uma folha com a semana normal, de segunda a sexta (sábado e domingo só com aula), hoje em destaque e as faltas de cada disciplina. Tocar num dia fecha a folha e mostra esse dia na agenda. Não some no recesso: um aviso no topo diz quando as aulas voltam. Lógica em `web/src/lib/dominio/gradeCompleta.js`.
- **Faltas em Horários:** no cartão "Agora", na linha do tempo e no detalhe da aula, com a mesma conta da aba Notas (o maior entre o portal e as anotadas). Vêm da última leitura das Notas, sem pedido novo à Ufac.
- **Aviso do recesso na Início:** na véspera, "Amanhã começa o recesso acadêmico", com a data de volta às aulas; um prazo que acaba no mesmo dia vira uma frase do texto.
- **Ícones:** carteirinha desenhada no lugar do "PDF" vermelho e engrenagem com dentes (parecia um sol).

## Novidades da 1.18 (21/12/2026)
- **Aba Horários nova:** cartão "Agora" sempre sobre hoje (contagem até a aula, selo "Quase na hora" nos últimos 15 min, anel de progresso durante a aula, intervalo, "Aulas de hoje concluídas", e feriado, recesso ou dia livre com atalho para a próxima aula); pílulas dos 7 dias começando por hoje (deslizar troca o dia, botão "Hoje"); linha do tempo proporcional com a linha do "agora", buracos longos comprimidos e folha de detalhe da aula. Atualiza na virada de cada minuto, pausa em segundo plano e respeita Reduzir movimento. Lógica em `web/src/lib/dominio/horarioHoje.js`.
- **Ícones novos na barra de abas:** Início, Horários, Notas e RU (Relatórios mantido), no aluno e no professor.

## Novidades da 1.17 (21/12/2026)
- **Métricas por usuário único (1 por conta, sem duplicação):** para que desinstalar e reinstalar o app ou usar mais de um aparelho não conte a mesma pessoa duas vezes, o app passa a derivar localmente um código irreversível a partir do CPF (`PBKDF2-HMAC-SHA256`, 100 mil iterações; o CPF nunca sai do aparelho) e o Worker aplica `HMAC-SHA256` com chave secreta separada por dimensão e por área antes de gravar no D1 (`usuario_dimensao` e `presenca_dimensao`). O painel (`/metricas/painel`) e o resumo agora mostram usuários únicos em vez de instalações e dias somados, além de trava contra envios concorrentes e atualização da política de privacidade.

## Novidades da 1.16 (21/12/2026)
- **Personalizar Início no estilo do iPhone:** tocar em "Personalizar Início" agora edita na própria Início, com cartões tremendo, contorno tracejado, botão `−` para tirar, alça `⋮⋮` (ou toque longo de ~220 ms no corpo do cartão, sem travar a rolagem) para arrastar e reordenar, teclado (`ArrowUp`/`ArrowDown`) para acessibilidade e lista "Adicionar cartões" logo abaixo, sem tela separada de setas.
- **Carteira de estudante em PDF com frente e verso:** o visualizador em tela cheia agora desenha todas as páginas do PDF em `<canvas>` com `pdfjs-dist` (`web/src/lib/pdfPaginas.js`, incluído no cache offline do service worker), contornando o `<iframe>` do Safari/PWA no iOS que só exibia a primeira página.

## Novidades da 1.15 (20/12/2026)
- **Início personalizável:** botão "Personalizar Início" no fim da Início abre uma tela para subir, descer, tirar e pôr cartões, e restaurar o padrão. O padrão é o de antes (Saldo do RU, Próxima aula, Próxima refeição, Classroom) mais a carteira de estudante. Biblioteca, Editais, Calendário acadêmico e Mapa do campus podem virar cartão (continuam no Menu). O cartão de identificação, com a capivara, é fixo. A ordem fica no IndexedDB (`inicioCartoes`); lógica pura em `web/src/lib/dominio/inicioCartoes.js`. Com o Classroom indisponível no build, subir e descer pulam o cartão escondido.
- **Carteira de estudante (sugestão por e-mail):** "Escanear com a câmera" (`capture="environment"`), "Escolher foto" e "Escolher arquivo" (imagem ou PDF). A foto é reduzida a 2000 px pelo lado maior, sem cortar; PDF até 15 MB vai como veio (`web/src/lib/carteira.js`). Tela cheia com fundo branco, tela acesa (Wake Lock) e Compartilhar só por toque. Um app da web não abre o scanner de documentos do iPhone (VisionKit): a tela ensina o caminho pelo app Arquivos (⋯ › Digitalizar Documentos). Fica só no iPhone; "Sair da conta" apaga e solta o endereço `blob:` da memória.
- **Testes:** `test/inicio_cards.test.js`, `test/carteira.test.js` e quatro e2e (personalizar, carteira, imagem quebrada e texto grande na tela Personalizar).

## Novidades da 1.14 (20/12/2026)
- **Capivara mascote:** uma capivara 8-bit, igual à da logo (capelo branco com borla âmbar), sentada em cima do cartão de identificação da Início. Anda, cochila, reage ao toque (coração, mortal ou dança), dá para arrastar e jogar (volta de paraquedas, ou de jetpack se for solta abaixo do cartão), fica tonta se balançar ou sacudir o celular e fica brava se a pessoa insistir. Parada, faz animações sorteadas (ideias do Arthur): caixa com "!", OVNI, dança em dois pés, coração, bocejo e mortal. Com "Reduzir movimento" ligado, não sai andando nem faz animação sozinha.
- **Chave "Mostrar a capivara"** nas Configurações, ligada por padrão.
- A sacudida usa o sensor de movimento, que o iPhone só libera depois de perguntar (desde a 1.23, só pelo botão das Configurações). Nada sai do celular.

## Novidades da 1.13 (17/12/2026)
- **Senha recusada pelo Portal (#37):** quando o Portal responde `error=loginError`, o login explica que a senha do Portal pode ser diferente da do eTICKET e oferece "Recuperar a senha" (o "Esqueci minha senha" oficial, aluno ou professor). O relato passa a registrar "senha recusada pelo Portal". Veio do relato de um usuário que não conseguia entrar; as métricas mostraram que o login funcionava para os demais.
- **Compartilhar o MaisUfac (#38):** botão discreto (ícone do iOS, sem fundo, em cinza) no cabeçalho de todas as telas, menos no login. Manda o link do site público, onde quem recebe escolhe Android ou iPhone; sem a folha de compartilhamento, copia o link.

## Novidades da 1.12 (15/12/2026)
- **Relatórios no período especial:** desde 15/12/2026 o "Período de Matrícula" do Portal é DPLE / 2027. O Atestado, o Comprovante e a Solicitação de Matrícula voltam para a página de Relatórios em vez do PDF; o app mostra a mensagem do Portal (caixa de erro ou `alert`) e, sem ela, explica o período especial. O semestre da Início e de Relatórios vem das Notas enquanto o período for especial, e os Horários leem as turmas do semestre atual quando o quadro do Portal vem vazio.
- **Funções novas:** faixa "Nova nota em…" na Início desde a última leitura das Notas, com destaque em Notas; saldo do RU em refeições ("Dá para cerca de N refeições", pelo valor da última refeição do histórico); planejador de faltas em Notas ("Você ainda pode faltar X aulas", estimativa).
- **Correções:** ligar um aviso cria (ou recria) a inscrição de push; "Sair" descarta leituras em andamento; aviso de refeição não sai em feriado; notificação de refeição com o cardápio limpo; Horários mostram o feriado; frase própria sem internet (sem culpar a Ufac); uma faixa só para falhas; hora "11h30" no Histórico; pesos em "50%"; Editais com dois filtros; matrícula inteira e botões dentro da tela com texto grande; "feito por alunos".
- **Biblioteca (#32):** "Meus empréstimos" lê também a página Renovação e separa o livro com você ("Com você · devolver até…"), o atrasado (selo Atrasado, "Prazo venceu em…") e o devolvido. O histórico e a Renovação casam pela retirada até o minuto **e** pelo título (o Android casa só pelo minuto e confunde dois livros do mesmo minuto). Se a Renovação falhar, vale a leitura anterior.
- **Recesso e férias:** as férias do calendário acadêmico (23/12/2026 a 15/02/2027, 06 a 12/05/2027 e 22 a 26/09/2027, como no Android 0.1.20) e os dias sem aula do calendário contam como dia sem aula na Próxima aula, em Horários, no `.ics` (EXDATE) e nos avisos de aula. Para o Worker que está no ar (pausa de até 2 dias, no máximo 40), o iPhone manda o recesso em pedaços de até 2 dias, os 40 mais próximos, com `t: 'ferias'`; o Worker novo aceita pausa de até 60 dias e, nas de férias, cala só o aviso de aula (o de refeição continua). Até o deploy do Worker, o antigo também cala a refeição nesses dias; por isso as pausas de férias só vão com o aviso de aula ligado.
- **Gastos do RU (#18):** terceira aba "Gastos" no Histórico, com o gasto em refeições e o recarregado de cada mês, como no Android. Só soma o que o histórico do eTICKET já mostra (nenhum pedido novo à Ufac); linha sem data fica de fora e linha sem valor conta, mas não soma.

## Novidades da 1.11 (05/12/2026)
Faltas anotadas pelo aluno: em Notas, "Anotar falta" em cada disciplina do semestre atual, para professores que fazem a chamada no papel e só lançam no portal no fim. Vale o maior entre o portal e as anotações, sem contar duas vezes. Fica só no iPhone. Detalhes em `docs/decisoes.md`.

## Novidades da 1.10 (04/12/2026)
Calendário acadêmico da graduação (#16), igual ao Android 0.1.16: item no Menu com os semestres 2026-2 a 2027-2 (Resolução Consu nº 296/2026) e o PDF oficial, faixa na Início na véspera de cada etapa e do último dia de cada prazo, e chave em Configurações. Feriados de 2027 (#11): Dia do Católico (22/01), Dia da Mulher (08/03) e Tratado de Petrópolis (19/11), pela Lei 2.126/2009, até sair o decreto estadual.

## Novidades da 1.9.1 (03/12/2026)
Igual ao Android 0.1.16: nada é enviado antes de responder ao aviso único da Início ("Entendi" ou "Desligar"), e a escolha fica no `localStorage`, fora do que o "Sair" apaga. Quem desligou na 1.9 continua desligado.

## Novidades da 1.9 (03/12/2026)
Estatísticas anônimas de uso (#25): no máximo um aviso por dia e um de login por instalação, só com plataforma, versão, perfil, curso, período e áreas abertas no dia; chave "Compartilhar estatísticas anônimas de uso" em Configurações (vem ligada). Código em `web/src/lib/metricas.js`; o Worker só soma contadores (`worker/src/metricas.js`) e mostra o painel em `/metricas/painel`.

## Novidades da 1.8.2 (26/11/2026)
Barra de abas em cápsula arredondada Liquid Glass descida até perto da borda inferior (sem `black-translucent`, que no iOS 26 encolhe a área do app); Editais com Proex, filtro de horas complementares e aviso de bolsa de monitoria (Worker: `worker/src/monitoria.js`); faltas 72 h → 16 (#22); proteção do Chaves do iCloud (#4); Meus empréstimos na Biblioteca com proteção contra `logout.action`, sessão anônima e `500.action` (#8); aviso de saldo baixo (#14). Detalhes em `docs/decisoes.md`.

## Rodar no Mac

```bash
cd iphone
npm install
node worker/scripts/gerar-chaves.mjs --dev   # cria worker/.dev.vars (fora do git)
npm run dev:worker                            # Worker em http://localhost:8787 (liga DEV_LOCAL=1: aceita localhost)
npm run dev:web                               # PWA em http://localhost:5173
```

Testes:

```bash
npm test               # extratores (com as fixtures) + Worker
npx playwright install webkit   # uma vez
npm run e2e            # iPhone emulado; prints em e2e/prints/
```

## Publicar de graça na Cloudflare

Precisa de uma conta gratuita da Cloudflare (`npx wrangler login` abre o navegador).

1. **KV das notificações:** `npx wrangler kv namespace create INSCRICOES` (dentro de `worker/`) e cole o `id` em `worker/wrangler.toml`.
2. **Segredos do Worker:** `node worker/scripts/gerar-chaves.mjs` mostra três valores. Para cada um: `npx wrangler secret put SESSAO_CHAVE`, `VAPID_PUBLICA` e `VAPID_PRIVADA` (dentro de `worker/`). Guarde uma cópia fora do repositório: trocar a `VAPID_*` desliga as notificações de todo mundo, e trocar a `SESSAO_CHAVE` pede login de novo.
3. **Worker:** `npm run deploy -w worker`. Anote o endereço `https://ufac-plus-ios.<subdominio>.workers.dev`.
4. **PWA:** copie `web/.env.production.example` para `web/.env.production`, preencha `VITE_WORKER_URL` e rode `npm run deploy -w web`. Atenção: o `wrangler` 4.16x tenta converter o projeto em Worker (cria `web/wrangler.jsonc` e mexe no `package.json`); se isso acontecer, desfaça com `git checkout` e apague o `wrangler.jsonc`. O projeto do Pages já existe, então `npx wrangler pages deploy dist --project-name ufac-plus-ios --branch main` publica direto. O endereço será `https://ufac-plus-ios.pages.dev` (se o nome estiver ocupado, troque `--project-name` e ajuste `ORIGENS` e `VAPID_ASSUNTO` em `wrangler.toml`).
5. Abra `https://ufac-plus-ios.pages.dev/instalar/` no iPhone.

**Ligar ao GitHub (deploy automático):** no painel da Cloudflare, *Workers & Pages › Create › Pages › Connect to Git*, escolhendo `ufac-plus/ufac-plus` (o Matheus e o Arthur são donos da organização, então qualquer um dos dois pode instalar o app da Cloudflare). Configuração: branch de produção `main`, diretório raiz `iphone/web`, comando `npm install && npm run build`, saída `dist`, variáveis `VITE_*` do passo 4. O Worker pode ser ligado do mesmo jeito em *Workers › Settings › Builds* (raiz `iphone/worker`). Até lá, os comandos acima publicam a partir do Mac.

### Classroom (opcional)

O ID do cliente Android não serve na web. No Google Cloud (pode ser um projeto próprio, com a conta Gmail pessoal):

1. Ative a **Google Classroom API**.
2. *Google Auth Platform*: público **Externo**; em *Acesso a dados*, só `classroom.courses.readonly` e `classroom.coursework.me.readonly`; em *Público › Usuários de teste*, os e-mails @sou.ufac.br de quem vai usar.
3. *Clientes › Criar cliente › Aplicativo da Web*. Origem JavaScript: `https://ufac-plus-ios.pages.dev`. URI de redirecionamento: `https://ufac-plus-ios.pages.dev/` (com a barra no fim). Não ponha `localhost` neste cliente: para desenvolver, crie outro cliente só com `http://localhost:5173/` e use `GOOGLE_DEV=1` no `worker/.dev.vars`.
4. ID do cliente em `web/.env.production` (`VITE_GOOGLE_CLIENT_ID`) , o mesmo ID em `GOOGLE_CLIENT_ID` no `worker/wrangler.toml` e, dentro de `worker/`, `npx wrangler secret put GOOGLE_CLIENT_SECRET`. O secret nunca vai para o git nem para o chat.
5. Depois que funcionar: *Público › Publicar app* (Em produção), **sem** pedir verificação. Em "Teste" a autorização vence em 7 dias; em produção não verificado ela dura (com o aviso "app não verificado" e teto de 100 pessoas).

Se a conta da Ufac mostrar "Acesso bloqueado" pela instituição, a Ufac bloqueia apps externos: não há contorno, só o botão "Abrir o Classroom".

## Bugs e features: GitHub Issues

A lista única de bugs e features do MaisUfac (app Android e web app) fica nas Issues de `ufac-plus/ufac-plus` (o mesmo repositório do código e das Releases). Etiquetas: `tipo:bug`/`tipo:feature`, `plataforma:android`/`plataforma:web`, `resolvido:android`/`resolvido:web` (feito numa plataforma só) e `prioridade:alta`. `plataforma:web` é este PWA, no iPhone e no Android; `plataforma:android` é o app nativo (APK).

**Ao começar a mexer no PWA, a IA roda:**
```bash
gh issue list --repo ufac-plus/ufac-plus --label plataforma:web
```
e lê a issue antes de mexer no assunto (`gh issue view <n> --repo ufac-plus/ufac-plus`).

**Ao resolver algo no web app:**
1. Comentar com o commit: `gh issue comment <n> --repo ufac-plus/ufac-plus --body "Resolvido no web app em <commit>: <resumo>"`.
2. Se a issue também tem `plataforma:android`, só pôr a etiqueta e deixar aberta: `gh issue edit <n> --repo ufac-plus/ufac-plus --add-label resolvido:web`. Fecha quando as duas plataformas estiverem resolvidas.
3. Se é só do web app (ou o Android já tem `resolvido:android`): `gh issue close <n> --repo ufac-plus/ufac-plus`.

Bug ou ideia nova: `gh issue create` com as etiquetas certas. Criar, comentar ou fechar issue só com o ok do Matheus. Nunca pôr CPF, matrícula, número do QR, cookies ou prints com dados reais numa issue.

## Estado em 12/11/2026 (para a próxima sessão)

**Feito e no ar (testado no iPhone 15 Pro Max do Matheus pelo Phone Harness):**
- Modo escuro blackout (preto puro, cinzas do iOS); seletores com a opção marcada visível (`--polegar`).
- Login em duas etapas, uma senha por sistema (Portal, depois eTICKET). O Chaves do iCloud salva o usuário rotulado ("CPF · Portal do Aluno" / "CPF · eTICKET"). No teste real, o Chaves ainda preencheu a senha errada no item do Portal: conferir no app Senhas se o item "· Portal do Aluno" tem a senha certa; se continuar misturando, é limite do Safari.
- Cardápio: lê o formato novo do eTICKET (um item por linha, "SALADA:", "SOBREMESA:", sem a saudação) e o antigo (vírgulas); usa a página pública se a sessão cair. O app Android (`main`, do Arthur) ainda não lê o formato novo.
- Classroom funcionando: projeto Google Cloud `ufac-plus-iphone` (conta pessoal do Matheus), app "UFAC Plus" **Em produção**, escopos não confidenciais (sem verificação, sem vencer em 7 dias), cliente Web com volta em `https://ufac-plus-ios.pages.dev/`. O ID está em `wrangler.toml` e `web/.env.production`; o secret só no Worker (`wrangler secret`). A Ufac não bloqueou a conta @sou.ufac.br.
- iOS 26 instalado: a área do app vai só até 873 de 932 pt; a barra de abas agora fica na borda real dessa área (`--falta` / `--inset-baixo`). A faixa preta embaixo é do iOS e não dá para pintar.
- Troca de aba sem piscar (a tela nova só aparece quando já tem conteúdo).
- O app instalado se atualiza sozinho ao voltar para ele (e recarrega fora do login).
- **Debug de 12/11 (tarde):** o "carregando infinito" ao puxar a Início vinha do eTICKET (sistemas.ufac.br), que às vezes fica sem responder (inclusive fora da Cloudflare); o app esperava para sempre. Agora: limite de 25 s por pedido no app e 20 s no Worker (responde 504), o IndexedDB não trava quando o iOS derruba a conexão, Portal/eTICKET/Classroom em paralelo e o resto do sistema é pulado quando ele está fora. O piscar da Início e do RU vinha de redesenhar tudo com `innerHTML` (vidro refeito, foto recarregada, animação reiniciada): agora `remontar()` (ui/componentes.js) mexe só no que mudou. Testes e2e cobrem os dois casos. Ideias da Biblioteca e do ônibus em `funcionalidades-futuras.md`.
- **eTICKET instável (diagnóstico de 12/11, com o Fable):** o DNS de sistemas.ufac.br tem dois IPs. O `200.129.173.8` entrega o certificado do portal.ufac.br (falha na hora). No `200.129.173.36`, cerca de metade das conexões novas nunca recebe resposta, e as boas respondem em ~0,35 s; numa conexão boa, os pedidos seguintes também vão bem. O Worker agora repete cada salto do eTICKET com conexão nova e prazos curtos até os cabeçalhos (GET: até 9 tentativas, 1,2 s → 3 s; POST do login: 2 de 6 s; o Portal não repete). Medido depois: 25 de 25 pedidos com sucesso, a maioria na 1ª ou 2ª tentativa. O cabeçalho `X-Tentativas` mostra o que aconteceu em cada uma (sem dado pessoal). Correção definitiva é da Ufac: avisar o NTI do registro `.8` e do servidor que trava.

**Antes de cada release do iPhone:** subir `VERSAO` em `web/src/lib/config.js` para o mesmo número da release (ex.: `'1.2'` para "MaisUfac iPhone 1.2"), porque é o que aparece em Configurações › Sobre o MaisUfac e nos relatos de problema. Depois: commit, push, publicar o app no Pages e só então criar a release.

**Release no GitHub (`ufac-plus/ufac-plus`, o mesmo das releases do Android):** título `MaisUfac iPhone X.Y`, tag `iphone-vX.Y`, notas no modelo "Novidades / Correções / Como atualizar", sem arquivo para baixar (só notas, QR da página `/instalar` e prints com dados fictícios de `e2e/prints`). **Sempre com `--latest=false`**: o app Android procura atualização em `/releases/latest` e só aceita release com `.apk`; se a do iPhone virar "Latest", o Android para de ver versões novas. Ex.: `gh release create iphone-v1.2 -R ufac-plus/ufac-plus --target main --title "MaisUfac iPhone 1.2" --notes-file notas.md --latest=false <imagens>`. A última publicada é a 1.18; a próxima é a 1.19.

**Publicar:** `npm run build -w web` gera `web/dist` (os testes e2e usam `web/dist-e2e` e não sobrescrevem). Publicar o app: `cd web && npx wrangler pages deploy dist --project-name ufac-plus-ios --branch main --commit-dirty=true`. Publicar o Worker: `cd worker && npx wrangler deploy`. O Claude só publica sozinho se houver a regra de permissão em `.claude/settings.local.json` (o Matheus cria; o Claude não pode dar permissão a si mesmo).

**Próximos passos:**
1. Conferir no iPhone a última versão (seletor visível no escuro) e a troca de abas sem piscar.
2. Testar de novo o Chaves do iCloud com as duas senhas (apagar itens antigos no app Senhas antes).
3. Classroom: ligar "Atividades do Classroom" em Configurações › Notificações e conferir o aviso das 19h e o selo no ícone.
4. Testar Notas, Relatórios (PDF) e o QR na catraca do RU.
5. Avisar o Arthur do formato novo do cardápio no app Android.
6. Feito no código (issue #12), falta publicar o Worker: limite de 30 pedidos por minuto por IP em `/google/*` (binding `LIMITE_GOOGLE` de Rate Limiting do `wrangler.toml`; se faltar, um contador em memória por isolado, só melhor-esforço) com resposta 429 "Espere um minuto"; e `localhost` fora de `ORIGENS`: os endereços locais ficam em `ORIGENS_DEV` e só valem com `DEV_LOCAL=1`, que o `npm run dev -w worker` passa (`wrangler dev --var DEV_LOCAL:1`). A volta do Google para localhost pede `DEV_LOCAL=1` e `GOOGLE_DEV=1`.

## Testar no iPhone com login real

- [ ] Instalar pela página `/instalar` e abrir pelo ícone (sem a barra do Safari).
- [ ] Login em duas etapas, cada uma com a sua senha. Antes, apagar no app Senhas itens antigos de `ufac-plus-ios.pages.dev`. Conferir: o Safari oferece salvar nas duas etapas? Ficam dois itens, "CPF · Portal do Aluno" e "CPF · eTICKET"? Ao sair e entrar de novo, a barra do teclado mostra os dois rotulados e o CPF volta sozinho ao escolher?
- [ ] Senhas já salvas para portal.ufac.br e sistemas.ufac.br não aparecem sozinhas (outro site): na primeira vez, chave do teclado › Senhas › buscar "ufac".
- [ ] Início: nome, matrícula, período, saldo e próxima aula batem com o portal.
- [ ] Horários, Notas (quadro aberto e faltas) e Relatórios: ver um PDF e usar “Compartilhar › Salvar em Arquivos”.
- [ ] RU: cardápio (o eTICKET passou a publicar um item por linha, com "SALADA:" e "SOBREMESA:"), histórico e QR. **Passar o QR na catraca** e testar com o modo avião.
- [ ] Recarregar: abre o eTICKET no Safari (lá pede login).
- [ ] Configurações › Notificações: permitir e ligar “Próxima aula”; conferir se chega 15 min antes.
- [ ] Deixar o app parado por mais de 1 hora e abrir de novo: o Portal deve pedir “Entrar de novo” só quando uma tela precisar.
- [ ] Classroom (se configurado): conectar no app instalado (o Google abre numa folha e volta sozinho para a Início), ver atividades da semana e o selo no ícone; fechar o app, voltar depois de 1 hora e conferir que atualiza sem pedir o Google de novo.
- [ ] Faixa vazia embaixo (iOS 26): a barra de abas encosta na borda de baixo, e o fim da página rola até aparecer inteiro.
- [ ] Modo escuro do iPhone (blackout: fundo preto puro, cinzas do iOS) e “Reduzir transparência” (Acessibilidade): o vidro vira cartão sólido.
- [ ] Sair da conta: volta às boas-vindas e não mostra mais nada.

## O que não deu para conferir sem um iPhone real

- Se o portal ou o eTICKET aceitam o login vindo do Worker (IP da Cloudflare). Nas leituras públicas de teste (sem login) os dois responderam normalmente.
- O popup do Google no app instalado (no iOS, o PWA às vezes abre o Google numa folha separada).
- O visualizador de PDF em `<iframe>` (o iOS 18+ mostra todas as páginas; versões antigas, só a primeira, e aí vale o botão Compartilhar).
- A vibração leve (QR, copiar matrícula, puxar para atualizar): usa o interruptor nativo do iOS 18+ (`vibrarLeve()` em `web/src/ui/componentes.js`), que o emulador não reproduz.
- Compartilhar o PDF depois de uma espera longa: se o Safari recusar (`NotAllowedError`), o app abre o visualizador, e o Compartilhar de lá vem de um toque novo.
- O gesto de voltar pela borda esquerda e o Tamanho do Texto no máximo (Ajustes › Acessibilidade › Texto Maior).
