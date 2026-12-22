import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path/path.dart' as caminho;
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../data/academico.dart';
import '../data/agenda.dart';
import '../data/calendario_academico.dart';
import '../data/faltas_anotadas.dart';
import '../data/grade_completa.dart';
import '../data/horario_hoje.dart';
import '../data/repositorio_portal.dart';
import '../data/repositorio_professor.dart';
import '../theme/app_cores.dart';
import '../theme/app_medidas.dart';
import '../theme/app_texto.dart';
import '../ui/componentes.dart';
import '../ui/formatos.dart';
import 'acoes_portal.dart';
import 'acoes_professor.dart';
import 'compartilhar_app.dart';
import 'menu.dart';

class TelaHorarios extends StatefulWidget {
  const TelaHorarios({super.key, this.professor = false});

  /// Professor: horários de todas as turmas, do Portal do Professor.
  final bool professor;

  @override
  State<TelaHorarios> createState() => _TelaHorariosState();
}

class _TelaHorariosState extends State<TelaHorarios> {
  static const _dias = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  final _hoje = DateTime.now().weekday;
  late int _dia = _hoje;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.professor
          ? RepositorioProfessor.instancia
          : Listenable.merge([RepositorioPortal.instancia, FaltasAnotadas.instancia]),
      builder: (context, _) => _construir(context),
    );
  }

  /// O cartão Agora conta os minutos: redesenha a cada 30 segundos enquanto a aba está aberta.
  Timer? _relogio;

  @override
  void initState() {
    super.initState();
    _relogio = Timer.periodic(const Duration(seconds: 30), (_) {
      if (mounted && TickerMode.valuesOf(context).enabled) setState(() {});
    });
  }

  @override
  void dispose() {
    _relogio?.cancel();
    super.dispose();
  }

  /// Faltas da disciplina, pela mesma conta da aba Notas. Professor não tem.
  ({SituacaoFaltas situacao, int? restantes})? _faltasDe(String disciplina, DateTime? valeDe) {
    if (widget.professor) return null;
    final portal = RepositorioPortal.instancia;
    return faltasDaDisciplina(
      notas: portal.notas,
      lidasEm: portal.notasLidasEm,
      semestre: portal.semestreDasNotas,
      disciplina: disciplina,
      valeDe: valeDe,
      anotacoes: FaltasAnotadas.instancia.de,
    );
  }

  Widget _construir(BuildContext context) {
    final portal = RepositorioPortal.instancia, prof = RepositorioProfessor.instancia;
    final professor = widget.professor;
    final todas = professor ? prof.aulas : portal.aulas;
    final carregando = professor ? prof.carregando : portal.carregando;
    final c = context.cores;
    final agora = DateTime.now();
    final hoje = DateTime(agora.year, agora.month, agora.day);
    // O dia escolhido é o próximo com esse dia da semana, a partir de hoje: é a data que vale para o período da
    // turma, os feriados, o recesso e as férias (issue #46).
    final data = DateTime(hoje.year, hoje.month, hoje.day + (_dia - hoje.weekday + 7) % 7);
    final ehHoje = data == hoje;
    final motivo = motivoSemAula(data);
    final doDia = ordenarAulas((todas ?? const <Aula>[]).where((a) => a.diaSemana == _dia && a.valeNoDia(data)));
    final aulas = motivo != null ? <Aula>[] : doDia;
    final semestre = professor ? prof.semestre : portal.identificacao?.semestre;
    final m = minutosDoDia(agora);
    final temAulas = todas != null && todas.isNotEmpty;
    final fase = temAulas ? faseDoDia(semanaDeAulas(todas, agora, dias: 8), agora) : null;
    return ListaDaTela(
      aoAtualizar: () => professor ? atualizarProfessor(context) : atualizarPortal(context),
      children: [
        CabecalhoTela(
          titulo: 'Horários',
          subtitulo: semestre,
          acoes: [
            const BotaoCompartilharApp(),
            BotaoRedondo(icone: Icons.menu_rounded, descricao: 'Menu', aoTocar: () => abrirMenu(context)),
          ],
        ),
        if (fase != null)
          _CartaoAgora(
            fase: fase,
            faltas: fase.aula == null ? null : _faltasDe(fase.aula!.disciplina, fase.aula!.valeDe),
            aoVerProxima: (d) => setState(() => _dia = d.weekday),
          ),
        Row(
          children: [
            for (var i = 0; i < 7; i++)
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 2),
                  child: _ChipDia(
                    nome: _dias[i],
                    ativo: _dia == i + 1,
                    hoje: _hoje == i + 1,
                    aoTocar: () => setState(() => _dia = i + 1),
                  ),
                ),
              ),
          ],
        ),
        if (todas == null)
          carregando
              ? const Skeleton(altura: 76, raio: AppMedidas.raioCartao)
              : Cartao(
                  child: EstadoVazio(
                    icone: Icons.calendar_month_rounded,
                    titulo: 'Ainda não li seus horários',
                    acao: BotaoContorno(
                      texto: 'Entrar no Portal',
                      cor: c.navAtivo,
                      aoTocar: () => professor ? entrarNoPortalProfessor(context) : entrarNoPortal(context),
                    ),
                  ),
                )
        else if (aulas.isEmpty)
          Cartao(
            child: EstadoVazio(
              icone: Icons.event_available_rounded,
              titulo: motivo ?? 'Sem aula neste dia',
              texto: motivo == null ? null : '${formatarData(data)}: sem aula.',
            ),
          )
        else ...[
          Text(
            '${ehHoje ? 'Hoje' : formatarData(data)} · ${aulas.length == 1 ? '1 aula' : '${aulas.length} aulas'}',
            style: AppTexto.rotulo.copyWith(color: c.secundario),
          ),
          for (var i = 0; i < aulas.length; i++) ...[
            if (i > 0 && aulas[i].inicioMin > aulas[i - 1].fimMin)
              Padding(
                padding: const EdgeInsets.only(left: 16),
                child: Text(
                  textoDoVao(aulas[i - 1].fimMin, aulas[i].inicioMin, agora: ehHoje ? m : null),
                  style: AppTexto.rotulo.copyWith(color: c.secundario),
                ),
              ),
            _CartaoAula(
              aula: aulas[i],
              estado: ehHoje ? estadoDaAula(aulas[i], m) : null,
              minutos: m,
              faltas: _faltasDe(aulas[i].disciplina, aulas[i].valeDe),
              aoTocar: () => _abrirDetalhe(context, aulas[i], data, ehHoje ? m : null, todas),
            ),
          ],
        ],
        if (temAulas) ...[
          BotaoContorno(
            texto: 'Grade completa',
            icone: Icons.grid_view_rounded,
            cor: c.navAtivo,
            aoTocar: () => _abrirGrade(context, todas, agora),
          ),
          BotaoContorno(
            texto: 'Adicionar à agenda',
            icone: Icons.event_rounded,
            cor: c.navAtivo,
            aoTocar: () => _adicionarAAgenda(context, todas),
          ),
        ],
      ],
    );
  }

  /// Detalhe da aula: horário, duração, repetição, período da turma e as faltas com o planejador.
  Future<void> _abrirDetalhe(BuildContext context, Aula aula, DateTime data, int? minutosDeHoje, List<Aula> todas) {
    // No professor a disciplina vem como "Disciplina · Turma": a turma ganha linha própria.
    final corte = widget.professor ? aula.disciplina.lastIndexOf(' · ') : -1;
    final titulo = corte > 0 ? aula.disciplina.substring(0, corte) : aula.disciplina;
    final turma = corte > 0 ? aula.disciplina.substring(corte + 3) : null;
    final faltas = _faltasDe(aula.disciplina, aula.valeDe);
    final motivo = widget.professor || faltas != null
        ? null
        : faltasSemNumero(
            RepositorioPortal.instancia.notas,
            RepositorioPortal.instancia.notasLidasEm,
            aula.disciplina,
            aula.valeDe,
          );
    final plano = faltas == null
        ? null
        : frasePlanoDeFaltas(
            faltas.restantes,
            encontrosQueCabem(faltas.restantes, encontrosDaDisciplina(todas, aula.disciplina, DateTime.now())),
          );
    final periodo = [
      if (aula.valeDe != null) 'de ${_diaMes(aula.valeDe!)}',
      if (aula.valeAte != null) 'até ${_diaMes(aula.valeAte!)}',
    ].join(' ');
    return showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (folha) {
        final c = folha.cores;
        Widget item(String rotulo, String valor) => Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(rotulo, style: AppTexto.rotulo.copyWith(color: c.secundario)),
              Text(valor, style: AppTexto.corpoForte),
            ],
          ),
        );
        final estado = minutosDeHoje == null ? null : estadoDaAula(aula, minutosDeHoje);
        return SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(titulo, style: AppTexto.tituloCartao),
                Text(
                  '${formatarData(data)} · ${formatarHoraMin(aula.inicioMin)} às ${formatarHoraMin(aula.fimMin)}',
                  style: AppTexto.apoio.copyWith(color: c.secundario),
                ),
                if (estado != null) ...[
                  const SizedBox(height: 10),
                  switch (estado) {
                    EstadoAula.agora => Selo(
                      texto: 'Em andamento · faltam ${contagemTexto(aula.fimMin - minutosDeHoje!)}',
                      cor: c.verde,
                      fundo: c.verdeFundo,
                    ),
                    EstadoAula.futura => Selo(
                      texto: 'Começa em ${contagemTexto(aula.inicioMin - minutosDeHoje!)}',
                      cor: c.navAtivo,
                      fundo: c.navAtivoFundo,
                    ),
                    EstadoAula.passada => Selo(texto: 'Concluída', cor: c.secundario, fundo: c.fundo),
                  },
                ],
                item('Duração', duracaoTexto(aula.fimMin - aula.inicioMin)),
                item('Repete', _repete(aula.diaSemana)),
                if (turma != null) item('Turma', turma),
                if (periodo.isNotEmpty) item('Período', periodo),
                if (!widget.professor) ...[
                  item('Faltas', faltas == null ? textoSemFaltas[motivo]! : textoDasFaltas(faltas)),
                  if (plano != null)
                    Text('$plano É uma estimativa.', style: AppTexto.apoio.copyWith(color: c.secundario)),
                ],
                const SizedBox(height: 16),
                Text('O portal não informa a sala das aulas.', style: AppTexto.rotulo.copyWith(color: c.secundario)),
              ],
            ),
          ),
        );
      },
    );
  }

  /// A semana normal inteira (issue #61); tocar num dia fecha e mostra esse dia.
  Future<void> _abrirGrade(BuildContext context, List<Aula> todas, DateTime agora) {
    final grade = gradeDaSemana(todas, agora);
    final pausa = pausaDeAulas(agora);
    final lidas = RepositorioPortal.instancia.notasLidasEm;
    return showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (folha) {
        final c = folha.cores;
        return SafeArea(
          child: ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(folha).height * 0.85),
            child: ListView(
              shrinkWrap: true,
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
              children: [
                Text('Grade completa', style: AppTexto.tituloCartao),
                Text(
                  widget.professor || lidas == null
                      ? 'Sua semana normal de aulas'
                      : 'Faltas lidas em ${formatarData(lidas).toLowerCase()}',
                  style: AppTexto.apoio.copyWith(color: c.secundario),
                ),
                if (pausa != null) ...[
                  const SizedBox(height: 12),
                  FaixaAviso(
                    icone: Icons.event_busy_rounded,
                    texto:
                        '${pausa.nome} ${pausa.inicio.isAfter(agora) ? 'a partir de ${_diaMes(pausa.inicio)}' : 'em curso'}. '
                        'As aulas voltam em ${_diaMes(pausa.volta)}.',
                  ),
                ],
                for (final d in grade) ...[
                  const SizedBox(height: 14),
                  InkWell(
                    onTap: () {
                      Navigator.of(folha).pop();
                      setState(() => _dia = d.diaSemana);
                    },
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Text(
                        d.hoje ? '${d.nome} · hoje' : d.nome,
                        style: AppTexto.corpoForte.copyWith(color: d.hoje ? c.navAtivo : c.texto),
                      ),
                    ),
                  ),
                  if (d.disciplinas.isEmpty)
                    Text('Sem aula', style: AppTexto.apoio.copyWith(color: c.secundario))
                  else
                    for (final x in d.disciplinas)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(x.disciplina, style: AppTexto.corpo),
                            Text(
                              [
                                x.horarios.map((h) => '${formatarHoraMin(h.inicioMin)} às ${formatarHoraMin(h.fimMin)}').join(' · '),
                                if (x.comecaEm != null) 'a partir de ${_diaMes(x.comecaEm!)}',
                                if (x.comecaEm == null && !widget.professor)
                                  switch (_faltasDe(x.disciplina, x.valeDe)) {
                                    final f? => textoDasFaltas(f),
                                    null => switch (faltasSemNumero(
                                      RepositorioPortal.instancia.notas,
                                      lidas,
                                      x.disciplina,
                                      x.valeDe,
                                    )) {
                                      SemFaltas.naoLancadas => 'Faltas ainda não lançadas',
                                      SemFaltas.ausente => 'Não achei nas suas Notas',
                                      SemFaltas.abrir => 'Abra a aba Notas para ver as faltas',
                                    },
                                  },
                              ].join(' · '),
                              style: AppTexto.rotulo.copyWith(color: c.secundario),
                            ),
                          ],
                        ),
                      ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }
}

