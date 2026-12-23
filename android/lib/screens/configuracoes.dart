import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../config.dart';
import '../data/atualizacoes.dart';
import '../data/avisos_classroom.dart';
import '../data/classroom.dart';
import '../data/editais.dart';
import '../data/foto_perfil.dart';
import '../data/lembrete_aula.dart';
import '../data/lembrete_refeicao.dart';
import '../data/nome_capivara.dart';
import '../data/perfil.dart';
import '../data/preferencias.dart';
import '../data/repositorio_portal.dart';
import '../data/repositorio_biblioteca.dart';
import '../data/repositorio_professor.dart';
import '../data/repositorio_ru.dart';
import '../data/selo_icone.dart';
import '../theme/app_cores.dart';
import '../theme/app_medidas.dart';
import '../theme/app_texto.dart';
import '../session/credenciais.dart';
import '../session/regras_sessao.dart';
import '../session/sessao.dart';
import '../ui/componentes.dart';
import '../ui/formatos.dart';
import 'acoes_portal.dart';
import 'acoes_professor.dart';
import 'creditos.dart';
import 'menu.dart';
import 'relatar.dart';
import 'ru.dart' show conectarEticket;

/// Configurações em blocos com título, uma opção por linha (ícone, nome, uma frase curta e a chave).
/// A linha inteira liga e desliga, não só a chave: alvo de toque grande e fácil.
class TelaConfiguracoes extends StatelessWidget {
  const TelaConfiguracoes({super.key});

  static const _temas = [ThemeMode.system, ThemeMode.light, ThemeMode.dark];

