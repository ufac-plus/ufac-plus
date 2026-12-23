import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../config.dart';
import '../data/academico.dart';
import '../data/rede.dart';
import '../data/atualizacoes.dart';
import '../data/aviso_monitoria.dart';
import '../data/calendario_academico.dart';
import '../data/classroom.dart';
import '../data/feriados.dart';
import '../data/foto_perfil.dart';
import '../data/inicio_cartoes.dart';
import '../data/preferencias.dart';
import '../data/cardapio.dart';
import '../data/refeicoes.dart';
import '../data/novidades_notas.dart';
import '../data/repositorio_portal.dart';
import '../data/repositorio_ru.dart';
import '../session/regras_sessao.dart';
import '../session/sessao.dart';
import '../theme/app_cores.dart';
import '../theme/app_medidas.dart';
import '../theme/app_texto.dart';
import '../ui/capivara.dart';
import '../ui/componentes.dart';
import '../ui/edicao_inicio.dart';
import '../ui/formatos.dart';
import 'acoes_portal.dart';
import 'aviso_faltas.dart';
import 'calendario.dart';
import 'carteira.dart';
import 'classroom.dart';
import 'compartilhar_app.dart';
import 'editais.dart';
import 'login.dart';
import 'mapa_campus.dart';
import 'menu.dart';
import 'ru.dart';
import 'site_oficial.dart';

class TelaInicio extends StatelessWidget {
  const TelaInicio({super.key, required this.abrirRu, this.abrirNotas, this.abrirBiblioteca});

  final VoidCallback abrirRu;

  /// Abre a aba Notas (faixa de nota nova).
  final VoidCallback? abrirNotas;

  /// Abre a aba Biblioteca (cartão da Início personalizável).
  final VoidCallback? abrirBiblioteca;

