# Decisões do projeto

## 2026-11-04: fixtures separadas por origem
- `fixtures/public/`: páginas abertas sem login. Só o token de formulário e o identificador de sessão anônima são trocados.
- `fixtures/` (demais arquivos): páginas com login, depois de anonimizadas.
- `fixtures/raw/`: material bruto com dados reais. Fica fora do git.

## 2026-11-04: matrícula sempre visível na Início
O número do QR é igual à matrícula. Arthur decidiu manter a matrícula sempre visível no cartão de identificação, sem ocultar nem pedir toque.
Continua valendo: ela fica no armazenamento seguro (não no SQLite), nunca vai para log, notificação, widget nem para o relato de problema.

## 2026-11-04: horários das refeições como configuração
O eTICKET não informa horários. Valores vindos do post do RU no Instagram (@ru.informa.ufac) de 04/11/2026: café 06h30 às 08h, almoço 11h às 14h, jantar 18h às 19h30. Ficam num único arquivo de configuração, porque podem mudar e só são atualizados numa nova versão do app.

## 2026-11-04: fonte do cardápio
Usar a página logada `/eticket/menu/`. A página pública mostrou "Indisponível" enquanto a logada já tinha o café, e traz outros preços.
A página não tem data: o cache guarda o dia da leitura, e cardápio de outro dia nunca aparece como "hoje".
Sem cardápio da semana no MVP, porque não há fonte.

## 2026-11-04: feriados
O calendário do portal parou em março de 2022. A lista local passa a ser a fonte principal.

## 2026-11-04: menos logins, sem guardar senha
Arthur pediu para não ter de entrar toda vez. A regra 2 continua: o app não guarda a senha. Em vez disso: o app abre com o cache e o QR offline, nunca interrompe com tela de login, e o gerenciador de senhas do Android pode preencher a página oficial. Não mantemos a sessão viva com requisições em segundo plano (regra 5). A duração real da sessão ainda será medida.

## 2026-11-04: identificador do app
`applicationId` = `io.github.ufacnobolso.ufac_no_bolso`. Não usa domínio da Ufac e não pode mudar depois sem quebrar as atualizações.

## 2026-11-04: fonte e ícones
Plus Jakarta Sans fica embutida em `assets/fonts/` (arquivo variável, licença OFL), em vez do pacote `google_fonts`, para o app não buscar nada na internet. Ícones: `Icons.*_rounded`, que já vêm com o Flutter.

## 2026-11-04: nada de http no celular
O portal redireciona passando por `http://`. Em vez de liberar `http` no Android, o app troca esses endereços para `https://` antes de seguir (`versaoHttps`). Assim o cookie de sessão, que não tem a marca `Secure`, nunca viaja sem criptografia. A página de login abriu assim no moto g35. O backup do Android também foi desligado.

## 2026-11-04: flutter_inappwebview em versão beta
A 6.1.5 (última estável) não compila com as ferramentas atuais do Android. Usamos a `6.2.0-beta.3`, fixa no `pubspec.yaml`. Trocar pela estável quando ela sair.

## 2026-11-04: Flutter por um caminho sem espaços
Uma etapa de compilação do Flutter quebra porque ele está em uma pasta com espaços no nome. Criamos o atalho de pasta `C:\dev\flutter_sdk`, que aponta para a mesma instalação. Rodar sempre `C:\dev\flutter_sdk\bin\flutter`.

## 2026-11-04: extratores em Dart
Os extratores recebem o HTML da página (`getHtml`) e leem com o pacote `html`, em Dart, em vez de JavaScript injetado. Assim rodam em `flutter test` contra as fixtures, como a seção 10 do CLAUDE.md pede, sem precisar de celular. O QR e o saldo usam a mesma página da verificação de sessão, para não pedir duas vezes à Ufac.

## 2026-11-04: Portal só quando for preciso
A sessão do portal caiu em menos de 1 hora parada. Para não mostrar "Sua sessão terminou" em quase toda abertura, o app confere só o eTICKET ao abrir (que traz saldo e QR). O portal é conferido quando uma tela precisar dele, e o login é pedido nessa hora (Arthur decidiu). Regra para as etapas 6 a 8: mostrar o que está salvo e não interromper.

## 2026-11-04: ajustes de enquadramento no login
A proporção errada do eTICKET vinha do teclado: o site mede o formulário pela altura da tela (`vh`). O app trava o tamanho com o teclado fechado. No portal, o app aproxima a área do formulário. Os dois ajustes só mudam o visual da página e não leem nem tocam nos campos. Se o site mudar, a página volta ao normal sem quebrar o login.

## 2026-11-04: cardápio e leituras ao voltar
O cardápio fica em SQLite com a data da leitura; cardápio de outro dia não aparece como "hoje". Como o eTICKET publica perto do horário, o app lê de novo enquanto faltar alguma refeição: ao abrir, ao voltar para o app (no máximo a cada 15 minutos) e ao puxar para atualizar na aba RU. Com as 3 refeições publicadas, não pede de novo à Ufac.

## 2026-11-04: recarga aceita outros sites https
A tela de recarga não fica presa aos endereços da Ufac, porque o pagamento pode passar por outro site. Só `https` é aceito. A tela depois de confirmar o valor ainda não foi vista.

## 2026-11-04: dados do Portal ficam salvos
Nome, curso, período, semestre e aulas ficam em SQLite; a matrícula, no armazenamento seguro. Como a sessão do portal é curta, o app lê esses dados só depois do login ou ao puxar para atualizar (Início e Horários). Se a sessão caiu ao puxar, aparece uma mensagem com "Entrar", sem interromper.

## 2026-11-04: PDFs
O app baixa os PDFs direto do portal, com os cookies da WebView, e os guarda só na pasta temporária; o arquivo é apagado ao fechar o visualizador e ao abrir o app. "Baixar" usa a tela "salvar como" do Android, sem pedir permissão de arquivos. Se a sessão caiu, a resposta não é PDF: o app oferece "Entrar" e, depois do login, continua o que a pessoa pediu.

## 2026-11-04: pdfx em vez de pdfrx
O `pdfrx` exige um compilador C no PC até para rodar `flutter test`. O `pdfx` usa o leitor de PDF do próprio Android e não tem essa exigência.

## 2026-11-04: notas só do semestre atual
O app lê a lista de notas e um quadro por disciplina (uma requisição cada), só do semestre mais recente. A sessão do portal é curta, então a tela mostra quando as notas foram lidas: nota antiga não pode parecer atual. A frequência em porcentagem fica para a v0.2; por enquanto aparece o total de faltas.

## 2026-11-04: histórico e Menu
O histórico do RU é lido só ao abrir essa tela e fica salvo. Os atalhos do Menu abrem a página oficial dentro do app (`TelaSiteOficial`), que pede o login sozinha se a sessão caiu. Conteúdo embutido em página oficial, como o calendário do Google, pode carregar; navegar para fora da Ufac, não. O sino da Início abre os avisos do eTICKET (`/eticket/informacao/`).