  Future<void> _verificarAtualizacoes(BuildContext context) async {
    final mensageiro = ScaffoldMessenger.of(context);
    final pacote = await PackageInfo.fromPlatform();
    final resultado = await Atualizacoes.instancia.verificar();
    final texto = switch (resultado) {
      ResultadoAtualizacao.atualizado => 'Você está na versão mais recente (${pacote.version}).',
      ResultadoAtualizacao.haNova =>
        'Nova versão disponível: ${Atualizacoes.instancia.nova!.versao}. Veja a tela Início.',
      ResultadoAtualizacao.semConfiguracao =>
        'Versão instalada: ${pacote.version}. A busca por versões ainda não foi configurada.',
      ResultadoAtualizacao.semResposta => 'Versão instalada: ${pacote.version}. Não consegui verificar agora.',
    };
    mensageiro
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(texto)));
  }

  Future<void> _mudarAvisosClassroom(bool ligar) async {
    await Preferencias.instancia.definirAvisarClassroom(ligar);
    if (ligar) await AvisosClassroom.instancia.pedirPermissao();
    await AvisosClassroom.instancia.reagendar(AtividadesDaSemana.instancia.lista ?? const []);
  }

  Future<void> _mudarSelo(bool ligar) async {
    await Preferencias.instancia.definirSeloIcone(ligar);
    if (ligar) await SeloIcone.instancia.pedirPermissao();
    await SeloIcone.instancia.atualizar();
  }

  Future<void> _mudarAvisoAula(BuildContext context, bool ligar) async {
    final mensageiro = ScaffoldMessenger.of(context);
    await Preferencias.instancia.definirAvisarAula(ligar);
    if (ligar && !await LembreteAula.instancia.pedirPermissoes()) {
      mensageiro
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(
            content: Text('Sem a permissão de alarmes, o Android pode entregar o aviso alguns minutos atrasado.'),
          ),
        );
    }
    await LembreteAula.instancia.reagendar();
  }

  Future<void> _limparDados(BuildContext context) async {
    final mensageiro = ScaffoldMessenger.of(context);
    final limpar = await showDialog<bool>(
      context: context,
      builder: (dialogo) => AlertDialog(
        title: const Text('Limpar dados salvos?'),
        content: const Text(
          'Apaga horários, notas, cardápio, histórico e editais guardados. Você continua logado e o QR continua funcionando. '
          'Os dados do Portal voltam depois de entrar nele de novo.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogo).pop(false), child: const Text('Cancelar')),
          TextButton(onPressed: () => Navigator.of(dialogo).pop(true), child: const Text('Limpar')),
        ],
      ),
    );
    if (limpar != true) return;
    await RepositorioRu.instancia.limparCache();
    RepositorioPortal.instancia.limparCache();
    RepositorioProfessor.instancia.limparCache();
    RepositorioBiblioteca.instancia.limparCache();
    await RepositorioEditais.instancia.limparCache();
    await RepositorioRu.instancia.aoAbrirApp();
    if (Perfil.instancia.ehProfessor) {
      await RepositorioProfessor.instancia.aoAbrirApp();
    } else {
      await RepositorioPortal.instancia.aoAbrirApp();
    }
    mensageiro.showSnackBar(const SnackBar(content: Text('Dados salvos apagados.')));
  }

  Future<void> _sobre(BuildContext context) async {
    final pacote = await PackageInfo.fromPlatform();
    if (!context.mounted) return;
    await showDialog<void>(
      context: context,
      builder: (dialogo) => AlertDialog(
        title: const Text('Sobre o MaisUfac'),
        content: Text(
          'Versão ${pacote.version}\n\n'
          'App independente, feito por alunos. Não é um aplicativo oficial da Ufac.\n\n'
          'O que fica guardado neste celular: sessão do Portal e do eTICKET, matrícula e número do QR '
          '(em armazenamento seguro), dados lidos da Ufac, foto de perfil e suas preferências. '
          'Se "Entrar sozinho" estiver ligado, também o CPF e a senha do ID Ufac, cifrados no cofre do '
          'Android, usados só para entrar no site da Ufac.\n\n'
          'Estatísticas anônimas (dá para desligar aqui nas Configurações): uma vez por dia o app avisa ao '
          'servidor do projeto que foi usado, com curso, período, perfil, versão e quais áreas foram abertas. '
          'O servidor só soma contadores; nunca recebe nome, CPF, matrícula, QR, notas, saldo ou senha.',
        ),
        actions: [TextButton(onPressed: () => Navigator.of(dialogo).pop(), child: const Text('Fechar'))],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    return Scaffold(
      body: ListenableBuilder(
        listenable: Listenable.merge([Preferencias.instancia, FotoPerfil.instancia]),
        builder: (context, _) {
          final prefs = Preferencias.instancia;
          final foto = FotoPerfil.instancia;
          return ListaDaTela(
            children: [
              Row(
                children: [
                  BotaoRedondo(
                    icone: Icons.arrow_back_rounded,
                    descricao: 'Voltar',
                    aoTocar: () => Navigator.of(context).maybePop(),
                  ),
                  const SizedBox(width: 12),
                  Expanded(child: Text('Configurações', style: AppTexto.tituloTela)),
                ],
              ),

              // 1. Aparência: foto e cores, logo no topo.
              _Secao(
                titulo: 'Aparência',
                linhas: [
                  _LinhaConteudo(
                    child: Row(
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(AppMedidas.raioIcone),
                          child: foto.bytes == null
                              ? IconeQuadrado(icone: Icons.person_rounded, cor: c.navAtivo, fundo: c.navAtivoFundo)
                              : Image.memory(
                                  foto.bytes!,
                                  width: 44,
                                  height: 44,
                                  fit: BoxFit.cover,
                                  cacheWidth: pixelsDaTela(context, 44),
                                ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('Foto de perfil', style: AppTexto.corpoForte),
                              Text('Fica só neste celular', style: AppTexto.apoio.copyWith(color: c.secundario)),
                            ],
                          ),
                        ),
                        if (foto.bytes != null)
                          TextButton(
                            onPressed: foto.remover,
                            style: TextButton.styleFrom(foregroundColor: c.perigo),
                            child: const Text('Remover'),
                          ),
                        TextButton(onPressed: () => foto.escolher(context), child: const Text('Trocar')),
                      ],
                    ),
                  ),
                  _LinhaConteudo(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Cores do app', style: AppTexto.corpoForte),
                        const SizedBox(height: 8),
                        SeletorAbas(
                          rotulos: const ['Do celular', 'Claro', 'Escuro'],
                          atual: _temas.indexOf(prefs.tema),
                          aoEscolher: (i) => prefs.definirTema(_temas[i]),
                        ),
                      ],
                    ),
                  ),
                  _LinhaChave(
                    icone: Icons.pets_rounded,
                    cor: c.chipTexto,
                    fundo: c.chipFundo,
                    titulo: 'Mostrar a capivara',
                    apoio: 'Em cima do cartão da Início. Toque, arraste ou deixe ela dormir',
                    valor: prefs.mostrarCapivara,
                    aoMudar: prefs.definirMostrarCapivara,
                  ),
                  if (prefs.mostrarCapivara)
                    _LinhaAcao(
                      icone: Icons.badge_rounded,
                      titulo: 'Nome da capivara',
                      apoio: prefs.nomeCapivara.isEmpty ? 'Aparece acima da cabeça dela' : prefs.nomeCapivara,
                      aoTocar: () => showDialog<void>(context: context, builder: (_) => const _DialogoNomeCapivara()),
                    ),
                ],
              ),

              // 2. Notificações: o que chega no celular, mesmo com o app fechado.
              _Secao(
                titulo: 'Notificações no celular',
                apoio: 'Chegam mesmo com o app fechado',
                linhas: [
                  _LinhaChave(
                    icone: Icons.restaurant_rounded,
                    cor: c.verde,
                    fundo: c.verdeFundo,
                    titulo: 'Refeições do RU',
                    // A escolha das refeições só aparece com a chave ligada: a linha avisa antes (issue #60).
                    apoio: prefs.lembrarRefeicao
                        ? '$antecedenciaLembrete min antes, nos dias de semana'
                        : '$antecedenciaLembrete min antes. Ligue para escolher café, almoço ou jantar',
                    valor: prefs.lembrarRefeicao,
                    aoMudar: (v) => _EscolhaRefeicoes.mudar(context, v),
                    extra: prefs.lembrarRefeicao ? const _EscolhaRefeicoes() : null,
                  ),
                  _LinhaChave(
                    icone: Icons.school_rounded,
                    cor: c.navAtivo,
                    fundo: c.navAtivoFundo,
                    titulo: 'Antes da aula',
                    apoio: '$antecedenciaAula min antes de cada aula',
                    valor: prefs.avisarAula,
                    aoMudar: (v) => _mudarAvisoAula(context, v),
                  ),
                  _LinhaChave(
                    icone: Icons.assignment_rounded,
                    cor: c.navAtivo,
                    fundo: c.navAtivoFundo,
                    titulo: 'Atividades do Classroom',
                    apoio: 'Às ${horaAvisoClassroom}h, o que vence amanhã',
                    valor: prefs.avisarClassroom,
                    aoMudar: _mudarAvisosClassroom,
                  ),
                  _LinhaChave(
                    icone: Icons.circle_notifications_rounded,
                    cor: c.navAtivo,
                    fundo: c.navAtivoFundo,
                    titulo: 'Selo no ícone',
                    apoio: Perfil.instancia.ehProfessor
                        ? 'Aulas sem chamada, em um aviso silencioso'
                        : 'Atividades do Classroom, em um aviso silencioso',
                    valor: prefs.seloIcone,
                    aoMudar: _mudarSelo,
                  ),
                ],
              ),

              // 3. Avisos dentro do app: uma faixa na Início, sem notificação.
              _Secao(
                titulo: 'Avisos dentro do app',
                apoio: 'Aparecem quando você abre o app, sem notificação',
                linhas: [
                  if (!Perfil.instancia.ehProfessor)
                    _LinhaChave(
                      icone: Icons.school_rounded,
                      cor: c.navAtivo,
                      fundo: c.navAtivoFundo,
                      titulo: 'Avisar sobre notas novas',
                      apoio: 'Na tela Início, quando o app lê uma nota que não estava lá',
                      valor: prefs.avisarNotasNovas,
                      aoMudar: prefs.definirAvisarNotasNovas,
                    ),
                  _LinhaChave(
                    icone: Icons.celebration_rounded,
                    cor: c.chipTexto,
                    fundo: c.chipFundo,
                    titulo: 'Feriados',
                    apoio: 'Um dia antes',
                    valor: prefs.avisarFeriados,
                    aoMudar: prefs.definirAvisarFeriados,
                  ),
                  _LinhaChave(
                    icone: Icons.event_rounded,
                    cor: c.navAtivo,
                    fundo: c.navAtivoFundo,
                    titulo: 'Datas da Ufac',
                    apoio: 'Matrícula, trancamento, aulas e exames, um dia antes',
                    valor: prefs.avisarCalendario,
                    aoMudar: prefs.definirAvisarCalendario,
                  ),
                  _LinhaChave(
                    icone: Icons.account_balance_wallet_rounded,
                    cor: c.chipTexto,
                    fundo: c.chipFundo,
                    titulo: 'Saldo do RU acabando',
                    apoio: 'No cartão do RU, com R\$ 2,00 ou menos',
                    valor: prefs.avisarSaldoBaixo,
                    aoMudar: prefs.definirAvisarSaldoBaixo,
                  ),
                ],
              ),

              // 4. Conta: o que está conectado e o login automático.
              _Secao(titulo: 'Sua conta da Ufac', linhas: [..._linhasContas(context), const _LinhaLoginAutomatico()]),

              // 5. Privacidade.
              _Secao(
                titulo: 'Privacidade',
                linhas: [
                  _LinhaChave(
                    icone: Icons.insights_rounded,
                    cor: c.navAtivo,
                    fundo: c.navAtivoFundo,
                    titulo: 'Estatísticas anônimas',
                    apoio: 'Ajuda a saber quantos usam o app. Nunca envia nome, CPF, matrícula, notas ou saldo',
                    valor: prefs.compartilharMetricas,
                    aoMudar: prefs.definirCompartilharMetricas,
                  ),
                  _LinhaAcao(
                    icone: Icons.privacy_tip_rounded,
                    titulo: 'Política de privacidade',
                    apoio: 'O que o app guarda e o que envia',
                    aoTocar: () => abrirForaDoApp(
                      context,
                      Uri.parse(urlPrivacidade),
                      falha: 'Não consegui abrir o navegador neste celular.',
                    ),
                  ),
                ],
              ),

              // 6. Ajuda.
              _Secao(
                titulo: 'Ajuda',
                linhas: [
                  _LinhaAcao(
                    icone: Icons.system_update_rounded,
                    titulo: 'Procurar nova versão',
                    aoTocar: () => _verificarAtualizacoes(context),
                  ),
                  _LinhaAcao(
                    icone: Icons.bug_report_rounded,
                    titulo: 'Relatar um problema',
                    aoTocar: () => abrirRelatar(context),
                  ),
                  _LinhaAcao(
                    icone: Icons.lightbulb_rounded,
                    titulo: 'Sugerir uma função',
                    aoTocar: () => abrirRelatar(context, ideia: true),
                  ),
                  _LinhaAcao(
                    icone: Icons.cleaning_services_rounded,
                    titulo: 'Limpar dados salvos',
                    apoio: 'Se algo parecer desatualizado',
                    aoTocar: () => _limparDados(context),
                  ),
                  _LinhaAcao(icone: Icons.info_rounded, titulo: 'Sobre o MaisUfac', aoTocar: () => _sobre(context)),
                  _LinhaAcao(
                    icone: Icons.groups_rounded,
                    titulo: 'Créditos',
                    apoio: 'Quem faz o MaisUfac',
                    aoTocar: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TelaCreditos())),
                  ),
                ],
              ),
              BotaoContorno(
                texto: 'Sair da conta',
                icone: Icons.logout_rounded,
                cor: c.perigo,
                aoTocar: () => confirmarSaida(context),
              ),
            ],
          );
        },
      ),
    );
  }

  /// Quais sistemas da Ufac estão conectados. Quem pulou um no login conecta por aqui.
  List<Widget> _linhasContas(BuildContext context) {
    final professor = Perfil.instancia.ehProfessor;
    final portal = professor ? Sistema.professor : Sistema.portal;
    final linhas = [
      (
        portal,
        Icons.account_balance_rounded,
        professor ? 'Turmas, horários e relatórios' : 'Dados, horários, notas e biblioteca',
      ),
      (Sistema.eticket, Icons.qr_code_2_rounded, 'Saldo, QR de entrada e cardápio'),
    ];
    return [
      for (final (sistema, icone, apoio) in linhas)
        ListenableBuilder(
          listenable: Sessao.instancia,
          builder: (context, _) {
            final c = context.cores;
            final conectado = Sessao.instancia.conectado(sistema);
            return _LinhaConteudo(
              child: Row(
                children: [
                  IconeQuadrado(icone: icone, cor: c.navAtivo, fundo: c.navAtivoFundo),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(sistema.nome, style: AppTexto.corpoForte),
                        Text(apoio, style: AppTexto.apoio.copyWith(color: c.secundario)),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  if (conectado)
                    Selo(texto: 'Conectado', cor: c.verde, fundo: c.verdeFundo)
                  else
                    FilledButton(
                      onPressed: () => switch (sistema) {
                        Sistema.eticket => conectarEticket(context),
                        Sistema.professor => entrarNoPortalProfessor(context),
                        _ => entrarNoPortal(context),
                      },
                      child: const Text('Conectar'),
                    ),
                ],
              ),
            );
          },
        ),
    ];
  }
}