  /// O cartão de identificação, onde a capivara senta.
  static final _chaveIdentificacao = GlobalKey();

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    return ListenableBuilder(
      listenable: Listenable.merge([RepositorioPortal.instancia, Preferencias.instancia, editandoInicio]),
      builder: (context, _) => _construir(context, c, RepositorioPortal.instancia),
    );
  }

  Future<void> _atualizar(BuildContext context) async {
    await Future.wait([
      RepositorioRu.instancia.atualizar(),
      atualizarPortal(context),
      AtividadesDaSemana.instancia.atualizar(),
    ]);
  }

  Widget _construir(BuildContext context, AppCores c, RepositorioPortal portal) {
    final agora = DateTime.now();
    final identificacao = portal.identificacao;
    final editando = editandoInicio.value;
    return CapivaraNaTela(
      alvo: _chaveIdentificacao,
      ligada: Preferencias.instancia.mostrarCapivara && identificacao != null,
      child: ListaDaTela(
        aoAtualizar: () => _atualizar(context),
        children: [
          cabecalhoComFaixas(
            context,
            agora,
            abrirNotas: abrirNotas,
            CabecalhoTela(
              titulo: identificacao == null ? 'Olá' : 'Olá, ${identificacao.primeiroNome}',
              sobretitulo: formatarData(agora),
              acoes: editando
                  ? const [BotaoConcluirInicio()]
                  : [
                      const BotaoCompartilharApp(),
                      BotaoRedondo(
                        icone: Icons.notifications_rounded,
                        descricao: 'Notificações',
                        aoTocar: () => Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => const TelaSiteOficial(titulo: 'Avisos do RU', endereco: urlAvisosRu),
                          ),
                        ),
                      ),
                      BotaoRedondo(icone: Icons.menu_rounded, descricao: 'Menu', aoTocar: () => abrirMenu(context)),
                    ],
            ),
          ),
          if (identificacao != null)
            // A capivara senta na borda de cima deste cartão (issue #58).
            // Com ela ligada, o cartão desce um pouco para ela não encostar nos botões do cabeçalho.
            Padding(
              padding: EdgeInsets.only(top: Preferencias.instancia.mostrarCapivara
                    ? espacoDaCapivara(comNome: Preferencias.instancia.nomeCapivara.isNotEmpty)
                    : 0,
              ),
              child: KeyedSubtree(
                key: _chaveIdentificacao,
                child: _CartaoIdentificacao(identificacao: identificacao, matricula: portal.matricula),
              ),
            )
          else if (portal.carregando)
            const Cartao(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Skeleton(largura: 200, altura: 20),
                  SizedBox(height: 12),
                  Skeleton(altura: 56, raio: AppMedidas.raioBotao),
                ],
              ),
            )
          else
            Cartao(
              child: EstadoVazio(
                icone: Icons.badge_rounded,
                titulo: Sessao.instancia.conectado(Sistema.portal)
                    ? 'Ainda não li seus dados do Portal'
                    : 'Portal do Aluno não conectado',
                texto: 'Entre no Portal do Aluno para ver nome, curso e horários.',
                acao: BotaoContorno(texto: 'Entrar no Portal', cor: c.navAtivo, aoTocar: () => entrarNoPortal(context)),
              ),
            ),
          // Na ordem que a pessoa escolheu (Personalizar Início, issue #57).
          // Personalizar Início acontece aqui mesmo: os cartões tremem e ganham − e alça (como no web app).
          if (editando)
            CartoesEditaveis(cartao: (cartao) => _cartao(context, cartao, portal, agora))
          else ...[
            for (final cartao in Preferencias.instancia.cartoesInicio) ?_cartao(context, cartao, portal, agora),
            BotaoContorno(
              texto: 'Personalizar Início',
              icone: Icons.tune_rounded,
              cor: c.navAtivo,
              aoTocar: () => editandoInicio.value = true,
            ),
          ],
        ],
      ),
    );
  }

  Widget? _cartao(BuildContext context, CartaoInicio cartao, RepositorioPortal portal, DateTime agora) {
    final c = context.cores;
    Widget atalho(String titulo, VoidCallback aoTocar) => ItemLista(
      icone: cartao.icone,
      corIcone: c.navAtivo,
      fundoIcone: c.navAtivoFundo,
      subtitulo: cartao.nome,
      titulo: titulo,
      aoTocar: aoTocar,
    );
    void abrir(Widget tela) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => tela));
    final aula = proximaAula(portal.aulas ?? const [], agora);
    return switch (cartao) {
      CartaoInicio.saldo => const CartaoSaldo(tituloSaldo: 'Saldo no RU', compacto: true),
      CartaoInicio.aula when portal.aulas == null => null,
      CartaoInicio.aula => Cartao(
        child: aula == null
            ? const EstadoVazio(icone: Icons.event_available_rounded, titulo: 'Sem aula nos próximos dias')
            : Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Selo(texto: aula.rotulo, cor: c.chipTexto, fundo: c.chipFundo),
                  const SizedBox(height: 10),
                  Text(aula.aula.disciplina, style: AppTexto.tituloCartao),
                  const SizedBox(height: 2),
                  Text(
                    'Próxima aula · ${formatarHoraMin(aula.aula.inicioMin)} às ${formatarHoraMin(aula.aula.fimMin)}',
                    style: AppTexto.apoio.copyWith(color: c.secundario),
                  ),
                  if (notasDaDisciplina(portal.notas, aula.aula.disciplina) case final n?) ...[
                    const SizedBox(height: 10),
                    AvisoFaltas(nota: n, semestre: portal.semestreDasNotas),
                  ],
                ],
              ),
      ),
      CartaoInicio.classroom => const _CartaoAtividades(),
      CartaoInicio.refeicao => linhaProximaRefeicao(agora, abrirRu),
      CartaoInicio.carteira => const CartaoCarteira(),
      CartaoInicio.biblioteca when abrirBiblioteca == null => null,
      CartaoInicio.biblioteca => atalho('Acervo e meus empréstimos', abrirBiblioteca!),
      CartaoInicio.editais => atalho('Proaes, Prograd e Proex', () => abrir(TelaEditais())),
      CartaoInicio.mapa => atalho('Prédios e setores do Campus Sede', () => abrir(const TelaMapaCampus())),
      CartaoInicio.calendario => atalho('Matrícula, aulas e exames', () => abrir(const TelaCalendario())),
    };
  }
}

class _CartaoIdentificacao extends StatelessWidget {
  const _CartaoIdentificacao({required this.identificacao, required this.matricula});