const _mesesCurtos = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
String _diaMes(DateTime d) => '${d.day} de ${_mesesCurtos[d.month - 1]}';

const _nomesDosDias = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
String _repete(int diaSemana) => '${diaSemana >= 6 ? 'todo' : 'toda'} ${_nomesDosDias[diaSemana - 1]}';

/// "Hoje · 10h", "Amanhã", "Quinta".
String _quando(DateTime d) {
  final agora = DateTime.now();
  final hoje = DateTime(agora.year, agora.month, agora.day);
  final dias = DateTime(d.year, d.month, d.day).difference(hoje).inDays;
  if (dias == 1) return 'Amanhã';
  if (dias < 7) return formatarData(d).split(',').first;
  return formatarData(d);
}

/// O que acontece agora (issue #55): contagem até a próxima aula, aula em andamento com o quanto falta, ou o dia
/// sem aula com a próxima.
class _CartaoAgora extends StatelessWidget {
  const _CartaoAgora({required this.fase, required this.faltas, required this.aoVerProxima});

  final FaseDoDia fase;
  final ({SituacaoFaltas situacao, int? restantes})? faltas;
  final ValueChanged<DateTime> aoVerProxima;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final a = fase.aula;
    final linhaFaltas = faltas == null
        ? null
        : Text(textoDasFaltas(faltas!), style: AppTexto.rotulo.copyWith(color: c.secundario));
    Widget topo(String rotulo, Widget selo) => Row(
      children: [
        Expanded(child: Text(rotulo, style: AppTexto.rotulo.copyWith(color: c.secundario))),
        selo,
      ],
    );
    final Widget dentro;
    switch (fase.tipo) {
      case TipoFase.antes || TipoFase.poucos || TipoFase.intervalo:
        final urgente = fase.falta <= minutosPoucos;
        dentro = Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            topo(
              fase.tipo == TipoFase.intervalo ? 'Intervalo' : 'Próxima aula',
              urgente
                  ? Selo(texto: 'Quase na hora', cor: c.sobreDestaque, fundo: c.destaque)
                  : Selo(texto: 'Hoje · ${formatarHoraMin(a!.inicioMin)}', cor: c.navAtivo, fundo: c.navAtivoFundo),
            ),
            const SizedBox(height: 8),
            Text('Começa em', style: AppTexto.apoio.copyWith(color: c.secundario)),
            Text(contagemTexto(fase.falta), style: AppTexto.saldo.copyWith(color: urgente ? c.destaque : c.texto)),
            const SizedBox(height: 6),
            Text(a!.disciplina, style: AppTexto.corpoForte),
            Text(
              '${formatarHoraMin(a.inicioMin)} às ${formatarHoraMin(a.fimMin)} · ${duracaoTexto(a.fimMin - a.inicioMin)} de aula',
              style: AppTexto.apoio.copyWith(color: c.secundario),
            ),
            ?linhaFaltas,
          ],
        );
      case TipoFase.andamento:
        dentro = Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            topo(
              'Em andamento',
              Selo(
                texto: '${formatarHoraMin(a!.inicioMin)} às ${formatarHoraMin(a.fimMin)}',
                cor: c.verde,
                fundo: c.verdeFundo,
              ),
            ),
            const SizedBox(height: 8),
            Text(a.disciplina, style: AppTexto.corpoForte),
            const SizedBox(height: 4),
            Text('Faltam ${contagemTexto(fase.resta)}', style: AppTexto.tituloCartao),
            const SizedBox(height: 8),
            ClipRRect(
              borderRadius: BorderRadius.circular(99),
              child: LinearProgressIndicator(
                value: fase.progresso,
                minHeight: 8,
                color: c.verde,
                backgroundColor: c.verdeFundo,
                semanticsLabel: 'Andamento da aula',
                semanticsValue: '${(fase.progresso * 100).round()}%',
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'Termina às ${formatarHoraMin(a.fimMin)} · ${(fase.progresso * 100).round()}% da aula',
              style: AppTexto.apoio.copyWith(color: c.secundario),
            ),
            ?linhaFaltas,
          ],
        );
      default:
        final fimDeSemana = DateTime.now().weekday >= 6;
        final (icone, titulo, sub) = switch (fase.tipo) {
          TipoFase.fim => (Icons.task_alt_rounded, 'Aulas de hoje concluídas', 'Bom descanso.'),
          TipoFase.feriado => (
            Icons.celebration_rounded,
            'Hoje é feriado · ${fase.nome}',
            fase.teriaAula ? 'Sem aulas hoje.' : 'Aproveite o dia.',
          ),
          TipoFase.recesso => (Icons.event_busy_rounded, fase.nome ?? 'Sem aula', 'Sem aulas hoje.'),
          _ => (Icons.event_available_rounded, 'Sem aula hoje', fimDeSemana ? 'Bom fim de semana.' : 'Aproveite o dia.'),
        };
        final p = fase.proxima, dp = fase.dataProxima;
        dentro = Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                IconeQuadrado(icone: icone, cor: c.navAtivo, fundo: c.navAtivoFundo),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(titulo, style: AppTexto.corpoForte),
                      Text(sub, style: AppTexto.apoio.copyWith(color: c.secundario)),
                    ],
                  ),
                ),
              ],
            ),
            if (p != null && dp != null) ...[
              const SizedBox(height: 12),
              Material(
                color: c.fundo,
                borderRadius: BorderRadius.circular(AppMedidas.raioBotao),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: () => aoVerProxima(dp),
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Próxima aula · ${_quando(dp)} às ${formatarHoraMin(p.inicioMin)}',
                                style: AppTexto.rotulo.copyWith(color: c.secundario),
                              ),
                              Text(p.disciplina, style: AppTexto.corpoForte),
                            ],
                          ),
                        ),
                        Icon(Icons.chevron_right_rounded, color: c.secundario),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ],
        );
    }
    return Semantics(container: true, label: 'Agora', child: Cartao(child: dentro));
  }
}