/// Bloco com título fora do cartão e as linhas dentro, separadas por um fio.
class _Secao extends StatelessWidget {
  const _Secao({required this.titulo, this.apoio, required this.linhas});

  final String titulo;
  final String? apoio;
  final List<Widget> linhas;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 4, top: 6, bottom: 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Semantics(header: true, child: Text(titulo, style: AppTexto.tituloCartao)),
              if (apoio != null) Text(apoio!, style: AppTexto.apoio.copyWith(color: c.secundario)),
            ],
          ),
        ),
        Cartao(
          preenchimento: EdgeInsets.zero,
          child: Column(
            children: [
              for (final (i, l) in linhas.indexed) ...[if (i > 0) Divider(height: 1, indent: 72, color: c.borda), l],
            ],
          ),
        ),
      ],
    );
  }
}

/// Linha sem toque próprio (foto, cores, contas).
class _LinhaConteudo extends StatelessWidget {
  const _LinhaConteudo({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.all(AppMedidas.interno), child: child);
}

/// Opção de liga/desliga. Tocar em qualquer parte da linha troca a chave.
class _LinhaChave extends StatelessWidget {
  const _LinhaChave({
    required this.icone,
    required this.cor,
    required this.fundo,
    required this.titulo,
    required this.apoio,
    required this.valor,
    required this.aoMudar,
    this.extra,
  });