  final Identificacao identificacao;
  final String? matricula;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final matriculaBloco = _BlocoDado(
      rotulo: 'Matrícula',
      valor: matricula ?? '–',
      aoTocar: matricula == null ? null : () => _copiarMatricula(context, matricula!),
    );
    final periodoBloco = _BlocoDado(rotulo: 'Período', valor: '${identificacao.periodo}º');
    final semestreBloco = _BlocoDado(
      rotulo: 'Semestre',
      valor: semestreParaMostrar(identificacao.semestre, RepositorioPortal.instancia.semestreDasNotas),
    );
    return Cartao(
      child: Column(
        children: [
          Row(
            children: [
              ListenableBuilder(
                listenable: FotoPerfil.instancia,
                builder: (context, _) {
                  final foto = FotoPerfil.instancia.bytes;
                  return Semantics(
                    button: true,
                    label: 'Escolher foto de perfil',
                    child: GestureDetector(
                      onTap: () => FotoPerfil.instancia.escolher(context),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(AppMedidas.raioIcone + 2),
                        child: foto != null
                            ? Image.memory(
                                foto,
                                width: 64,
                                height: 64,
                                fit: BoxFit.cover,
                                cacheWidth: pixelsDaTela(context, 64),
                              )
                            : Container(
                                width: 64,
                                height: 64,
                                alignment: Alignment.center,
                                color: c.navAtivoFundo,
                                child: Text(
                                  identificacao.iniciais,
                                  style: AppTexto.tituloCartao.copyWith(color: c.navAtivo),
                                ),
                              ),
                      ),
                    ),
                  );
                },
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(identificacao.nome, style: AppTexto.tituloCartao),
                    const SizedBox(height: 2),
                    Text('${identificacao.curso} · Ufac', style: AppTexto.apoio.copyWith(color: c.secundario)),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          if (textoGrande(context)) ...[
            // Texto grande: a matrícula ganha a linha toda, para aparecer inteira e legível (como no web app, #51).
            SizedBox(width: double.infinity, child: matriculaBloco),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(child: periodoBloco),
                const SizedBox(width: 8),
                Expanded(child: semestreBloco),
              ],
            ),
          ] else
            Row(
              children: [
                Expanded(flex: 5, child: matriculaBloco),
                const SizedBox(width: 8),
                Expanded(flex: 3, child: periodoBloco),
                const SizedBox(width: 8),
                Expanded(flex: 4, child: semestreBloco),
              ],
            ),
        ],
      ),
    );
  }
}

/// Copia a matrícula com um toque. Ela não vai para log nem para notificação: só para a
/// área de transferência, porque a própria pessoa pediu.
Future<void> _copiarMatricula(BuildContext context, String matricula) async {
  final mensageiro = ScaffoldMessenger.of(context);
  await Clipboard.setData(ClipboardData(text: matricula));
  await HapticFeedback.lightImpact();
  mensageiro
    ..hideCurrentSnackBar()
    ..showSnackBar(const SnackBar(content: Text('Matrícula copiada')));
}

class _BlocoDado extends StatelessWidget {
  const _BlocoDado({required this.rotulo, required this.valor, this.aoTocar});

  final String rotulo, valor;

  /// Quando existe, o bloco vira um botão e mostra o ícone de copiar.
  final VoidCallback? aoTocar;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final raio = BorderRadius.circular(AppMedidas.raioBotao);
    // Ink (e não Container) para a ondinha do toque aparecer por cima do fundo.
    final bloco = Ink(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
      decoration: BoxDecoration(color: c.fundo, borderRadius: raio),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(rotulo, style: AppTexto.rotulo.copyWith(color: c.secundario)),
              ),
              if (aoTocar != null) Icon(Icons.content_copy_rounded, size: 14, color: c.secundario),
            ],
          ),
          const SizedBox(height: 2),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(valor, style: AppTexto.corpoForte),
          ),
        ],
      ),
    );
    if (aoTocar == null) return bloco;
    return Semantics(
      button: true,
      label: '$rotulo $valor. Toque para copiar',
      excludeSemantics: true,
      child: Material(
        color: Colors.transparent,
        borderRadius: raio,
        child: InkWell(borderRadius: raio, onTap: aoTocar, child: bloco),
      ),
    );
  }
}

/// Atividades do Classroom com prazo nesta semana. Sem Google conectado, vira um atalho discreto.
class _CartaoAtividades extends StatelessWidget {
  const _CartaoAtividades();