/// Uma aula do dia: hoje com o estado (concluída, em andamento, começa em…), e as faltas da disciplina.
class _CartaoAula extends StatelessWidget {
  const _CartaoAula({required this.aula, required this.estado, required this.minutos, required this.faltas, required this.aoTocar});

  final Aula aula;
  final EstadoAula? estado;
  final int minutos;
  final ({SituacaoFaltas situacao, int? restantes})? faltas;
  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final passada = estado == EstadoAula.passada;
    final agora = estado == EstadoAula.agora;
    final extra = switch (estado) {
      EstadoAula.agora => 'em andamento · faltam ${contagemTexto(aula.fimMin - minutos)}',
      EstadoAula.futura => 'começa em ${contagemTexto(aula.inicioMin - minutos)}',
      EstadoAula.passada => 'concluída',
      null => null,
    };
    return Opacity(
      opacity: passada ? 0.6 : 1,
      child: Cartao(
        aoTocar: aoTocar,
        child: Row(
          children: [
            IconeQuadrado(
              icone: passada ? Icons.check_rounded : Icons.schedule_rounded,
              cor: agora ? c.verde : c.navAtivo,
              fundo: agora ? c.verdeFundo : c.navAtivoFundo,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(aula.disciplina, style: AppTexto.corpoForte),
                  Text(
                    [
                      '${formatarHoraMin(aula.inicioMin)} às ${formatarHoraMin(aula.fimMin)}',
                      ?extra,
                    ].join(' · '),
                    style: AppTexto.apoio.copyWith(color: agora ? c.verde : c.secundario),
                  ),
                  if (faltas != null)
                    Text(textoDasFaltas(faltas!), style: AppTexto.rotulo.copyWith(color: c.secundario)),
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

/// Gera o .ics no celular e entrega ao Android: primeiro abre direto na agenda
/// (Google Agenda e afins importam o arquivo); sem app que abra, oferece compartilhar.
/// Nada sai do aparelho por conta do app.
Future<void> _adicionarAAgenda(BuildContext context, List<Aula> aulas) async {
  final mensageiro = ScaffoldMessenger.of(context);
  void avisar(String texto) => mensageiro
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(texto)));
  final ics = gerarIcs(aulas);
  if (ics.eventos == 0) return avisar('Não há aulas para adicionar à agenda.');
  try {
    final pasta = await Directory(caminho.join((await getTemporaryDirectory()).path, 'agenda')).create();
    final arquivo = File(caminho.join(pasta.path, 'aulas-ufac-plus.ics'));
    await arquivo.writeAsString(ics.texto, flush: true);
    final aberto = await OpenFilex.open(arquivo.path, type: 'text/calendar');
    if (aberto.type != ResultType.done) {
      final r = await SharePlus.instance.share(
        ShareParams(
          files: [XFile(arquivo.path, mimeType: 'text/calendar')],
          title: 'Aulas (MaisUfac)',
        ),
      );
      if (r.status == ShareResultStatus.dismissed) return; // a pessoa fechou a folha
    }
  } on Exception {
    return avisar('Não consegui criar o arquivo da agenda agora.');
  }
  // Sem o fim do período no portal, as aulas repetem por 4 meses.
  if (ics.prazoPadrao) avisar('As aulas se repetem por 4 meses, porque o portal não informa o fim do período.');
}

class _ChipDia extends StatelessWidget {
  const _ChipDia({required this.nome, required this.ativo, required this.hoje, required this.aoTocar});

  final String nome;
  final bool ativo, hoje;
  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    return Material(
      color: ativo ? c.navAtivoFundo : c.superficie,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppMedidas.raioBotao),
        side: BorderSide(color: hoje ? c.navAtivo : c.borda),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: aoTocar,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: AppMedidas.toqueMinimo),
          child: Center(
            child: FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(nome, style: AppTexto.rotulo.copyWith(color: ativo ? c.navAtivo : c.secundario)),
            ),
          ),
        ),
      ),
    );
  }
}