  final IconData icone;
  final Color cor, fundo;
  final String titulo, apoio;
  final bool valor;
  final ValueChanged<bool> aoMudar;
  final Widget? extra;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    return Column(
      children: [
        MergeSemantics(
          child: InkWell(
            onTap: () => aoMudar(!valor),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppMedidas.interno, vertical: 14),
              child: Row(
                children: [
                  IconeQuadrado(icone: icone, cor: cor, fundo: fundo),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(titulo, style: AppTexto.corpoForte),
                        Text(apoio, style: AppTexto.apoio.copyWith(color: c.secundario)),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  Switch(value: valor, onChanged: aoMudar),
                ],
              ),
            ),
          ),
        ),
        if (extra != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(72, 0, AppMedidas.interno, 14),
            child: Align(alignment: Alignment.centerLeft, child: extra),
          ),
      ],
    );
  }
}

/// Escolhe o nome da capivara; vazio tira o nome.
class _DialogoNomeCapivara extends StatefulWidget {
  const _DialogoNomeCapivara();

  @override
  State<_DialogoNomeCapivara> createState() => _DialogoNomeCapivaraState();
}

class _DialogoNomeCapivaraState extends State<_DialogoNomeCapivara> {
  final _nome = TextEditingController(text: Preferencias.instancia.nomeCapivara);