  void _abrir(BuildContext context) =>
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TelaClassroom()));

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    return ListenableBuilder(
      listenable: AtividadesDaSemana.instancia,
      builder: (context, _) {
        final repo = AtividadesDaSemana.instancia;
        final lista = repo.lista;
        if (!repo.conectado && lista == null) {
          if (repo.carregando) return const SizedBox.shrink();
          return ItemLista(
            icone: Icons.school_rounded,
            corIcone: c.navAtivo,
            fundoIcone: c.navAtivoFundo,
            subtitulo: 'Classroom',
            titulo: 'Ver suas atividades da semana',
            aoTocar: () => _abrir(context),
          );
        }
        final em = repo.atualizadoEm;
        final rodape = repo.erro != null && em != null
            ? '${Rede.instancia.conectado ? 'Não consegui falar com o Classroom agora' : 'Sem internet agora'} — mostrando dados das ${formatarHora(em.hour, em.minute)}'
            : em == null
            ? null
            : 'Atualizado às ${formatarHora(em.hour, em.minute)}';
        return Cartao(
          aoTocar: () => _abrir(context),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(child: Text('Atividades da semana', style: AppTexto.tituloCartao)),
                  Icon(Icons.chevron_right_rounded, color: c.secundario),
                ],
              ),
              const SizedBox(height: 10),
              if (lista == null)
                const Skeleton(altura: 44, raio: AppMedidas.raioBotao)
              else if (lista.isEmpty)
                Text('Nada para entregar nos próximos 7 dias.', style: AppTexto.apoio.copyWith(color: c.secundario))
              else
                for (final a in lista.take(3)) _LinhaAtividade(atividade: a),
              if (lista != null && lista.length > 3)
                Text('e mais ${lista.length - 3}', style: AppTexto.rotulo.copyWith(color: c.secundario)),
              if (rodape != null) ...[
                const SizedBox(height: 6),
                Text(rodape, style: AppTexto.rotulo.copyWith(color: c.secundario)),
              ],
            ],
          ),
        );
      },
    );
  }
}