## 2026-11-04: feriados
Feriados nacionais fixos e datas móveis (calculadas pela Páscoa) valem para qualquer ano. Feriados do Acre e de Rio Branco ficam por ano, porque decretos podem mudar a data: só 2026 está na lista, conferido no Decreto estadual 11.809/2025, no calendário da Prefeitura (RBPREV) e no calendário federal (MGI). Em 2027, esses precisam ser conferidos e adicionados numa atualização do app.
Carnaval e Corpus Christi são pontos facultativos: o aviso diz "Confira se há aula", sem afirmar que não há. Outros pontos facultativos (vésperas, Dia do Servidor, Revolução Acreana) ficaram de fora.
**Resolvido (issue #2):** 17/11/2026 (Tratado de Petrópolis) foi comemorado em 19/11, pela Lei estadual 2.126/2009 (Decreto 11.809/2025; Portaria TJAC 6569/2025). Desde 23/11/2026 o Android usa 19/11, como o iPhone.

## 2026-11-04: contato do relato
Número e e-mail vêm de `.env.json` no build (`--dart-define-from-file`), fora do git. Eles vão dentro do APK, que é público nas Releases. Arthur decidiu não colocar o e-mail: sem contato, a tela avisa que ele não está configurado.

## 2026-11-04: assinatura e atualizações
Chave RSA própria, com validade de 50 anos, fora do projeto (`docs/publicar.md`). A atualização consulta só a última Release do GitHub, aceita APK apenas de `https://github.com/` e abre o instalador do Android, que recusa APK com outra chave. O atalho do Calendário acadêmico saiu do Menu, a pedido de Arthur, porque a agenda parou em 2022.

## 2026-11-10: quadro de notas completo
A aba Notas mostra todas as colunas do quadro do portal: cada nota com peso, cada avaliação com peso e valor, o total, Média, Exame e Média Final, além da situação e das faltas. O cache das notas passou a se chamar `notas_v2`, e o formato antigo é ignorado (as notas são lidas de novo).

## 2026-11-10: login automático recusado
Arthur considerou guardar a senha para entrar sozinho e escolheu manter as regras 1 e 2: o app não guarda senha. Para entrar mais rápido, usar o preenchimento automático do Android na página oficial.

## 2026-11-10: aviso de faltas
Limite fixo: pode ter até 16 faltas em cada disciplina, e a 17ª reprova (decisão final de Arthur). O app não lê mais a página de cada turma. O aviso começa em 12 (75% das 16 permitidas) e fica vermelho a partir da 17ª. A próxima aula é ligada à disciplina pelo nome.

## 2026-11-10: ônibus fora do escopo
Arthur desistiu da integração com ônibus (não há dados públicos de posição ou horário em Rio Branco).

## 2026-11-10: nome UFAC+
O nome que aparece no celular passou a ser "UFAC+". O identificador interno (`io.github.ufacnobolso.ufac_no_bolso`), a pasta do projeto e o repositório continuam iguais, porque mudar o identificador impediria as atualizações por cima. O aviso de app independente, não oficial, continua na tela de boas-vindas e no Sobre.

## 2026-11-10: ícone neutro (capelo)
Arthur escolheu, entre sete opções, o capelo de formatura branco com borla âmbar sobre o mesmo azul (opção E). O ícone é um só para alunos e professores e não muda de cor. O desenho fica em `tools/gerar_icone.dart`; as opções descartadas, em `tools/gerar_icone_opcoes.dart` e `docs/prints/icone/`.

## 2026-11-10: perfil aluno ou professor
Um app só, com perfil escolhido na tela de boas-vindas ("Sou aluno" ou "Sou professor") e guardado no armazenamento seguro. Quem já usava o app é aluno. O perfil escolhe a paleta: alunos em azul, professores em vermelho (`AppCores.professorClaro` e `professorEscuro`). Na paleta dos professores, "perigo" vira laranja para não se confundir com a cor do app. Todos os pares de texto e fundo ficaram acima de 4,5 (AA). O ícone é o mesmo para todos.
Enquanto o Portal do Professor não é lido (etapa 6), "Sou professor" mostra só uma prévia em vermelho e não guarda o perfil.
Prints dos temas: `flutter test test/visual_test.dart --update-goldens --tags visual` (saem em `test/goldens/`).

## 2026-11-10: v0.1.7 e Classroom sem cliente Web
- Arthur aprovou as cores dos dois perfis. A 0.1.7 leva o ícone do capelo e a escolha de perfil.
- Classroom: o `authenticate()` do google_sign_in 7 exige um cliente Web no Android (`serverClientId`). O projeto só tem cliente Android, então o plano é usar só a autorização de escopos (AuthorizationClient), que não precisa dele. A confirmar no celular.- Testado no celular (0.1.8 de teste): sem cliente Web funcionou e leu as turmas. O primeiro bloqueio ("não concluiu o processo de verificação") era só a conta fora de Usuários de teste. Cada pessoa precisa estar nessa lista (até 100). Sair revoga pelo endereço de revogação do Google, porque o disconnect() da biblioteca não tem conta para revogar nesse caminho.
## 2026-11-10: aviso diário do Classroom
- Às 19h (`horaAvisoClassroom` em config.dart), só nos dias com algo pendente até o fim do dia seguinte. Agendado pelo próprio app a partir da última leitura, para os próximos 7 dias, e refeito a cada leitura. Sem workmanager e sem leitura do Google em segundo plano: a autorização silenciosa precisa do app aberto, e assim nada roda escondido. Desvantagem: sem abrir o app por dias, o aviso pode citar algo já entregue.
- Modo inexato (sem permissão de alarme exato). Conteúdo privado na tela bloqueada. Chave "Avisar sobre atividades" nas Configurações, ligada por padrão.
- flutter_local_notifications 23 exige compileSdk 37 (já instalado no PC). minSdk 24 e targetSdk 36 não mudaram.
## 2026-11-11: perfil do professor, escopo e lançamentos
- **Fontes:** o perfil do professor usa só o Portal do Professor, o eTICKET e o Google Classroom. Fica de fora tudo que não está nesses três sistemas (SouGov, salas, mapa, IA, carteirinha, chat).
- **Notas e faltas pelo app:** tela nativa no app. Ao confirmar, a WebView escondida abre a página oficial de lançamento com a sessão do professor, preenche o mesmo formulário e envia. É o mesmo pedido que o site faria. Nada passa por servidor do app ou de terceiros, e nada fica guardado além do que o portal já guarda.
- **Proteções obrigatórias:** tela de revisão antes de enviar; envio só com toque do professor, nunca automático nem repetido sozinho; depois de enviar, o app lê a página de novo e confere se o portal gravou cada valor; se algo não bater, mostra qual aluno e manda conferir no site.
- Notas e listas de alunos são lidas na hora e não vão para o cache.
- Antes de codar: ver com o professor, com a máscara e sem enviar nada, o quadro de notas e a tela de chamada.

## 2026-11-11: perfil do professor, primeira versão (só leitura)
- "Sou professor" agora entra de verdade: login em duas etapas (Portal do Professor e eTICKET) e o perfil fica guardado. A prévia vermelha saiu.
- Abas do professor: Início (próxima aula, Pendências, saldo, refeição), Horários (todas as turmas), Turmas (cartão por turma e detalhe), Relatórios e RU.
- Pendências: aulas do mês já passadas e sem chamada (da Agenda) e lançamento de notas aberto (de "Minhas turmas" das Notas).
- Lançar chamada e notas, por enquanto, abre a página oficial dentro do app. A tela nativa vem depois, com revisão e conferência.
- Nada de aluno é lido nesta versão: só turmas, horários, totais e situações.
- Os nomes dos relatórios do professor vêm dos endereços, porque na página eles são só ícones. Conferir com o professor.
- O Classroom continua só para aluno: para professor seriam outras consultas e outro escopo.
- A página de login do professor quando a sessão cai não foi vista. A regra trata qualquer endereço do portal com "login" como login.
- Testado em 2026-11-11 no celular do Arthur, com um professor voluntário: login nas duas etapas, Início, Horários, Turmas e Relatórios conferidos com o portal. Sem travamentos.

## 2026-11-11: chamada nativa
- Tela no app: a lista da turma, com todos começando presentes (ou como já está no portal). Tocar no nome marca falta na aula toda; tocar em P1, P2… marca só aquela hora-aula. Falta justificada (`ad`) aparece, mas não se altera.
- Revisão antes de enviar: turma, dia, horas-aula, quantos presentes e quem fica com falta.
- Envio: a WebView escondida abre a página oficial da chamada, clica em cada célula pelo próprio tratador da página (assim o portal registra o período como modificado) e aperta o Salvar do site. O site valida e monta os campos como faria com o professor.
- Se alguma célula não chegar ao estado pedido, nada é enviado. Depois do Salvar, o app lê a chamada de novo e confere aluno por aluno. Sem resposta ou sem conferência, ele diz isso e manda abrir no portal, nunca afirma que deu certo.
- O script de marcação só leva números (ids e períodos). Nomes de aluno ficam na memória da tela e não vão para o cache nem para o log.
- 2026-11-11, primeiro teste com o professor: "não consegui marcar todos", e nada foi enviado (a aula continuou em branco no portal). Causa provável: na WebView escondida, sem tamanho de tela, o clique da página falha e o script inteiro parava. Correção: a WebView ganha tamanho de celular, cada toque é protegido e, se o clique falhar, o app chama a função de troca da própria página e registra o período. Se ainda falhar, a mensagem traz um detalhe técnico (só números e o erro). O script novo foi testado no Chrome, numa chamada real e sem salvar: 104 células, 0 erros, 4 períodos registrados.
- Design refeito depois da crítica do Arthur:
  - Início: cartão "Chamadas pendentes" com o botão "Fazer chamada" em cada aula.
  - Turma: botão principal "Fazer chamada" (abre direto ou deixa escolher a aula) e botões explícitos na lista de aulas.
  - Chamada: passos no topo, botões "Presente | Faltou" por aluno, "por hora-aula" escondido atrás de uma chave, e barra fixa embaixo com o resumo e "Revisar e lançar".

## 2026-11-11: chamada pela página oficial (a nativa saiu)
- Depois de dois testes com o professor, Arthur decidiu: a chamada é feita na página oficial do portal, aberta dentro do app já na aula certa. A tela nativa, o envio pela WebView escondida e a conferência foram retirados do código. O que se aprendeu sobre a página continua em docs/reconhecimento.md.
- Motivos: a interface nativa ficou confusa e o envio falhou nos testes reais ("não consegui marcar todos", nos dois casos sem enviar nada). A página oficial é a que o professor já conhece.
- O app continua mostrando as aulas sem chamada (Início e Turma), com um botão "Fazer chamada" em cada uma. Ele abre a página da aula com uma instrução curta no topo e, ao voltar, relê as pendências.
- Notas seguem o mesmo caminho: "Lançar notas" abre o quadro oficial, com o aviso de não usar "Encerrar" antes da hora.
- Testado com o professor em 2026-11-11: a chamada pela página oficial funcionou e a aula saiu das pendências ao voltar.

## 2026-11-13: login automático no Android (muda a regra 2)
- Pedido do Arthur: parar de fazer login no Portal toda hora, como acontece na versão de iPhone do amigo. No vídeo, a versão de iPhone é um site (`ufac-plus-ios.pages.dev`, Cloudflare Pages) com formulário próprio: CPF e senha são digitados no site dele, não na página da Ufac. Esse modelo quebra as regras 1 a 3 e não foi copiado.
- Escolha do Arthur entre três opções: senha guardada no celular. Como funciona:
  - Na tela de login, a chave "Entrar sozinho quando a sessão cair" vem ligada. Quando a pessoa aperta Entrar na página oficial, a página avisa o app (`loginDigitado`) e, se o login der certo, o CPF e a senha vão para o cofre (`lib/session/credenciais.dart`).
  - Quando uma leitura escondida cai na página de login, o app preenche o formulário oficial (portal: `j_username`/`j_password`; eTICKET: `cpf`/`password`), aperta Entrar e volta para a página pedida.
- Limites:
  - Uma tentativa por leitura. Se voltar para o login, marca a senha como recusada e para de tentar até um novo login à mão.
  - Com CAPTCHA, não preenche nada (regra 1).
  - Os valores entram no script como texto JSON.
  - Nada vai para log.
  - "Sair" (que apaga o cofre inteiro) e "Esquecer senha salva", nas Configurações, removem tudo.
- O selo da tela de login muda conforme a chave: "a senha fica cifrada só neste celular" ou "sua senha não passa pelo app".

## 2026-11-14: um repositório só, público, na organização ufac-plus
- `ufac-plus/ufac-plus` (público) junta tudo: Releases, Issues, site do GitHub Pages, `android/`, `iphone/`, `docs/` e `CLAUDE.md`. Arthur e Matheus são donos da organização.
- O código do Android entrou como uma foto atual, num commit só. O histórico privado fica arquivado em `ufac-plus/ufac-plus-antigo`, porque pode ter dados antigos.
- Os APKs já instalados procuram atualização no endereço antigo (`arthurleticiaclaude/ufac-no-bolso`). O GitHub redireciona pelo número interno do repositório, por isso esse nome nunca pode ser recriado. Da 0.1.11 em diante, o app usa `ufac-plus/ufac-plus`.
- Releases: `UFAC+ Android 0.1.x` (tag `v0.1.x`, sempre a Latest, com o `.apk`) e `UFAC+ iPhone 1.x` (tag `iphone-v1.x`, sempre `--latest=false`).
- O site (`ufac-plus.github.io/ufac-plus`) mostra primeiro a versão do celular de quem abre (Android ou iPhone).
- Commits no repositório público usam o e-mail anônimo do GitHub (`…@users.noreply.github.com`).

## 2026-11-14: professor em âmbar, telas do professor reorganizadas e aba Biblioteca
- **Cor do professor:** o vermelho deu lugar ao âmbar da Ufac (`#F2A516` claro, `#F5B23A` escuro), o mesmo do botão Mostrar QR do aluno. Sobre o âmbar o texto é escuro (`#1A1300`); o botão de destaque, que no aluno é âmbar, vira escuro no professor para não sumir no cartão; os botões de texto e as chaves do Material usam o tom escuro da aba ativa (`#8A5300`), porque âmbar sobre branco não passa no AA. O vermelho volta a ser só "perigo". Contraste conferido em `test/contraste_test.dart` (as quatro paletas).
- **Telas do professor:** cartão com Turmas, Alunos e Semestre; "Próxima aula" com a turma separada; "Para fazer" junta chamadas pendentes e notas abertas, cada uma com o botão da ação; na turma, números no topo, botões grandes e cada aula do mês com o botão na própria linha. A ação "Fazer chamada" é sempre âmbar.
- **Faixas da Início:** viraram um item só, colado ao cabeçalho. Antes, as faixas escondidas deixavam um vão no topo (no aluno e no professor).
- **Biblioteca (só aluno, decisão de Arthur):** a aba Biblioteca entra no lugar de Relatórios na barra; Relatórios vai para o Menu. A aba pesquisa no acervo, mostra os exemplares (localização e situação), o histórico de empréstimos (salvo no celular, relido ao abrir a aba no máximo a cada 6 horas) e abre Renovação e Reservas na página oficial: quem renova ou reserva é a pessoa, no site. O professor continua com Relatórios na barra.
- **Cardápio no formato novo (issue #1):** desde 12/11/2026 o eTICKET publica um item por linha (com `<br>`), rótulos como "SALADA:" e uma saudação no fim. O Android agora guarda as quebras de linha e separa os itens igual ao app do iPhone: frase com vírgulas ou uma linha por item, rótulo em "Salada: …", sem saudação nem "<3".

## 2026-11-14: conectar só o Portal ou só o eTICKET
- No login em duas etapas, cada etapa tem o botão **Pular** (não dá para pular as duas). Serve para quem só usa o RU, ou não usa o RU.
- O que foi pulado fica guardado no cofre (`sistemas_pulados`) e o app não lê nada daquele sistema: nem ao abrir, nem ao voltar. No lugar dos dados aparece um convite para conectar ("eTICKET não conectado" no cartão do RU; "Portal do Aluno não conectado" na Início).
- Para conectar depois: o próprio botão do cartão, ou **Configurações › Contas da Ufac**. Um login que dá certo naquele sistema desfaz o "pular". "Sair" apaga a escolha.

## 2026-11-21: iPhone 1.5 — refeições depois do jantar (issue #21)
- Depois do fim do jantar (19h30), a próxima refeição é o **café de amanhã** (`proximaRefeicao` devolve `amanha: true`). A página do eTICKET não tem data, então a Início mostra "Amanhã · Café · 6h30" e "O cardápio do café de amanhã ainda não saiu", nunca os itens do café de hoje. A aba RU abre no Jantar e diz que as refeições de hoje já foram servidas.
- De manhã cedo o eTICKET pode ainda mostrar o texto de ontem. O app guarda a última leitura do dia anterior (`anterior`); num dia novo, uma refeição com texto igual ao de ontem, lido antes do início dela, é lida de novo a cada abertura e aparece com o aviso "Igual ao de ontem; o eTICKET pode ainda não ter atualizado." Lido depois do início, conta como certo (o café costuma repetir; o aviso nunca esconde os itens).

## 2026-11-21: iPhone 1.5 — faltas pela carga horária de cada disciplina (issues #22 e #13)
- O Regimento Geral da Ufac (arts. 314, I, e 320, II) reprova quem não tem 75% de frequência nas atividades programadas. O portal conta as faltas por hora-aula (uma por período da chamada).
- Em vez de uma tabela com as disciplinas de todos os cursos, o app usa a "Carga Horária Semestral" da página da turma, lida uma vez por disciplina e guardada. Fórmula: permitidas = arredondar para baixo(carga × 16 / 60), que mantém a decisão de Arthur (60 h → 16, a 17ª reprova) e acompanha a carga: 30 h → 8, 45 h → 12, 75 h → 20, 90 h → 24. É o mesmo que 25% das aulas programadas, supondo 16 semanas por crédito de 15 h.
- A frequência em porcentagem usa a mesma base, arredondada para baixo (75% exatos no limite). Sem a carga, o app usa 16 e diz que é estimativa.
- Em aberto: nenhuma norma pública diz se a base é a carga (60 h → 15) ou as aulas programadas (64). Se a Prograd disser outra coisa, muda só `faltasPermitidas`/`aulasProgramadas` em `iphone/web/src/lib/dominio/academico.js`. O Android continua com 16 fixo.

## 2026-11-21: iPhone 1.5 — feriados, avisos e Créditos
- 17/11/2026 (Tratado de Petrópolis) foi comemorado em **19/11**, pela Lei estadual 2.126/2009 (Decreto 11.809/2025; Portaria TJAC 6569/2025). Em 2027 entraram só as datas fixas por lei que não dependem do decreto anual (23/01, 15/06, 05/09, 28/12); 20/01, 08/03 e 17/11 esperam o decreto de 2027 (issue #11).
- Em feriado (não ponto facultativo) a Início pula a aula, o .ics do Calendário tira o dia (EXDATE) e o Worker não manda o aviso de aula: o iPhone manda as datas de feriado dos próximos 120 dias (dado público) como `pausas`.
- Configurações › Créditos: quem faz o UFAC+ e o que cada um fez, com o mesmo texto do site.
- Worker: limite de 30 pedidos/min por IP em `/google/*` (Rate Limiting do Workers, com contador em memória de reserva); `localhost` só com `DEV_LOCAL=1` (issue #12).

## 2026-11-23: Android — gastos do RU por mês (issue #18)
- A versão do iPhone ainda não tem essa tela (só as listas de Refeições e Recargas), então o Android é o primeiro. Nenhuma requisição nova: o Histórico de uso ganhou a aba **Gastos**, montada só com as duas páginas do histórico do eTICKET que o app já lê.
- Um cartão por mês, do mais recente ao mais antigo: "Gasto em refeições" (soma dos valores, com a quantidade de refeições) e "Recarregado" (soma e quantidade de recargas). Rodapé: "Soma o que aparece no histórico do eTICKET."
- Linha sem data legível (dd/mm/aaaa) fica de fora; linha sem valor conta na quantidade, mas não soma. O app não filtra por Status/Situação, porque as fixtures só têm "Exemplo" e não sei quais valores reais existem (ex.: recarga não paga). Se aparecer um status de cancelamento, filtrar em `gastosPorMes` (`lib/data/historico.dart`).

## 2026-11-24: Android — vírgula do saldo (issue #5)
- O texto do saldo sempre foi "R$ 12,50", sem espaço. A causa é a Plus Jakarta Sans: a vírgula tem margens laterais largas, maiores à esquerda, e no tamanho do saldo (38 px, peso 800) sobravam de 10 a 16 px a mais que entre dois dígitos.
- `spanMoeda` (lib/ui/componentes.dart) encurta o caractere antes da vírgula (−0,08 do tamanho da fonte) e a própria vírgula (−0,05); vale também para o ponto do milhar. O texto lido pelo leitor de tela não muda.
- `test/moeda_test.dart` desenha o saldo com a fonte de verdade e mede os vãos em pixels, dígito a dígito. Só o saldo grande usa o ajuste; nos textos pequenos a diferença não aparece.

## 2026-11-24: Android — eTICKET instável (issue #3)
- O iPhone contorna no Worker (servidor), repetindo cada salto com conexão nova; isso não existe no Android, que fala direto com a Ufac pela WebView. O equivalente seguro aqui: cada leitura do eTICKET tem até 3 tentativas, de 6, 8 e 9 s (o prazo vale para a navegação inteira, e num 4G lento a última precisa de folga), cada uma numa WebView nova, com 1 s de espera entre elas (no máximo 25 s, como no iPhone; antes eram 20 s numa tentativa só). As WebViews dividem a mesma pilha de rede do Chromium, então a repetição ajuda mais com as conexões que não respondem do que com o IP de certificado errado: conferir no celular. O Portal continua com uma tentativa de 20 s, como no iPhone.
- Certificado errado (o IP `.8` entrega o do portal): a WebView recusa sempre (`ServerTrustAuthResponseAction.CANCEL`) e a tentativa conta como "sem resposta". Antes, o Android recusava em silêncio e a página de erro chegava como se o eTICKET estivesse logado. Nunca se aceita certificado inválido.
- Uma tentativa que já enviou o login automático não se repete, para a senha não ir duas vezes. Sem resposta não marca a sessão como expirada: o app segue com os dados salvos.
- `lib/pdf/baixar_pdf.dart` não muda: os PDFs vêm do Portal (portal.ufac.br), não do eTICKET. A correção definitiva continua sendo da Ufac (NTI).

## 2026-11-24: Android — Editais e Mapa do campus (issue #23, seções 3 e 4)
- Menu › **Editais**, com três abas: **Proaes** (bolsas e auxílios), **Prograd** e **Proex** (extensão, cultura e esporte; a Proex responde na mesma API pública do Plone em `www3.ufac.br/proex/@search`). Sem login e sem cookies (HttpClient do Dart), só links `https://www3.ufac.br/`, cada edital abre no navegador. Cache de 6 h no SQLite por pró-reitoria; pasta do ano vazia → ano anterior (virada do ano no fuso de Rio Branco). "Limpar dados salvos" e "Sair" apagam esse cache.
- Menu › **Mapa do campus** abre `sistemas.ufac.br/mapa/` no Chrome (`LaunchMode.externalApplication`), nunca numa WebView do app: o site é pesado e, dentro do app, disputava memória e processamento com a WebView escondida da Ufac, o que deixava o mapa travado. O Chrome tem motor próprio, aceleração gráfica e cache do site.

## 2026-11-23: Android 0.1.14 — paridade com o iPhone 1.5 (refeito sem o PC)
- O branch `android-paridade-iphone` original ficou só no PC (não chegou ao GitHub). Foi refeito a partir do iPhone, sem Flutter local; os testes e o APK passaram a sair do robô `.github/workflows/android.yml` (guia em `docs/compilar-no-github.md`).
- Feriados: as mesmas decisões do iPhone em 21/11 (19/11/2026 e as datas fixas de 2027). Ainda **não** portado: a Início pular a aula em feriado.
- Refeições: depois das 19h30 a Início mostra "Amanhã · Café" e nunca os itens lidos hoje; a aba RU abre no Jantar com "as refeições de hoje já foram servidas". Ainda **não** portado: o aviso "Igual ao de ontem".
- Faltas: a mesma fórmula do iPhone (`faltasPermitidas`, `aulasProgramadas` em `lib/data/academico.dart`), substituindo o "16 fixo" (que continua como estimativa sem carga). A carga horária, que já era extraída mas não era usada, passa a ser lida uma vez por disciplina na página da turma e guardada. Notas mostram "Frequência X% · carga de Y h · a Nª falta reprova".
- Exame: "Para passar, você precisa de pelo menos X no exame", com a regra do iPhone (`exameDaDisciplina`).
- Menu: "Mapa do campus" (`https://sistemas.ufac.br/mapa/`), para aluno e professor.

## 2026-11-23: Android 0.1.14 — ajustes pedidos por Arthur depois do primeiro teste
- **Faltas:** as disciplinas de Direito têm **72 h** e a 17ª falta reprova; o app dizia "a 20ª" (supunha 60 h → 16). A referência passou a ser 72 h → 16 (`cargaReferenciaFaltas` em `config.dart`): 36 h → 8, 54 h → 12, 108 h → 24; frequência sobre carga × 8/9. O iPhone ainda usa 60 h.
- **Semestres anteriores:** a tela Notas ganhou a pílula do semestre e a folha com todos os semestres, como no iPhone. A lista sai da mesma página de Notas (sem pedido a mais); um semestre anterior só é lido quando escolhido, fica no cache e só é relido ao puxar para atualizar nele. Substitui a decisão antiga "notas só do semestre atual".
- **Mapa do campus:** abre numa aba do Chrome por cima do app (Custom Tab, `LaunchMode.inAppBrowserView`), porque na WebView do app o mapa ficava travado; a `TelaSiteOficial` fica de reserva se o celular não abrir a aba.

## 2026-11-24: robô publica a Release do Android (só no modo oficial)
- Arthur está sem o PC e pediu para publicar pelo GitHub. Sem a chave de assinatura não há como sair um APK que instale por cima, então a 0.1.14 oficial espera a chave entrar nos Secrets do repositório (guia em `docs/compilar-no-github.md`). A chave não tem cópia acessível pelo celular; o backup de `docs/publicar.md` continua pendente.
- Com a chave cadastrada, o job "Publicar Release" do `android.yml` cria a `vX.Y.Z` como Latest com o APK oficial (assinatura conferida pela SHA-1) e as notas de `docs/notas-android/vX.Y.Z.md`. Só em push ao `main` ou ao `android-paridade-iphone`; nunca regrava uma Release existente. Autorizado por Arthur ("pode publicar").
- O `android-paridade-iphone` é a 0.1.14 oficial (decisão de Arthur). Entrou nele a correção da vírgula do saldo (issue #5): `TextoMoeda` aperta o espaço em volta da vírgula em 8% do tamanho da letra.

## 2026-11-24: as três branches do Android juntas no main
- Havia três branches fazendo a paridade com o iPhone ao mesmo tempo: `android/issues-nov` (Matheus, PR #24), `android-paridade-iphone` (sessão do Claude de Arthur, sem o PC) e `claude/blissful-lovelace-…` (uma parte das mesmas issues).
- **Base:** a PR #24 do Matheus, a mais completa (#2, #3, #5, #13, #17, #18, #21, #22, #23). Nos arquivos em conflito ficou a versão dela.
- **Da `android-paridade-iphone` entraram:** o robô do GitHub (`.github/workflows/android.yml`, `docs/compilar-no-github.md`, `tools/configurar_assinatura_github.ps1`), as notas da 0.1.14, a referência de **72 h** para as faltas (decisão de Arthur: `cargaReferenciaFaltas` em `config.dart`; 36 h → 8, 72 h → 16, 108 h → 24) e o **Mapa numa aba do Chrome** por cima do app (`abrirForaDoApp(abaPorCima: true)`, com o navegador como reserva). O resto dela era a mesma coisa feita de outro jeito e ficou de fora, com os testes próprios.
- **Robô, modo teste:** passa a usar o `UFAC_TESTE=1` do Matheus no `build.gradle.kts` ("UFAC+ Teste", identificador `….teste`), em vez de editar arquivos na hora (o rótulo do app virou `${rotuloApp}` e a edição antiga quebraria).
- A `claude/blissful-lovelace-…` não tinha nada que as outras duas não tivessem; não foi juntada.
- O iPhone ainda usa 60 h como referência das faltas: falta alinhar.

## 2026-11-24: Mapa do campus feito pelo app
- O site oficial (`sistemas.ufac.br/mapa/`) é lento no celular por causa dele mesmo: usa o `tailwindcss.min.js` (a versão "de rascunho" do Tailwind, ~280 KB, que monta o visual no aparelho), Leaflet com camadas do Google e do OpenStreetMap, e fica no servidor instável do eTICKET (issue #3). Nem a WebView do app nem a aba do Chrome resolvem isso.
- O app agora desenha o mapa (`flutter_map`) com a lista pública de prédios do próprio site: `/mapa/api/locais/?campus=SEDE` (114 prédios, com código, setor, categoria, horário, acessibilidade e coordenadas; sem login, sem cookies). Guarda por 7 dias; se a Ufac não responder, usa o que tem salvo. Tenta até 3 vezes, com prazos curtos.
- O fundo do mapa vem do OpenStreetMap (como no site oficial), com o crédito na tela. Não vai nenhum dado da pessoa: só os quadradinhos do mapa da região do campus.
- Busca sem acento por nome, código ("A05"), setor ou tipo; a ficha mostra horário, acessibilidade e "Como chegar" (Google Maps, a pé). Dois campi, com seletor no topo: Rio Branco (Campus Sede, 114 prédios) e Cruzeiro do Sul (Campus Floresta, 27), cada um guardado à parte.

## 2026-11-24: seletor de semestre aparece também com dados antigos
- Quem atualizou da 0.1.13 tinha as notas salvas sem a lista de semestres, e a pílula de trocar semestre só aparecia depois de puxar para atualizar (sem nada avisar). Agora: ao abrir o app com esse cache antigo, o Portal é lido uma vez; e a pílula aparece sempre que há um semestre — se a lista ainda não foi lida, tocar nela lê a lista e então abre a folha.

## 2026-11-26: iPhone 1.8 — barra de abas até o fim da tela, Editais com horas complementares e aviso de monitoria
- **Barra de abas (iPhone 15 Pro Max, iOS 26):** no print real a barra terminava 71 pt antes da borda de baixo. Duas causas: (1) a meta `apple-mobile-web-app-status-bar-style="black-translucent"` encolhe a área do app instalado em 59 pt no iOS 26.x (WebKit 301994/317153), deixando uma faixa preta inalcançável; (2) a pílula somava `calc(var(--inset-baixo) + 4px)` (38 pt com o inset de 34 pt, ou 12 pt sem inset). A meta `black-translucent` saiu (o `theme-color` claro/escuro é definido antes do primeiro desenho) e, na 1.8.1, a barra voltou ao desenho de cápsula arredondada em Liquid Glass (`border-radius: var(--raio-pilula)`, borda especular e lente deslizante), descida para `--abas-baixo: max(4px, calc(var(--inset-baixo) - 24px))` (10 pt no iPhone 15 Pro Max em tela cheia, 4 pt sem inset). Quem já instalou o app pode precisar remover o ícone e adicionar de novo (Compartilhar › Adicionar à Tela de Início) para o iOS reler a configuração; `medirFalta()` continua como proteção.
- **Editais:** entrou a Proex (paridade com o Android). Filtro "Horas complementares": a Ufac não escreve as horas no título, então o app mostra só a faixa típica da categoria (monitoria e PET ~30 a 60 h por semestre; extensão ~30 a 60 h; evento ~10 a 40 h pelo certificado; cultura/esporte ~15 a 30 h), sempre como estimativa. Horas escritas no edital (com "certificado de" ou "carga horária de", fora "semanais") valem mais. Auxílios, transporte, moradia e cadastros não rendem horas. O aproveitamento real é o do PPC de cada curso.
- **Aviso de bolsa de monitoria (Prograd):** o Worker confere a lista pública da Prograd no máximo a cada 6 h, só se houver alguém com o aviso ligado, e manda push quando aparece edital de monitoria/monitores/Promaed que ainda não tinha sido visto. A 1ª leitura só marca o que já existe. No KV ficam só o "sim" da inscrição e os endereços públicos já vistos (`meta:monitoria_prograd`).
- **Issue #22:** faltas permitidas com a referência 72 h → 16 (como no Android): 36 h → 8, 54 h → 12, 60 h → 13, 108 h → 24.
- **Issue #4:** se o Chaves do iCloud preenche o item de outro sistema ("· eTICKET" na etapa do Portal, ou o contrário), a senha é esvaziada e o app avisa, para nunca enviar a senha ao sistema errado.
- **Issue #8:** Biblioteca mostra "Meus empréstimos" (histórico lido do JSON do site, cache de 6 h) e links para Meu Espaço, Renovação e Reservas no site oficial. Na 1.8.2: o Worker para antes de seguir `/biblioteca/login.action → /biblioteca/logout.action` (que apagava a sessão do Portal e caía em `pesquisar.action` com 200, escondendo a queda de sessão), descarta `JSESSIONID` anônimo/antigo de `/biblioteca/` ao entrar (`X-Nova-Biblioteca` e no login do Portal), a pesquisa pública não mexe em `X-Sessao`, o extrator aceita `rows: null` quando não há empréstimos e, se o site oficial responder `/biblioteca/500.action` ("Requisição Incompleta") mesmo após abrir Meu Espaço › Histórico, a tela explica o motivo sem exibir falha genérica.
- **Issue #14:** o cartão do RU avisa "Saldo baixo" com R$ 2,00 ou menos (chave nas Configurações, ligada por padrão).

## 2026-11-24: faltas no Direito, explicado por Arthur
- A regra é 75% de frequência, e o limite de **16 faltas** vale para as disciplinas de Direito (72 h). No Direito há, em tese, duas aulas por noite (de 1h40; Arthur vai conferir se não são 1h30), e cada aula conta como uma falta na chamada. Por isso o Android usa 72 h → 16 (`cargaReferenciaFaltas`), e o iPhone também, desde a 1.8 (issue #22).

## 2026-11-24: organização do repositório
- As branches `android-paridade-iphone`, `android/issues-nov` e `claude/blissful-lovelace-…` foram apagadas no GitHub (já estavam no `main`). Só existe o `main`.
- O robô publica a Release só a partir do `main` (tirada a menção à branch apagada).

## 2026-11-24: Android 0.1.15 — o que faltava do iPhone
- **Feriado:** `proximaAula` pula o dia de feriado (não o ponto facultativo), como o iPhone: a faixa diz "Sem aulas" e o cartão não pode dizer "hoje às 19h".
- **Número interno do Portal:** além do `input#matricula`, aceita uma lista de seleção (opção escolhida) e, sem o campo, o número dos links `?matricula=` quando todos apontam para o mesmo.
- **Senha vencida:** página `portal.ufac.br/usuario/usuario/…` vira `EstadoPagina.trocarSenha`; a leitura conta como sessão vencida, não tenta o login automático de novo, e a Início mostra "O Portal está pedindo para você trocar a senha" com o botão para a página oficial. Some quando uma leitura do Portal dá certo.
- **Registro de eventos** (`lib/data/registro.dart`): só leituras que falham e o login automático recusado, até 60, anonimizados (sem números longos, CPF, e-mail nem parâmetros de endereço). Vai no "Relatar um problema" junto com o estado do app; "Sair" apaga.
- **Créditos** em Configurações, com o mesmo texto do iPhone e do site.
- A revisão de visual do iPhone 1.4 (vidro, tipografia do iOS) não foi copiada: o Android segue o Material 3 e os tokens da seção 6 do `CLAUDE.md`.

## 2026-11-26: Android 0.1.15 — o que veio do iPhone 1.8
- **Saldo baixo (#14):** o cartão do RU mostra "Saldo baixo" com R$ 2,00 ou menos (`limiteSaldoBaixo`), chave em Configurações ligada por padrão.
- **Editais:** a mesma regra de horas complementares do iPhone (`lib/data/editais_horas.dart`): horas escritas no edital ("certificado de", "carga horária de", fora "semanais") valem; senão, a faixa típica da categoria, sempre como estimativa; auxílios, vagas e cadastros não rendem horas. Filtros "Horas complementares" e, na Prograd, "Monitoria". O `Edital` passou a guardar a descrição do site.
- **Aviso de monitoria:** o iPhone manda push pelo servidor do Matheus. O Android não tem servidor (regra 3) nem roda nada em segundo plano nos sites da Ufac, então confere a lista pública da Prograd **ao abrir o app**, no máximo a cada 6 h e só com o aviso ligado (desligado por padrão). A 1ª leitura só marca o que existe; edital novo vira uma faixa na Início.
- **Biblioteca (#8):** `rows: null` é lista vazia; a WebView nunca segue `/biblioteca/logout.action`, que derrubava a sessão do Portal (a leitura conta como sessão vencida).
- A barra de abas em vidro do iPhone 1.8.1 e o problema do Chaves do iCloud (#4) são só do iPhone.

## 2026-11-28: Android 0.1.16 — login automático que funciona (issue #26)
- **Captura:** o script da página oficial passa o CPF e a senha ao app a cada mudança nos campos (digitação, preenchimento automático do Android e um conferir a cada 1,5 s), e não só no `submit`, quando a página já está saindo e a mensagem podia se perder. Continua só na memória até a Ufac aceitar o login; nunca em log, registro ou relato.
- **Recusa de verdade:** voltar ao login depois do envio automático só desliga o login automático se a Ufac disse que a senha está errada (Portal: `?error=`; eTICKET: mensagem de erro no formulário). Antes, qualquer retorno passageiro desligava até fechar o app.
- **Páginas oficiais na tela:** `EntradaAutomatica` preenche e envia uma vez o login que aparece na tela de login ("Entrar de novo") e na `TelaSiteOficial` (Relatórios, Matrícula, chamada…), com "Entrando com a senha guardada…". Se a Ufac recusar, mostra o formulário. O que a pessoa digita na `TelaSiteOficial` também é guardado. Nunca com CAPTCHA (o script confere antes).

## 2026-11-28: Android 0.1.16 — feriados de 2027 (issue #11)
- Entram no Android as mesmas 4 datas que o iPhone já tinha: 23/01 Dia do Evangélico (sábado), 15/06 Aniversário do Acre (a Lei 2.126/2009 não adia), 05/09 Dia da Amazônia (domingo) e 28/12 Aniversário de Rio Branco (lei municipal). São as que não dependem do decreto anual.
- Ficam de fora até o decreto estadual de 2027 (costuma sair em dezembro): 20/01 Dia do Católico, 08/03 Dia da Mulher e 17/11 Tratado de Petrópolis, que caem em dia útil e podem ser adiados para a sexta. A issue #11 fica aberta para isso.

## 2026-11-28: Android 0.1.16 — lembrete de refeição (issue #14)
- **O quê:** aviso local 15 min antes do café, do almoço ou do jantar escolhido em Configurações, de segunda a sexta. Desligado por padrão; ao ligar, o almoço já vem marcado.
- **Agenda:** os próximos 14 dias de uma vez, refeita a cada abertura do app e a cada leitura do saldo; cancelada ao desligar e no "Sair". IDs próprios (a partir de 7200), separados dos avisos do Classroom (7100–7106). Nada roda em segundo plano nos sites da Ufac e nada sai do celular.
- **Feriados:** pula os feriados da lista local; ponto facultativo (Carnaval, Corpus Christi) mantém o lembrete, porque pode haver aula.
- **Texto:** só o horário da configuração ("Horário do almoço no RU: 11h às 14h."), nunca que o RU está aberto. Com o aviso de saldo baixo ligado e saldo de R$ 2,00 ou menos, acrescenta "Saldo baixo, recarregue." — sem valor, matrícula ou QR.
- **Alarme exato:** ao ligar, o app pede a permissão `SCHEDULE_EXACT_ALARM`. Se a pessoa negar, agenda com alarme inexato e avisa que pode atrasar alguns minutos.

## 2026-11-28: Android 0.1.16 — calendário acadêmico (issue #16)
- **Fonte:** Calendário Acadêmico 2026.2 e 2027.1 da graduação, Resolução Consu nº 296, de 29/09/2026: o mais recente na página de calendários da Ufac, sem reprogramação em 28/11/2026.
- **Lista local** (`lib/data/calendario_academico.dart`), escolha de Arthur: sem `datas.json` no GitHub. Se a Ufac reprogramar, a correção vai numa versão nova do app.
- **O que entra:** pedido de matrícula, ajuste, trancamento, início e fim das aulas, exames finais, recessos e os dias sem aula que o calendário marca (Carnaval, 08/03/2027, 27/03/2027, Corpus Christi, Dia do Servidor). Ficam de fora as rotinas das coordenações e dos docentes.
- **Erros do próprio PDF:** o fim de 2026-2 aparece com "108" e "106" dias letivos, e o de 2027-1 com "108" contra 106 na tabela; as datas são as mesmas, então o app só mostra a data. Na linha de trancamento de 2027-2, o PDF diz "no 1º semestre" (erro de cópia): o app mostra só "Trancamento de matrícula".
- **Tela:** no Menu, com a fonte, a data da conferência e o botão "Abrir o PDF oficial". Semestres já encerrados somem.
- **Aviso:** faixa na Início na véspera do começo de cada etapa e na véspera do último dia de cada prazo, com chave em Configurações (ligada por padrão). Dias sem aula não repetem o aviso de feriado.
- **Ainda não mudou:** os dias sem aula do calendário não entram em `semAulaPorFeriado` (Próxima aula e lembrete de refeição seguem só a lista de feriados), e o 19/11/2026, que o calendário não marca, continua como feriado.
- **iPhone 1.10 (Matheus, 04/12/2026):** o mesmo calendário, porte direto (`iphone/web/src/lib/dominio/calendario.js`, mesmas datas e textos): item "Calendário acadêmico" no Menu (aluno e professor), faixa da véspera na Início do aluno com "Ver" e chave "Avisar sobre o calendário acadêmico" em Configurações (ligada por padrão, só na tela, sem notificação). O PDF oficial abre no Safari.

## 2026-11-29: Android 0.1.16 — widget "Aulas de hoje" (issue #15)
- **Como:** `home_widget` só como ponte e widget nativo em Kotlin (`WidgetHorarios.kt`). O app monta em Dart, dia a dia, os próximos 60 dias (validade de cada aula e feriados já resolvidos, `lib/data/widget_horarios.dart`) e grava num arquivo do próprio app; o widget só lê a data de hoje. Sem rede, sem tarefa nos sites da Ufac.
- **O que mostra:** "Hoje · [data]" e as aulas em ordem (horário em negrito e disciplina), sem contagem regressiva. Estados: "Ainda não li seus horários…", "Sem aula hoje.", "Feriado · [nome]. Sem aulas." e "Abra o UFAC+ para atualizar os horários." (depois de 60 dias sem abrir o app). Nunca matrícula, QR, saldo ou CPF.
- **Atualização:** ao abrir o app e a cada leitura dos horários (o widget escuta os repositórios). "Sair" e "Limpar dados salvos" zeram as aulas, e o widget volta para "Ainda não li seus horários". O Android relê o arquivo a cada 30 min (o mínimo), para trocar de dia depois da meia-noite.
- **Tema:** cores dos tokens do app em `values/` e `values-night/` (segue o tema do celular). Para professor, mostra as aulas do Portal do Professor, com as mesmas cores.
- **Receiver exportado**, como pede o `home_widget`: um pedido de fora só faz o widget reler o arquivo local.

## 2026-11-29: Android 0.1.16 — Biblioteca: prazo do site e "Lembrar devolução" (issue #8)
- **Erro achado com empréstimo real:** o livro com Arthur aparecia "Devolvido". O campo `dataEntrega` do histórico, no empréstimo ativo, é o PRAZO (retirada 24/11/2026, `dataEntrega` 04/12/2026), e o app lia como data de devolução. Reproduzido com teste antes de corrigir.
- **Regra nova:** "Com você" = `dataEntrega` vazia ou de hoje em diante (o prazo, mostrado como "devolver até"). Data que já passou = "Devolvido". Ainda não confirmado: se, na devolução, o site troca o campo pelo dia real, e como aparece um livro atrasado (hoje ele apareceria como "Devolvido"). Conferir quando Arthur devolver o livro.
- **Lembrar devolução** (decisão de Arthur em 28/11/2026: usar o prazo do site, em vez de a pessoa digitar): botão em cada livro "Com você"; avisa 2 dias antes, às 9h. Sem prazo no site, a pessoa escolhe a data. O app nunca calcula prazo. Se faltam menos de 2 dias, não agenda e diz até quando devolver.
- **Agenda:** IDs a partir de 7300 (Classroom 7100–7106, refeição 7200–7241). Guardado no cofre do celular; a cada leitura do histórico segue o prazo novo (renovação) e larga o livro devolvido; refeita ao abrir o app; "Sair" apaga. A renovação dentro do app continua parada.

## 2026-12-03: Android 0.1.16 — varredura final (Etapa 6) e versão
- **Verificado:** análise sem erros, 272 testes (sem os visuais), instalação por cima, nenhum travamento no registro e 19 lembretes de refeição agendados na hora exata. Arthur percorreu o app no celular e aprovou.
- **Não verificado:** reinício do celular depois da instalação (o aparelho não foi religado nesse intervalo), chegada de um aviso de refeição, aparência do livro depois da devolução e perfil de professor com conta real nesta versão.
- **Conhecidos, sem correção nesta versão:** o widget, a "Próxima aula" e o lembrete de refeição ainda não consideram o recesso e as férias (23/12/2026 a 15/02/2027); com duas datas do calendário na mesma véspera, a Início avisa só a primeira; "Classroom: falha ao atualizar (HttpException)" aparece de vez em quando (não reproduzida em nova rodada de aberturas, sem causa provada); 14 testes de imagem falham igualmente na `main`.
- **Versão:** 0.1.16+17.

## 2026-12-03: Android 0.1.16 — PDF entra sozinho quando a sessão cai (issue #26)
- **Depuração no celular** (registro temporário só com etapa e verdadeiro/falso, removido): o login automático em segundo plano funcionou. Com a sessão do Portal vencida, o app enviou a senha guardada e leu as Notas sem pedir nada.
- **Falha achada no código e reproduzida com teste:** o download de PDF não passava pelo login automático; com a sessão vencida, pedia "entre no Portal". Agora lê o Portal em segundo plano (que entra com a senha guardada) e baixa de novo, uma vez.

## 2026-12-03: Android 0.1.16 — login automático do eTICKET (issue #26)

- Testado no celular encerrando só a sessão do eTICKET. O aviso de "página carregada" chegava com o documento em branco e o formulário só aparecia cerca de 0,7 s depois; o app desistia. Agora espera o formulário (até uns 6 s) e envia uma única vez (`EnvioDoLogin`, usado na leitura escondida e nas páginas abertas na tela).
- Com isso, o envio chegou ao eTICKET e o site respondeu "inválido" para a senha guardada. A causa dessa recusa ainda não está confirmada.
- Senha recusada passa a valer por site e fica registrada no cofre: não é reenviada ao reabrir o app e não desliga o login automático do outro site. Entrar à mão de novo libera.

## 2026-12-03: Android 0.1.16 — widget "UFAC+ hoje" (issue #15)

- Mostra um destaque (aula agora ou a próxima), o resto do dia, a próxima refeição com o cardápio (só o lido no próprio dia) e até 3 avisos: livro da Biblioteca, atividades do Classroom e o próximo dia sem aula. O tamanho escolhido na tela inicial decide o que cabe.
- Saldo do RU, matrícula e QR ficam de fora: a tela inicial qualquer um vê.
- Dias sem aula no widget: lista de feriados do app mais o calendário da Ufac (dias sem aula e recesso até a "Volta às aulas"). "Próxima aula" da Início e lembretes de refeição ainda não usam o calendário.

## 2026-12-03: Android 0.1.16 — eTICKET entra sozinho (teste no celular)

- Depois de Arthur entrar à mão no eTICKET (o que regrava a senha), a sessão do eTICKET foi encerrada numa versão temporária: o app esperou o formulário, enviou uma vez e entrou sozinho. A recusa anterior indica que a senha que estava guardada não valia no eTICKET.
- Falta conferir: o Portal entrar sozinho com a senha regravada (há um só par CPF e senha para os dois sites).
## 2026-12-03: estatísticas anônimas de uso (issue #25)
Arthur e Matheus decidiram coletar métricas mínimas para acompanhar o uso, sem dado que identifique a pessoa. Muda a regra 3 do `CLAUDE.md`.
- **O que vai:** um aviso `dia` (no máximo um por dia, ao sair do app) e um aviso `login` (uma vez por instalação). Campos: plataforma, versão, perfil, curso, período e as áreas abertas no dia (sim/não, numa lista fixa). Nada de nome, CPF, matrícula, QR, senha, cookies, notas, faltas, saldo, foto ou ID.
- **Por que sem ID:** "usuários por dia" é a contagem de avisos `dia` do dia, porque cada aparelho manda no máximo um; "quantos já entraram" é a soma dos avisos `login`. Não precisa de identificador nenhum.
- **Onde fica:** no Worker do iPhone (`POST /metricas`; o Android não manda `Origin`, o PWA manda e recebe CORS), num banco D1 com uma tabela só de contadores (`dia, tipo, dimensao, valor, n`). Sem linha por pessoa, sem IP, sem horário. Curso e período são somados juntos (`curso_periodo`); nenhum outro cruzamento, para não apontar alguém num curso pequeno. O campus ficou de fora: o Portal não mostra.
- **Consulta:** `GET /metricas/resumo?dias=30` com `Authorization: Bearer <METRICAS_SENHA>` devolve total de logins, ativos por dia e somas por plataforma, versão, perfil, curso, curso + período e área.
- **Painel:** `https://ufac-plus-ios.ufacplus.workers.dev/metricas/painel` (`iphone/worker/src/painel.js`) mostra o mesmo resumo em cartões e gráficos (7, 30 ou 90 dias). A página não traz dado nenhum: pede a senha das métricas, guarda só no navegador de quem olha e lê o resumo do próprio Worker. Sem nada de fora (CSP com nonce, sem CDN), sem indexação e sem cache.
- **Chave:** "Compartilhar estatísticas anônimas de uso", ligada por padrão (escolha de Matheus), nas Configurações dos dois apps. Desligada, não manda nem guarda nada.
- **Marcas locais fora do que o "Sair" apaga** (Android: `metricas.json` na pasta privada; iPhone: `localStorage`), senão a mesma instalação contaria o login de novo a cada saída.
- Limite de 30 avisos por minuto por IP (`LIMITE_METRICAS`), e o Worker recusa campos fora da lista e curso com números.
- **No ar desde 03/12/2026:** banco D1 `ufac-plus-metricas` criado, migração aplicada, segredo `METRICAS_SENHA` gravado e Worker publicado. Uma cópia da senha fica em `iphone/worker/.dev.vars` (fora do git). Para ver os números: `sh iphone/worker/scripts/ver-metricas.sh` (ou `... 7` para 7 dias). Os apps só começam a mandar avisos na próxima versão (Android 0.1.16 e iPhone 1.9).


## 2026-12-03: Android 0.1.16 — ajustes nas estatísticas anônimas (issue #25)

- Trazidas do PR 27 (Matheus) para a branch, com três ajustes no Android:
  1. As boas-vindas deixaram de prometer "sem servidor, sem enviar nada" e "o app nunca vê nem guarda sua senha".
  2. Nada é enviado antes de a pessoa responder ao aviso único da Início ("Entendi" ou "Desligar") ou mexer na chave. Mais restrito que o combinado (ligada por padrão): quem ignorar o aviso não conta. O iPhone não mudou.
  3. A escolha fica fora do cofre (`metricas.json`): "Sair" não religa o que a pessoa desligou.
- **iPhone 1.9.1 (Matheus, 03/12/2026):** os mesmos dois ajustes (aviso único na Início com "Entendi" e "Desligar", e a escolha no `localStorage`, fora do IndexedDB que o "Sair" apaga). Quem desligou a chave na 1.9 continua desligado e não vê o aviso (`trazerEscolhaAntiga`).
- Limite do "anônimo": com poucos usuários, um dia com um único aviso mostra na prática os dados daquela pessoa.

## 2026-12-03: Android 0.1.17 — uma senha para cada site (issue #26)

- Portal e eTICKET podem ter senhas diferentes (confirmado por Arthur). Com um par só no cofre, a senha de um site era recusada no outro: visto no celular, o Portal estava com a recusa guardada e o eTICKET entrava sozinho.
- Agora cada site guarda a senha digitada na própria página. Sem senha própria, o site tenta a antiga (versões até 0.1.16) ou a do outro, uma vez; se for recusada, para ali.
- Entrar à mão libera a tentativa só naquele site. "Esquecer senha salva" e "Sair" apagam as duas.

## 2026-12-04: iPhone — feriados de 2027 pela Lei 2.126/2009 (issue #11)
- O decreto estadual de 2027 ainda não saiu: o último decreto de feriados no LEGIS é o 11.809/2025 (de 2026), conferido em 04/12/2026. A Portaria do MGI de 2027 também não saiu.
- A Lei estadual 2.126/2009, art. 1º, na redação da Lei 2.247/2009 (https://legis.ac.gov.br/detalhar/274), adia para a sexta só os feriados estaduais que caem de terça a quinta, menos o 15/06. Os decretos de 2025 (11.610/2024) e 2026 (11.809/2025) seguiram essa regra. Por isso as 3 datas que faltavam entram já:
  - 22/01 Dia do Católico (20/01 é quarta; Lei 3.137/2016).
  - 08/03 Dia Internacional da Mulher (segunda, fica no dia; Lei 1.411/2001). O calendário acadêmico da Ufac (Resolução Consu 296/2026) também marca o dia sem aula.
  - 19/11 Tratado de Petrópolis (17/11 é quarta; Lei 57/1965).
- Por enquanto só no iPhone. O Android continua com as 4 datas de 28/11 e fica para o Arthur (issue #11 segue aberta para ele).
- Quando o decreto de 2027 sair (costuma sair na segunda quinzena de dezembro), conferir as 7 datas locais nele.

## 2026-12-04: site — o botão do Android baixa o APK direto

- Pedido de Arthur: o site não deve mandar a pessoa para a página do GitHub para baixar. O botão agora aponta para o arquivo `.apk` e um script troca o endereço pela versão mais nova. Se a consulta falhar, baixa a 0.1.17, que depois se atualiza sozinha.
- O arquivo continua hospedado nas Releases (o site não guarda APKs de 61 MB no repositório).

## 2026-12-04: site — aviso de que o projeto usa o Claude

- Pedido de Arthur, por transparência: cartão nos Créditos e menção no rodapé dizendo que o app e o site foram feitos com a ajuda do Claude (Anthropic), que o app não tem IA nem envia dados ao Claude e que a Anthropic não faz parte do projeto.

## 2026-12-05: iPhone — faltas anotadas pelo aluno
- Alguns professores fazem a chamada no papel e só lançam as faltas no portal no fim do semestre. Até lá o portal mostra poucas faltas (ou nenhuma). Em Notas, cada disciplina do semestre atual ganhou o botão "Anotar falta": dia (hoje ou antes) e quantas faltas, de 1 a 8.
- **Vale o maior número** entre o portal e a soma das anotações, nunca a soma dos dois: quando o professor lança, as mesmas faltas entram no portal e seriam contadas duas vezes. Empate fica com o portal. Abaixo da barra aparece "No portal: X · Anotadas por você: Y" e de onde veio o número. Risco aceito: se o professor lançar só parte das faltas, a conta pode sair menor.
- O portal conta uma falta por hora-aula. A quantidade começa pela sugestão do quadro de horários (blocos de 50 min da disciplina naquele dia); sem aula nesse dia, começa em 2 e a pessoa ajusta.
- Um registro por dia: anotar de novo no mesmo dia troca a quantidade. Dá para apagar na mesma folha.
- Fica só no iPhone (IndexedDB, chave `faltasAnotadas`, por semestre e disciplina). "Limpar dados salvos" não apaga, porque não dá para ler de novo da Ufac; "Sair" apaga, como todo o resto.
- Código: `iphone/web/src/lib/dominio/faltasAnotadas.js`, `iphone/web/src/lib/faltasAnotadas.js` e `telas/notas.js`. O Android ainda não tem.

## 2026-12-05: site — novidades e animações novas
- Seção **Novidades** com o destaque das faltas anotadas (iPhone 1.11) numa demonstração que a pessoa usa (dados fictícios, mesma regra do app: vale o maior entre portal e anotações, empate fica com o portal) e a lista do que chegou desde o site de 17/11, com a plataforma de cada recurso: calendário acadêmico, lembretes, widget (só Android), exame, editais e horas complementares, Biblioteca, Mapa do campus e saldo baixo.
- Herói: o celular entra voando, a tela acende e quatro cartões do app (saldo, próxima aula, falta anotada, QR) saltam para fora com mola e seguem o mouse; recolhem quando a rolagem começa. A troca de telas virou uma cortina circular que sai da barra de abas. Tudo desligado com "reduzir movimento".
- Rótulos sem caixa-alta e as etapas com o ícone da aba em vez de números (não são uma sequência).
- Privacidade: as faltas anotadas ficam só no iPhone (Limpar dados salvos não apaga; Sair apaga) e o widget e os lembretes do Android são montados no celular.

## 2026-12-07: Classroom sem limite de 100 contas
- Conferido no Google Cloud (projeto "Mais ufac"): o app já está **Em produção**, público Externo, e os escopos do Classroom estão em **não confidenciais**. O limite de 100 usuários só conta escopos confidenciais ou restritos não aprovados, então não se aplica, e a verificação do Google não é necessária. Teste de conexão no celular funcionou.
- Ficou pronto, para o caso de um escopo confidencial no futuro: política de privacidade detalhada sobre o Classroom (site, 05/12) e domínio `ufac-plus.github.io` verificado no Search Console, pelo repositório público `ufac-plus/ufac-plus.github.io` (raiz do domínio, só redireciona para o site e guarda o arquivo de verificação).

## 2026-12-07: Biblioteca — livro atrasado (Android)
- O histórico da Biblioteca traz em `dataEntrega` o prazo do livro ativo, mesmo vencido, e a data da devolução do livro devolvido: uma data passada não separa os dois. O Android lê também a página **Renovação** (só os empréstimos ativos) e cruza com o histórico pela retirada, até o minuto. Livro na Renovação com prazo vencido aparece como **Atrasado**, com "prazo venceu em"; sem "Lembrar devolução". Se a Renovação falhar, vale a leitura anterior. iPhone: issue #32.

## 2026-12-07: Android — faltas anotadas e aviso de "Próxima aula" (paridade com o iPhone)
- **Faltas anotadas (#33):** a mesma regra do iPhone 1.11 (vale o maior entre portal e anotações, empate com o portal; 1 a 8 por dia; sugestão pelos blocos de 50 min do quadro). Em Notas, só no semestre atual, "Anotar falta"/"Faltas anotadas" abre a folha com dia, quantidade e a lista para apagar. O aviso de faltas (Notas e Início) e a frequência contam as anotadas. Fica no cofre do celular (`faltas_anotadas`), porque "Limpar dados salvos" apaga todo o SQLite; "Sair" apaga. A nota mínima no exame continua usando só as faltas do portal.
- **Próxima aula (#34):** notificação local 15 min antes de cada aula, para alunos e professores, desligada por padrão. Agenda os próximos 7 dias com os horários salvos e refaz ao abrir o app e a cada leitura nova dos horários; feriado não tem aviso, ponto facultativo tem. Diferente do iPhone, não passa pelo Worker: tudo fica no celular. Ids 7500–7599.

## 2026-12-07: nome MaisUfac e ícone de capivara
- O app passa a se chamar **MaisUfac** (tudo junto), no Android, no iPhone (PWA e Worker), no site, no README e no título das Releases. O identificador `io.github.ufacnobolso.ufac_no_bolso` (Android) e o banco IndexedDB `'ufacplus'` / prefixo de cache `'ufacplus-app'` (iPhone) não mudam, para preservar atualizações e dados salvos.
- Ícone: matriz HD `1024×1024` da opção 4 ("Minimalista Geométrica") sem o cordão dourado por cima do tampo (só a borla, saindo de trás da ponta do capelo), aplicada nos ícones e favicons (`32×32`, `180×180`, `192×192`, `512×512`) do site e do Web App, nos splashes iOS (`#0C4EA4`), nos prints da tela de boas-vindas do site e nas fontes HD do Android (`android/assets/icon/`).
- Site (`index.html`): no desktop (Mac/PC), exibe dois grandes QR codes gerados localmente via `assets/qr.min.js` (sem chamadas a terceiros) — um para instalar no iPhone e outro para baixar o `.apk` atualizado do Android — além da opção de prosseguir no próprio computador (Web App ou download do `.apk`) e um modal rápido ao clicar em "Baixar o app".

## 2026-12-09: iPhone — barra inferior Liquid Glass sem corte nos cantos curvos
- **Causa encontrada na foto real:** sem `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">` (removida na 1.8), a barra de status opaca fica acima da `WKWebView` (`env(safe-area-inset-top) === 0`). `medirFalta()` confundia os `59 pt` do topo com a faixa morta inferior do bug antigo do WebKit e zerava `--inset-baixo`, deixando `.abas` a `4 pt` da base e a `14 pt` das laterais — invadindo a curva física da tela OLED (`R ≈ 55–62 pt`).
- **Solução:** `calcularInsetsBase()` (`iphone/web/src/ui/insets.js`) lê `env(safe-area-inset-top)` via sonda, só aplica `--falta` quando `insetTopo > 0` (ícones antigos) ou além da barra do topo, e define `--inset-piso` seguro (`34 px` retrato / `21 px` paisagem) para iPhones de cantos curvos. Em `app.css`, `.abas` alinha às margens dos cartões (`--margem: 20 px`) com `--abas-baixo` em `20 px` (`12 px` sem safe-area).
- **Atualização automática do PWA:** `vite.config.js` carimba `// build: <versao>` em `dist/sw.js` a cada build de produção para o Safari/iOS detectar a nova versão ao voltar para o app.

## 2026-12-15: iPhone 1.12 — período especial (DPLE), paridade com o Android e correções
- **DPLE / 2027:** em 15/12/2026 o "Período de Matrícula" do Portal passou a ser o Período Letivo Especial. O registro do app de Matheus mostrou o Atestado e o Comprovante de Matrícula voltando para `relatorios.action` (HTML, status 200) em vez do PDF. O app não tem como pedir o atestado de outro semestre (o portal não oferece parâmetro conhecido), então mostra a mensagem do Portal quando houver e, sem ela, explica o período especial. O semestre exibido passa a ser o das Notas enquanto o período for especial. O Histórico CR (SIE) também esgotou o tempo (59 s) no mesmo dia: lentidão do Portal, sem mudança no app.
- **Recesso e férias** (23/12/2026 a 15/02/2027 e as outras etapas do calendário, como no Android 0.1.20) calam a Próxima aula, os Horários, o `.ics` e o aviso de aula. O Worker passa a aceitar pausa de até 60 dias com `t: 'ferias'` (só cala aula) e pula a refeição em feriado; o cliente continua compatível com o Worker antigo.
- **Biblioteca (#32):** lê a Renovação e casa com o histórico pela retirada (até o minuto) e pelo título. O Android casa só pelo minuto (relatado ao Arthur).
- **Gastos do RU (#18)**, novidades nas Notas, saldo em refeições e planejador de faltas: só com o que o app já lê; nada novo sai do celular.
- Trabalho feito numa execução noturna com subagentes (reconhecimento, implementação e revisão); site com acessibilidade 100 no desktop (era 91), metadados de compartilhamento e logo menor.

## 2026-12-17: iPhone 1.13 — senha recusada e botão Compartilhar
- **Senha recusada:** o Portal leva a `login.action?error=loginError` quando o CPF ou a senha não conferem; a primeira visita e a sessão caída levam a `error=` vazio. O app passa a separar os dois casos (`senhaRecusadaNoPortal`) e, no primeiro, oferece o "Esqueci minha senha" do Portal (`aplicacaoWeb=1` aluno, `=4` professor) no Safari: a senha nova nunca passa pelo app.
- **Compartilhar:** o link é o do site (`https://ufac-plus.github.io/ufac-plus/`), não o do app, para quem recebe escolher a plataforma. Fica fora do login para não tirar o foco. Nenhum dado da pessoa vai junto.
- Só no iPhone; o Android fica com o Arthur.

## 2026-12-17: painel institucional de métricas e divisão de logins por período
- **Sem mudança nos apps nem na privacidade:** a tabela `contagem` do D1 já gravava `curso_periodo` nos eventos `login` e a data de cada novo login desde o início. `GET /metricas/resumo` (`iphone/worker/src/metricas.js`) passou a expor `loginsPor.curso_periodo`, `loginsPor.versao`, `primeiroDia`, `loginsAntes`, `loginsPorDia` e `usoAnteriorTotal` mantendo total compatibilidade com os clientes existentes.
- **Painel executivo (`/metricas/painel`, `iphone/worker/src/painel.js`):** reorganizado em 4 seções para leitura institucional (Resumo Executivo, Evolução e Ritmo Semanal, Alcance Acadêmico Curso × Período, Utilidade e Comunidade), com gráficos 100% em SVG inline (zero estilos inline, preservando a CSP estrita por nonce), alternância entre logins acumulados e dias de uso, `Modo reunião` e folha `@media print` para exportação em PDF.

## 2026-12-18: Android — "Sugerir uma função" e selo no ícone (paridade com o iPhone)
- **Sugerir uma função:** item no Menu e em Configurações › Ajuda, na mesma folha do "Relatar um problema" (`abrirRelatar(ideia: true)`). A mensagem leva só a versão do app e do Android; o registro técnico e o modelo do celular ficam de fora, como no iPhone. A pessoa revisa e envia.
- **Selo no ícone:** o Android não tem selo numérico próprio (o ponto no ícone só aparece com uma notificação ativa, e só alguns celulares mostram o número). Por isso o selo é uma notificação silenciosa (`lib/data/selo_icone.dart`: canal de importância baixa, sem som nem vibração, com o número), que conta as atividades do Classroom por entregar (aluno) ou as aulas sem chamada (professor). O texto traz só o número, nunca nome de atividade. **Desligado por padrão** (chave "Selo no ícone" em Configurações), porque a notificação fica na cortina; ao ligar, pede a permissão do Android 13+. Não faz leitura nova: acompanha o que o app já leu e some no Sair.

## 2026-12-18: site — versão web oferecida também no Android
- **Decisão do Arthur:** o site oferece duas formas de instalar no Android: o app (.apk, recomendado) e a mesma versão web do iPhone (`ufac-plus-ios.pages.dev`), aberta e instalada pelo Chrome. Objetivo: mais gente no Android, sem o arquivo e os avisos de segurança do .apk.
- **O que isso muda:** na versão web, a senha passa cifrada pelo Worker do Matheus a caminho da Ufac (o Worker não guarda nada). Em 13/11 esse modelo tinha ficado fora do Android; agora vale como opção, explicada na tabela de comparação do site. O app (.apk) continua com o login na página oficial.
- **No site:** tabela "App ou versão web" (instalar, senha, só no app, atualizar, espaço), cartão "Android · versão web" com 5 passos pelo Chrome, passo a passo do .apk em 6 passos, sem os cartões que saíam do celular e com o celular de frente.
- **Pendente com o Matheus:** a versão web ainda fala em iPhone e Safari em vários textos, e o "Relatar" diz iOS. O site avisa disso.

## 2026-12-18: Android 0.1.24 — botão Compartilhar na Início (paridade com o iPhone 1.13)
- Botão redondo de compartilhar no topo da Início (aluno e professor), antes das notificações e do Menu. Abre a folha de compartilhar do Android com o mesmo texto do iPhone e o link do site (`urlSite`); se ela não abrir, copia o link e avisa. Nenhum dado da pessoa vai junto. Só na Início (no iPhone fica em todas as telas), para não encher os cabeçalhos das abas.

## 2026-12-20: iPhone 1.14 — capivara mascote
- **Capivara 8-bit na Início**, inspirada no mascote do Claude Code e desenhada com as cores da logo. Protótipo testado por Matheus e um amigo numa página pública com dados fictícios (`demo-capivara.html`, só gerada com `DEMO_CAPIVARA=1`, fora do build normal); a lista de animações sorteadas veio do Arthur.
- **Chave "Mostrar a capivara"** nas Configurações, ligada por padrão; desligada, a Início nem monta a capivara.
- Lógica pura e testada (`web/src/lib/capivara.js`), desenho num canvas que não recebe toques (`web/src/ui/capivara.js`) e um botão transparente que segue a capivara para os gestos. Respeita "Reduzir movimento". O sensor de movimento só é pedido no primeiro toque nela.
- Só no iPhone; o Android fica com o Arthur.

## 2026-12-20: site — tabela "App ou versão web" no estilo dos planos de streaming
- **Decisão do Arthur:** o site deve levar quem usa Android a preferir o app. A tabela passou a ter ✓ e ✗, com o app em destaque ("Indicado", "Completo").
- **Regra:** só entra diferença que existe no código. O que só a web tem (capivara, carteira de estudante, planejador de faltas) e o tamanho do app ficam ditos embaixo da tabela.

## 2026-12-21: iPhone 1.16 — Início editável no lugar e PDF multipágina na carteira
- **Carteira de estudante em PDF (frente e verso):** o `<iframe>` no Safari/PWA do iOS só exibe a página 1 de um PDF. A tela cheia passa a renderizar todas as páginas em `<canvas>` via `pdfjs-dist` (`iphone/web/src/lib/pdfPaginas.js`), incluído no cache offline do service worker, mantendo `<iframe>` apenas como fallback.
- **Limite do scanner nativo em PWA:** o navegador no iOS não expõe o `VNDocumentCameraViewController` (VisionKit); continua a orientação de digitalizar pelo app Arquivos (`⋯ › Digitalizar Documentos`) e escolher o PDF gerado.
- **Personalizar Início no estilo do iPhone:** edição inline na própria Início (cartões tremendo, contorno tracejado, botão `−` para remover, arrastar pela alça `⋮⋮` ou toque longo de ~220 ms no corpo do cartão sem bloquear `touch-action: pan-y`, teclado e lista "Adicionar cartões" abaixo), removendo a antiga tela `telas/personalizar.js`.

## 2026-12-21: métricas por usuário único (1 por conta) com privacidade criptográfica
- **Problema:** o modelo anterior (03/12) não tinha identificador algum no servidor; desinstalar e reinstalar o app, limpar dados ou usar dois aparelhos contava a mesma pessoa duas vezes, e o painel somava "dias de uso" (`pessoas-dia`) em vez de usuários únicos ativos no período.
- **Solução sem expor o CPF:** Android (`lib/data/metricas.dart`) e iPhone 1.17 (`web/src/lib/metricas.js`) derivam localmente `PBKDF2-HMAC-SHA256` (100 mil iterações, sal `maisufac:metricas:conta:v1`) sobre os 11 dígitos do CPF no login (e automaticamente na atualização quando já há CPF no cofre), mais trava contra envios concorrentes. O CPF nunca sai do celular nessa mensagem.
- **Isolamento no Worker (`0002_usuarios_unicos.sql`, `worker/src/metricas.js`):** o Worker aplica `HMAC-SHA256` (`METRICAS_SEGREDO`) com escopos separados por dimensão (`u:<dim>`, `p:<dim>`) e por área (`p:area:<area>`), gravando em `usuario_dimensao` e `presenca_dimensao` (com expurgo automático > 405 dias). Isso impede força bruta offline e qualquer `JOIN` SQL entre curso/período, áreas abertas, plataforma ou dias de uso.
- **Migração e painel (`worker/src/painel.js`):** clientes já contados antes da atualização enviam `loginJaContado: true` no próximo `dia` para registrar o selo sem somar `+1`, e `resumoMetricas` reconcilia os totais legados de `contagem` (método dos maiores restos) mantendo compatibilidade com APKs antigos. O painel passa a exibir `Usuários únicos` e `Ativos no período` (1 por conta) em todas as seções.

## 2026-12-21: iPhone 1.18 — aba Horários nova (cartão "Agora" + dias + linha do tempo)
- **Escolha:** cinco protótipos foram comparados (linha do tempo viva, cartão "Agora", grade semanal, carrossel de dias, relógio do dia); Matheus escolheu juntar o cartão "Agora" (responde em 2 s "tenho aula agora?") com as pílulas dos dias e a linha do tempo. A grade semanal pode voltar depois como botão "Semana".
- **Regras:** o cartão fala sempre de hoje; "Quase na hora" com 15 min ou menos; "Intervalo" só quando o buraco entre aulas é de até 90 min (acima disso é "livre por"); buracos longos são comprimidos na linha do tempo; aulas sobrepostas lado a lado; sem sala (o portal não informa). A tela se atualiza só na virada do minuto, para quando o app sai da tela e o leitor de tela só anuncia mudança de fase.
- **Barra de abas:** ícones redesenhados de Início, Horários (calendário), Notas (barras) e RU (garfo e faca); Relatórios mantém o seu.
- Testado por Matheus no celular numa demonstração sem login com dados fictícios, antes de publicar.

## 2026-12-22: web 1.19, grade completa com faltas e aviso do recesso
Pedido de Matheus. A grade é uma folha com lista por dia, e não uma tabela com colunas, porque no celular os nomes das disciplinas ficariam cortados. Mostra a semana normal mesmo no recesso. As faltas usam as Notas já salvas, sem pedido novo à Ufac; sem Notas lidas, há um convite para abrir a aba. Na véspera do recesso ou das férias, esse aviso vem antes do fim de prazo, que vira frase secundária.

## 2026-12-28: Android — feriados de 2027 iguais aos da web (issue #11)
- Entram 22/01 (Dia do Católico), 08/03 (Dia Internacional da Mulher) e 19/11 (Tratado de Petrópolis), pela mesma regra da Lei estadual 2.126/2009 já usada na web desde 04/12. Agora as duas plataformas têm as mesmas 7 datas locais.
- O decreto estadual de 2027 ainda não foi encontrado em 28/12/2026. A issue #11 segue aberta para conferir as datas nele.