  @override
  void dispose() {
    _nome.dispose();
    super.dispose();
  }

  void _salvar() {
    Preferencias.instancia.definirNomeCapivara(_nome.text);
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Nome da capivara'),
    scrollable: true,
    content: TextField(
      controller: _nome,
      autofocus: true,
      maxLength: nomeCapivaraMax,
      textCapitalization: TextCapitalization.words,
      textInputAction: TextInputAction.done,
      // Só o que as letras de pixel sabem desenhar (sem emoji).
      inputFormatters: [
        TextInputFormatter.withFunction(
          (antes, depois) => depois.text.split('').every(letrasCapivara.containsKey) ? depois : antes,
        ),
      ],
      onSubmitted: (_) => _salvar(),
      decoration: const InputDecoration(helperText: 'Deixe vazio para não mostrar nome', helperMaxLines: 3),
    ),
    actions: [
      TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancelar')),
      TextButton(onPressed: _salvar, child: const Text('Salvar')),
    ],
  );
}

/// Atalho que abre algo (seta no fim).
class _LinhaAcao extends StatelessWidget {
  const _LinhaAcao({required this.icone, required this.titulo, this.apoio, required this.aoTocar});

  final IconData icone;
  final String titulo;
  final String? apoio;
  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    return InkWell(
      onTap: aoTocar,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppMedidas.interno, vertical: 14),
        child: Row(
          children: [
            IconeQuadrado(icone: icone, cor: c.navAtivo, fundo: c.navAtivoFundo),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(titulo, style: AppTexto.corpoForte),
                  if (apoio != null) Text(apoio!, style: AppTexto.apoio.copyWith(color: c.secundario)),
                ],
              ),
            ),
            Icon(Icons.chevron_right_rounded, color: c.secundario),
          ],
        ),
      ),
    );
  }
}

