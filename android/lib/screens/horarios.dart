import 'dart:async';
import 'dart:math';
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
  /// Dia escolhido nas pílulas: 0 é hoje, até 6.
  int _sel = 0;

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
    final m = minutosDoDia(agora);
    // 14 dias: as pílulas mostram 7; o resto acha a próxima aula do mesmo dia da semana seguinte. Feriado, recesso
    // e férias já vêm sem aula (issue #46).
    final semana = semanaDeAulas(todas ?? const <Aula>[], agora, dias: 14);
    final sel = _sel.clamp(0, 6);
    final d = semana[sel];
    final ehHoje = sel == 0;
    final semestre = professor ? prof.semestre : portal.identificacao?.semestre;
    final temAulas = todas != null && todas.isNotEmpty;
    final fase = temAulas ? faseDoDia(semana, agora) : null;
    final lista = d.lista;
    final proximaDeHoje =
        ehHoje && fase != null && const {TipoFase.antes, TipoFase.poucos, TipoFase.intervalo}.contains(fase.tipo)
        ? fase
        : null;
    final titulo = sel == 0
        ? 'Hoje · ${_diaCurto(d.data)}'
        : sel == 1
        ? 'Amanhã · ${_diaCurto(d.data)}'
        : _diaCurto(d.data);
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
            aoVerProxima: (data) {
              final i = DateTime(data.year, data.month, data.day).difference(hoje).inDays;
              if (i >= 0 && i < 7) setState(() => _sel = i);
            },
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
        else ...[
          Semantics(
            container: true,
            label: 'Dias da semana',
            child: Row(
              children: [
                for (var i = 0; i < 7; i++)
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 2),
                      child: _Pilula(
                        dia: semana[i],
                        hoje: i == 0,
                        ativo: i == sel,
                        aoTocar: () => setState(() => _sel = i),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(child: Text(titulo, style: AppTexto.tituloCartao)),
              if (lista.isNotEmpty)
                Text(
                  '${lista.length == 1 ? '1 aula' : '${lista.length} aulas'} · ${formatarHoraMin(lista.first.inicioMin)} às '
                  '${formatarHoraMin(lista.map((a) => a.fimMin).reduce(max))}',
                  style: AppTexto.rotulo.copyWith(color: c.secundario),
                ),
            ],
          ),
          if (lista.isEmpty && ehHoje && temAulas)
            // Hoje sem aula: o cartão Agora já diz isso e mostra a próxima aula.
            Text('Toque em outro dia para ver as aulas.', style: AppTexto.apoio.copyWith(color: c.secundario))
          else if (lista.isEmpty)
            _vazioDoDia(context, semana, sel)
          else
            _LinhaDoTempo(
              lista: lista,
              ehHoje: ehHoje,
              minutos: m,
              proxima: proximaDeHoje?.aula,
              falta: proximaDeHoje?.falta ?? 0,
              faltasDe: (a) => _faltasDe(a.disciplina, a.valeDe),
              aoTocar: (a) => _abrirDetalhe(context, a, d.data, ehHoje ? m : null, todas),
            ),
        ],
        if (temAulas) ...[
          BotaoContorno(
            texto: 'Ver grade completa',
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

  Widget _vazioDoDia(BuildContext context, List<DiaDeAulas> semana, int i) {
    final d = semana[i];
    final fds = d.data.weekday >= 6;
    final p = proximaDepoisDoDia(semana, i);
    final proxima = p == null
        ? null
        : 'Próxima aula: ${p.$1.disciplina}, ${_diaCurto(p.$2).toLowerCase()} às ${formatarHoraMin(p.$1.inicioMin)}.';
    final titulo = d.motivo != null
        ? (d.feriado ? 'Feriado · ${d.motivo}' : d.motivo!)
        : fds
        ? 'Fim de semana livre'
        : 'Sem aula neste dia';
    return Cartao(
      child: EstadoVazio(
        icone: d.motivo != null || fds ? Icons.event_available_rounded : Icons.schedule_rounded,
        titulo: titulo,
        texto: [if (d.motivo != null) 'Sem aulas neste dia.', ?proxima].join('\n'),
      ),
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
                      setState(() => _sel = (d.diaSemana - agora.weekday + 7) % 7);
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
                                x.horarios
                                    .map((h) => '${formatarHoraMin(h.inicioMin)} às ${formatarHoraMin(h.fimMin)}')
                                    .join(' · '),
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
        Expanded(
          child: Text(rotulo, style: AppTexto.rotulo.copyWith(color: c.secundario)),
        ),
        Flexible(child: selo),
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
            const SizedBox(height: 10),
            Row(
              children: [
                SizedBox(
                  width: 112,
                  height: 112,
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      CustomPaint(size: const Size.square(112), painter: _Anel(fase.progresso, c.verdeFundo, c.verde)),
                      // Com texto grande, o miolo encolhe para caber no anel (issue #51).
                      ExcludeSemantics(
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text('faltam', style: AppTexto.rotulo.copyWith(color: c.secundario)),
                              Text(
                                _contagemDoAnel(fase.resta).$1,
                                style: AppTexto.tituloCartao.copyWith(fontWeight: FontWeight.w800),
                              ),
                              Text(
                                _contagemDoAnel(fase.resta).$2,
                                style: AppTexto.rotulo.copyWith(color: c.secundario),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(a.disciplina, style: AppTexto.corpoForte),
                      Text(
                        'Termina às ${formatarHoraMin(a.fimMin)}',
                        style: AppTexto.apoio.copyWith(color: c.secundario),
                      ),
                      Text(
                        '${(fase.progresso * 100).round()}% da aula',
                        style: AppTexto.apoio.copyWith(color: c.secundario),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            Semantics(
              label: 'Faltam ${contagemTexto(fase.resta)}, ${(fase.progresso * 100).round()}% da aula.',
              child: const SizedBox.shrink(),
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
          _ => (
            Icons.event_available_rounded,
            'Sem aula hoje',
            fimDeSemana ? 'Bom fim de semana.' : 'Aproveite o dia.',
          ),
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
    return Semantics(
      container: true,
      label: 'Agora',
      child: Cartao(child: dentro),
    );
  }
}

/// Pílula de um dia: dia da semana, número do dia e um ponto por aula (até 4); dia sem aula do calendário que
/// teria aula leva um traço.
class _Pilula extends StatelessWidget {
  const _Pilula({required this.dia, required this.hoje, required this.ativo, required this.aoTocar});

  final DiaDeAulas dia;
  final bool hoje, ativo;
  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final n = dia.lista.length;
    final extra = dia.feriado
        ? 'feriado, ${dia.motivo}'
        : dia.motivo != null
        ? 'sem aula, ${dia.motivo}'
        : n == 0
        ? 'sem aula'
        : n == 1
        ? '1 aula'
        : '$n aulas';
    final corTexto = ativo ? c.sobrePrimaria : (hoje ? c.navAtivo : c.texto);
    return Semantics(
      button: true,
      selected: ativo,
      label: '${formatarData(dia.data)}${hoje ? ', hoje' : ''}, $extra',
      excludeSemantics: true,
      child: Material(
        color: ativo ? c.navAtivo : c.superficie,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: BorderSide(color: ativo ? c.navAtivo : (hoje ? c.navAtivo : c.borda)),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: aoTocar,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 66),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      _sem3[dia.data.weekday - 1].toUpperCase(),
                      style: AppTexto.rotulo.copyWith(fontSize: 10, color: ativo ? corTexto : c.secundario),
                    ),
                    Text('${dia.data.day}', style: AppTexto.corpoForte.copyWith(fontSize: 18, color: corTexto)),
                    SizedBox(
                      height: 6,
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: dia.motivo != null && dia.teriaAula
                            ? [Container(width: 10, height: 2, color: corTexto.withValues(alpha: 0.6))]
                            : [
                                for (var k = 0; k < min(4, n); k++)
                                  Container(
                                    width: 4,
                                    height: 4,
                                    margin: const EdgeInsets.symmetric(horizontal: 1),
                                    decoration: BoxDecoration(color: corTexto, shape: BoxShape.circle),
                                  ),
                              ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Linha do tempo do dia (como o web app): horas à esquerda, um trilho, as aulas na altura do horário e, hoje, a
/// linha do agora. Vão longo entre aulas é comprimido ("livre por 9h20"); o que já passou hoje encolhe.
class _LinhaDoTempo extends StatelessWidget {
  const _LinhaDoTempo({
    required this.lista,
    required this.ehHoje,
    required this.minutos,
    required this.proxima,
    required this.falta,
    required this.faltasDe,
    required this.aoTocar,
  });

  final List<Aula> lista;
  final bool ehHoje;
  final int minutos;
  final Aula? proxima;
  final int falta;
  final ({SituacaoFaltas situacao, int? restantes})? Function(Aula) faltasDe;
  final ValueChanged<Aula> aoTocar;

  Widget _fixo(BuildContext context, String quando) {
    final c = context.cores;
    return Row(
      children: [
        Container(
          width: 8,
          height: 8,
          margin: const EdgeInsets.only(left: 49, right: 10),
          decoration: BoxDecoration(color: c.destaque, shape: BoxShape.circle),
        ),
        Text('Agora ${formatarHoraMin(minutos)}', style: AppTexto.rotulo.copyWith(color: c.texto)),
        Text(' · $quando', style: AppTexto.rotulo.copyWith(color: c.secundario)),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final esc = MediaQuery.textScalerOf(context).scale(10) / 10;
    final m = minutos;
    final e = EscalaDoDia.de(
      lista,
      pxMin: 1.7 * esc,
      vaoMinPx: 30 * esc,
      vaoLongoPx: 64 * esc,
      aulaMinPx: 64 * esc,
      passadoAte: ehHoje ? m : null,
    )!;
    final yAgora = ehHoje && m >= e.inicio && m <= e.fim ? e.y(m) : null;
    final rotulo = AppTexto.rotulo.copyWith(color: c.secundario);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (ehHoje && m < e.inicio) ...[_fixo(context, 'antes das aulas'), const SizedBox(height: 10)],
        SizedBox(
          height: e.altura,
          child: LayoutBuilder(
            builder: (context, limites) {
              const esquerda = 66.0;
              final largura = limites.maxWidth - esquerda;
              return Stack(
                clipBehavior: Clip.none,
                children: [
                  Positioned(left: 52, top: 0, bottom: 0, width: 2, child: ColoredBox(color: c.borda)),
                  for (final h in e.horas)
                    Positioned(
                      left: 0,
                      width: 42,
                      top: h.y - 8 * esc,
                      child: Opacity(
                        opacity: yAgora != null && (h.y - yAgora).abs() < 20 ? 0 : 1,
                        child: Text(formatarHoraMin(h.min), textAlign: TextAlign.right, style: rotulo, maxLines: 1),
                      ),
                    ),
                  for (final v in e.vaos)
                    if (!(ehHoje && m >= v.de && m < v.ate && !v.longo))
                      Positioned(
                        left: esquerda + 4,
                        right: 0,
                        top: v.y0,
                        height: v.y1 - v.y0,
                        child: Align(
                          alignment: ehHoje && m >= v.de && m < v.ate
                              ? (e.y(m) - v.y0 < (v.y1 - v.y0) / 2 ? Alignment.bottomLeft : Alignment.topLeft)
                              : Alignment.centerLeft,
                          child: Text(
                            textoDoVao(v.de, v.ate, agora: ehHoje ? m : null),
                            style: rotulo,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ),
                  for (final item in colunasDasAulas(lista)) ...[
                    Positioned(
                      left: 48,
                      top: e.y(item.aula.inicioMin) - 5,
                      child: Container(
                        width: 10,
                        height: 10,
                        decoration: BoxDecoration(
                          color: ehHoje && estadoDaAula(item.aula, m) == EstadoAula.agora ? c.verde : c.superficie,
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: ehHoje && estadoDaAula(item.aula, m) == EstadoAula.passada ? c.borda : c.navAtivo,
                            width: 2,
                          ),
                        ),
                      ),
                    ),
                    Positioned(
                      left: esquerda + largura * item.coluna / item.colunas,
                      width: largura / item.colunas - (item.colunas > 1 ? 4 : 0),
                      top: e.y(item.aula.inicioMin) + 2,
                      height: max(36, e.y(item.aula.fimMin) - e.y(item.aula.inicioMin) - 4),
                      child: _BlocoAula(
                        aula: item.aula,
                        estado: ehHoje ? estadoDaAula(item.aula, m) : EstadoAula.futura,
                        minutos: m,
                        proxima: identical(item.aula, proxima),
                        logo: identical(item.aula, proxima) && falta <= minutosPoucos,
                        alto: max(36, e.y(item.aula.fimMin) - e.y(item.aula.inicioMin) - 4),
                        esc: esc,
                        faltas: faltasDe(item.aula),
                        aoTocar: () => aoTocar(item.aula),
                      ),
                    ),
                  ],
                  if (yAgora != null) ...[
                    Positioned(
                      left: 44,
                      right: 0,
                      top: yAgora - 1,
                      height: 2,
                      child: IgnorePointer(child: ColoredBox(color: c.destaque)),
                    ),
                    Positioned(
                      left: 0,
                      top: yAgora - 10 * esc,
                      child: IgnorePointer(
                        child: Container(
                          constraints: const BoxConstraints(minWidth: 44),
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                          decoration: BoxDecoration(color: c.destaque, borderRadius: BorderRadius.circular(99)),
                          child: Text(
                            formatarHoraMin(m),
                            textAlign: TextAlign.center,
                            style: AppTexto.rotulo.copyWith(color: c.sobreDestaque, fontWeight: FontWeight.w800),
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              );
            },
          ),
        ),
        if (ehHoje && m > e.fim) ...[const SizedBox(height: 10), _fixo(context, 'aulas encerradas')],
      ],
    );
  }
}

/// Uma aula na linha do tempo. Cartão baixo (aula curta ou já passada hoje) vira compacto: nome em uma linha e o
/// horário; o estado segue no leitor de tela.
class _BlocoAula extends StatelessWidget {
  const _BlocoAula({
    required this.aula,
    required this.estado,
    required this.minutos,
    required this.proxima,
    required this.logo,
    required this.alto,
    required this.esc,
    required this.faltas,
    required this.aoTocar,
  });

  final Aula aula;
  final EstadoAula estado;
  final int minutos;
  final bool proxima, logo;
  final double alto, esc;
  final ({SituacaoFaltas situacao, int? restantes})? faltas;
  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final m = minutos;
    final agora = estado == EstadoAula.agora;
    final passada = estado == EstadoAula.passada;
    final selo = agora
        ? Selo(texto: 'Agora', cor: c.verde, fundo: c.verdeFundo)
        : proxima
        ? Selo(
            texto: 'em ${contagemTexto(aula.inicioMin - m)}',
            cor: logo ? c.sobreDestaque : c.navAtivo,
            fundo: logo ? c.destaque : c.navAtivoFundo,
          )
        : passada
        ? Selo(texto: 'Concluída', cor: c.secundario, fundo: c.fundo)
        : null;
    final falado = agora
        ? ', em andamento, faltam ${contagemTexto(aula.fimMin - m)}'
        : proxima
        ? ', começa em ${contagemTexto(aula.inicioMin - m)}'
        : passada
        ? ', concluída'
        : '';
    final precisa = (agora ? 128 : (selo != null ? 108 : 88)) * esc;
    final compacto = alto < precisa;
    final mostraFaltas = faltas != null && !compacto && alto >= precisa + 20 * esc;
    final progresso = agora ? (m - aula.inicioMin) / max(1, aula.fimMin - aula.inicioMin) : 0.0;
    return Semantics(
      button: true,
      label:
          '${aula.disciplina}, das ${formatarHoraMin(aula.inicioMin)} às ${formatarHoraMin(aula.fimMin)}$falado'
          '${faltas == null ? '' : ', ${textoDasFaltas(faltas!)}'}. Abre os detalhes.',
      excludeSemantics: true,
      child: Opacity(
        opacity: passada ? 0.6 : 1,
        child: Material(
          color: c.superficie,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: BorderSide(
              color: agora ? c.verde : (logo ? c.destaque : (proxima ? c.navAtivo : c.borda)),
              width: agora || proxima ? 1.5 : 1,
            ),
          ),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: aoTocar,
            child: Stack(
              children: [
                if (agora)
                  Positioned.fill(
                    child: FractionallySizedBox(
                      alignment: Alignment.centerLeft,
                      widthFactor: progresso.clamp(0, 1),
                      child: ColoredBox(color: c.verdeFundo.withValues(alpha: 0.6)),
                    ),
                  ),
                Padding(
                  padding: compacto
                      ? const EdgeInsets.symmetric(horizontal: 12, vertical: 6)
                      : const EdgeInsets.fromLTRB(14, 10, 14, 10),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: compacto ? MainAxisAlignment.center : MainAxisAlignment.start,
                    children: [
                      if (!compacto && selo != null) ...[selo, const SizedBox(height: 4)],
                      Text(
                        aula.disciplina,
                        style: AppTexto.corpoForte,
                        maxLines: compacto ? 1 : 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                      Text(
                        '${formatarHoraMin(aula.inicioMin)} – ${formatarHoraMin(aula.fimMin)} · ${duracaoTexto(aula.fimMin - aula.inicioMin)}',
                        style: AppTexto.rotulo.copyWith(color: c.secundario),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      if (mostraFaltas)
                        Text(
                          textoDasFaltas(faltas!),
                          style: AppTexto.rotulo.copyWith(
                            color: faltas!.situacao.nivel == NivelFaltas.limite ? c.perigo : c.secundario,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      if (agora && !compacto) ...[
                        const Spacer(),
                        Row(
                          children: [
                            Expanded(
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(99),
                                child: LinearProgressIndicator(
                                  value: progresso.clamp(0, 1),
                                  minHeight: 4,
                                  color: c.verde,
                                  backgroundColor: c.verdeFundo,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              'faltam ${contagemTexto(aula.fimMin - m)}',
                              style: AppTexto.rotulo.copyWith(color: c.verde),
                            ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Anel de progresso da aula em andamento, com a ponta redonda girando.
class _Anel extends CustomPainter {
  _Anel(this.progresso, this.trilha, this.cor);
  final double progresso;
  final Color trilha, cor;

  @override
  void paint(Canvas canvas, Size size) {
    final centro = size.center(Offset.zero);
    final raio = size.shortestSide / 2 - 8;
    final traco = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 10
      ..strokeCap = StrokeCap.round;
    canvas.drawCircle(centro, raio, traco..color = trilha);
    final ang = 2 * pi * progresso.clamp(0, 1);
    canvas.drawArc(Rect.fromCircle(center: centro, radius: raio), -pi / 2, ang, false, traco..color = cor);
    final ponta = centro + Offset(cos(-pi / 2 + ang), sin(-pi / 2 + ang)) * raio;
    canvas.drawCircle(ponta, 7, Paint()..color = cor);
    canvas.drawCircle(ponta, 3.5, Paint()..color = trilha);
  }

  @override
  bool shouldRepaint(_Anel v) => v.progresso != progresso || v.cor != cor || v.trilha != trilha;
}

/// Contagem em duas partes para o centro do anel: "1 h 03" / "min", "42" / "min", "2" / "h".
(String, String) _contagemDoAnel(int min) {
  final m = max(0, min);
  if (m < 60) return ('$m', 'min');
  if (m % 60 == 0) return ('${m ~/ 60}', 'h');
  return ('${m ~/ 60} h ${(m % 60).toString().padLeft(2, '0')}', 'min');
}

const _sem3 = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/// "Ter, 22 dez".
String _diaCurto(DateTime d) => '${_sem3[d.weekday - 1]}, ${d.day} ${_mesesCurtos[d.month - 1]}';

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