class _LinhaAtividade extends StatelessWidget {
  const _LinhaAtividade({required this.atividade});
  final Atividade atividade;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final atrasada = atividade.situacao == SituacaoEntrega.atrasada;
    final prazo = atividade.prazo!;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Selo(
            texto: atrasada ? 'Atrasada' : formatarPrazoCurto(prazo, DateTime.now()),
            cor: atrasada ? c.perigo : c.chipTexto,
            fundo: atrasada ? c.perigoFundo : c.chipFundo,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(atividade.titulo, style: AppTexto.corpoForte, maxLines: 2, overflow: TextOverflow.ellipsis),
                if (atividade.turma != null)
                  Text(
                    atividade.turma!,
                    style: AppTexto.rotulo.copyWith(color: c.secundario),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Cabeçalho da Início com as faixas de aviso logo abaixo (sessão do eTICKET, versão nova,
/// feriado). Fica tudo num item só da lista: sem aviso, não sobra espaço vazio. Também na
/// Início do professor.
Widget cabecalhoComFaixas(
  BuildContext context,
  DateTime agora,
  Widget cabecalho, {
  VoidCallback? abrirNotas,
}) => ListenableBuilder(
  listenable: Listenable.merge([
    RepositorioPortal.instancia,
    Sessao.instancia,
    Atualizacoes.instancia,
    Preferencias.instancia,
    AvisoMonitoria.instancia,
  ]),
  builder: (context, _) {
    final atualizacoes = Atualizacoes.instancia;
    final feriado = Preferencias.instancia.avisarFeriados ? avisoFeriado(agora) : null;
    final calendario = Preferencias.instancia.avisarCalendario ? avisoCalendario(agora) : null;
    final monitoria = Preferencias.instancia.avisarMonitoria ? AvisoMonitoria.instancia.novo : null;
    final faixas = <Widget>[
      if (Preferencias.instancia.avisoMetricasPendente) const _AvisoMetricas(),
      if (abrirNotas != null && Preferencias.instancia.avisarNotasNovas)
        if (textoNovidades(RepositorioPortal.instancia.novidadesNotas) case final notaNova?)
          FaixaAviso(
            icone: Icons.school_rounded,
            texto: '$notaNova\nDesde a última vez que o app leu suas notas.',
            acao: 'Ver',
            aoTocar: abrirNotas,
          ),
      if (monitoria != null)
        FaixaAviso(
          icone: Icons.notifications_active_rounded,
          texto: 'Saiu edital de monitoria na Prograd:\n${monitoria.titulo}',
          acao: 'Ver edital',
          aoTocar: () {
            AvisoMonitoria.instancia.dispensar();
            abrirForaDoApp(context, Uri.parse(monitoria.url), falha: 'Não consegui abrir o navegador neste celular.');
          },
        ),
      // O portal cai em menos de 1 hora; só o eTICKET merece aviso.
      if (Sessao.instancia.expirados.contains(Sistema.eticket))
        FaixaAviso(
          icone: Icons.history_toggle_off_rounded,
          texto: 'Sua sessão terminou. Mostrando os dados salvos.',
          acao: 'Entrar de novo',
          aoTocar: () => Navigator.of(context).push(
            MaterialPageRoute(
              builder: (_) => TelaLogin(
                etapas: const [Sistema.eticket],
                aoConcluir: (rota) {
                  Navigator.of(rota).pop();
                  RepositorioRu.instancia.atualizar();
                },
              ),
            ),
          ),
        ),
      if (atualizacoes.nova != null)
        FaixaAviso(
          icone: Icons.system_update_rounded,
          texto: atualizacoes.baixando ? 'Baixando a nova versão…' : 'Nova versão disponível',
          acao: atualizacoes.baixando ? null : 'Atualizar',
          aoTocar: atualizacoes.baixando
              ? null
              : () async {
                  final mensageiro = ScaffoldMessenger.of(context);
                  final texto = switch (await atualizacoes.baixarEInstalar()) {
                    ResultadoInstalacao.abriu => null,
                    ResultadoInstalacao.falhou => 'Não consegui baixar a nova versão agora.',
                    ResultadoInstalacao.recusado =>
                      'O arquivo baixado não é o MaisUfac original. Por segurança, não instalei.',
                  };
                  if (texto != null) mensageiro.showSnackBar(SnackBar(content: Text(texto)));
                },
        ),
      if (Sessao.instancia.portalPedeSenha)
        FaixaAviso(
          icone: Icons.lock_reset_rounded,
          texto: 'O Portal está pedindo para você trocar a senha.',
          acao: 'Trocar no site',
          aoTocar: () => Navigator.of(context).push(
            MaterialPageRoute(
              builder: (_) => const TelaSiteOficial(
                titulo: 'Trocar a senha',
                endereco: urlPortal,
                dica: 'Troque a senha nesta página oficial da Ufac. Depois, entre de novo no app com a senha nova.',
              ),
            ),
          ),
        ),
      if (feriado != null) FaixaAviso(icone: Icons.event_rounded, texto: '${feriado.titulo}\n${feriado.texto}'),
      if (calendario != null)
        FaixaAviso(
          icone: Icons.calendar_month_rounded,
          texto: '${calendario.titulo}\n${calendario.texto}',
          acao: 'Ver',
          aoTocar: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TelaCalendario())),
        ),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        cabecalho,
        for (final f in faixas) ...[const SizedBox(height: AppMedidas.entreCartoes), f],
      ],
    );
  },
);

/// Aviso único antes do primeiro envio das estatísticas anônimas (issue #25).
class _AvisoMetricas extends StatelessWidget {
  const _AvisoMetricas();

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final estilo = TextButton.styleFrom(
      foregroundColor: c.chipTexto,
      minimumSize: const Size(AppMedidas.toqueMinimo, AppMedidas.toqueMinimo),
    );
    return Cartao(
      cor: c.chipFundo,
      preenchimento: const EdgeInsets.fromLTRB(AppMedidas.interno, 12, AppMedidas.interno, 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'O MaisUfac quer contar o uso, sem identificar você: uma vez por dia vão curso, período, versão e '
            'quais áreas foram abertas. Nunca nome, CPF, matrícula, notas ou saldo.',
            style: AppTexto.apoio.copyWith(color: c.chipTexto),
          ),
          Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              TextButton(
                style: estilo,
                onPressed: () => Preferencias.instancia.definirCompartilharMetricas(false),
                child: const Text('Desligar'),
              ),
              TextButton(
                style: estilo,
                onPressed: () => Preferencias.instancia.definirCompartilharMetricas(true),
                child: const Text('Entendi'),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

/// "Próxima refeição", que abre a aba RU. Depois do jantar é o café de amanhã: nunca mostra o café de hoje,
/// que já passou, como se fosse o próximo (issue #21).
Widget linhaProximaRefeicao(DateTime agora, VoidCallback abrirRu) => ListenableBuilder(
  listenable: RepositorioRu.instancia,
  builder: (context, _) {
    final c = context.cores;
    final refeicao = proximaRefeicao(agora);
    final amanha = refeicaoDeAmanha(agora);
    final cardapio = RepositorioRu.instancia.cardapioDeHoje;
    final itens = amanha ? const <String>[] : cardapio?.itens(refeicao) ?? const <String>[];
    final repetida = itens.isNotEmpty && cardapio!.repetida(refeicao);
    final quando = amanha ? 'Amanhã · ' : '';
    return ItemLista(
      icone: Icons.restaurant_rounded,
      corIcone: c.verde,
      fundoIcone: c.verdeFundo,
      subtitulo:
          'Próxima refeição · $quando${refeicao.nome} · '
          '${formatarHoraMin(refeicao.horario.inicioMin)} às ${formatarHoraMin(refeicao.horario.fimMin)}'
          '${repetida ? '\n$avisoCardapioRepetido' : ''}',
      titulo: itens.isEmpty
          ? 'O cardápio do ${refeicao.nomeMinusculo}${amanha ? ' de amanhã' : ''} ainda não saiu'
          : itens.first,
      aoTocar: abrirRu,
    );
  },
);