/// "Entrar sozinho quando a sessão cair": liga, desliga e esquece a senha guardada.
class _LinhaLoginAutomatico extends StatefulWidget {
  const _LinhaLoginAutomatico();

  @override
  State<_LinhaLoginAutomatico> createState() => _LinhaLoginAutomaticoState();
}

class _LinhaLoginAutomaticoState extends State<_LinhaLoginAutomatico> {
  bool _ligado = true, _temSalvas = false;

  @override
  void initState() {
    super.initState();
    _ler();
  }

  Future<void> _ler() async {
    final ligado = await Credenciais.instancia.ligado();
    final salvas = await Credenciais.instancia.temSalvas();
    if (!mounted) return;
    setState(() {
      _ligado = ligado;
      _temSalvas = salvas;
    });
  }

  Future<void> _esquecer() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('Esquecer a senha salva?'),
        content: const Text(
          'O CPF e a senha saem deste celular. Quando a sessão da Ufac cair, o app vai pedir para você entrar de novo.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(d).pop(false), child: const Text('Cancelar')),
          TextButton(onPressed: () => Navigator.of(d).pop(true), child: const Text('Esquecer')),
        ],
      ),
    );
    if (ok != true) return;
    await Credenciais.instancia.esquecer(manterChave: true);
    await _ler();
  }

  Future<void> _mudar(bool v) async {
    await Credenciais.instancia.definirLigado(v);
    await _ler();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    return _LinhaChave(
      icone: Icons.key_rounded,
      cor: c.navAtivo,
      fundo: c.navAtivoFundo,
      titulo: 'Entrar sozinho',
      apoio: !_ligado
          ? 'Desligado: quando a sessão da Ufac cair, você entra de novo'
          : _temSalvas
          ? 'Quando a sessão da Ufac cair, usa a senha guardada (cifrada) neste celular'
          : 'Ligado, mas ainda sem senha: entre uma vez pelo app',
      valor: _ligado,
      aoMudar: _mudar,
      extra: _temSalvas
          ? TextButton(
              onPressed: _esquecer,
              style: TextButton.styleFrom(foregroundColor: c.perigo, padding: EdgeInsets.zero),
              child: const Text('Esquecer senha salva'),
            )
          : null,
    );
  }
}

/// Lembrete de refeição (issue #14): a escolha de café, almoço e jantar, aberta quando a chave está ligada.
class _EscolhaRefeicoes extends StatelessWidget {
  const _EscolhaRefeicoes();

  static Future<void> _reagendar() => LembreteRefeicao.instancia.reagendar(saldo: RepositorioRu.instancia.saldo);

  static Future<void> mudar(BuildContext context, bool ligar) async {
    final mensageiro = ScaffoldMessenger.of(context);
    await Preferencias.instancia.definirLembrarRefeicao(ligar);
    if (ligar && !await LembreteRefeicao.instancia.pedirPermissoes()) {
      mensageiro
        ..hideCurrentSnackBar()
        ..showSnackBar(
          const SnackBar(
            content: Text('Sem a permissão de alarmes, o Android pode entregar o lembrete alguns minutos atrasado.'),
          ),
        );
    }
    await _reagendar();
  }

  Future<void> _alternar(Refeicao r, bool marcar) async {
    final novas = {...Preferencias.instancia.refeicoesLembrete};
    marcar ? novas.add(r) : novas.remove(r);
    await Preferencias.instancia.definirRefeicoesLembrete(novas);
    await _reagendar();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final prefs = Preferencias.instancia;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Quais refeições?', style: AppTexto.rotulo.copyWith(color: c.secundario)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final r in Refeicao.values)
              FilterChip(
                label: Text('${r.nome} · ${formatarHoraMin(r.horario.inicioMin)}'),
                selected: prefs.refeicoesLembrete.contains(r),
                onSelected: (v) => _alternar(r, v),
              ),
          ],
        ),
        if (prefs.refeicoesLembrete.isEmpty)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text('Escolha ao menos uma refeição.', style: AppTexto.apoio.copyWith(color: c.perigo)),
          ),
      ],
    );
  }
}
