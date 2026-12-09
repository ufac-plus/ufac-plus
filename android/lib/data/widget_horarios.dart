import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:home_widget/home_widget.dart';

import '../config.dart';
import '../ui/formatos.dart';
import 'academico.dart';
import 'biblioteca.dart';
import 'calendario_academico.dart';
import 'cardapio.dart';
import 'classroom.dart';
import 'feriados.dart';
import 'locais_aulas.dart';
import 'perfil.dart';
import 'repositorio_biblioteca.dart';
import 'repositorio_portal.dart';
import 'repositorio_professor.dart';
import 'repositorio_ru.dart';

// Widget da tela inicial (issue #15). O app monta aqui, dia a dia, o que o widget mostra nos próximos
// [diasNoWidget] dias e grava num arquivo do próprio app. O widget nativo (WidgetHorarios.kt) só lê esse
// arquivo: sem rede, sem conta. Saldo, matrícula e QR nunca entram: a tela inicial qualquer um vê.
const diasNoWidget = 60;
const chaveWidget = 'horarios_widget';
const _classeWidget = 'io.github.ufacnobolso.ufac_no_bolso.WidgetHorarios';

const _semana = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

String _chaveDia(DateTime d) =>
    '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

DateTime _soDia(DateTime d) => DateTime(d.year, d.month, d.day);

String _diaMes(DateTime d) => '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}';

/// Dias de calendário entre duas datas.
int _dias(DateTime de, DateTime ate) =>
    DateTime.utc(ate.year, ate.month, ate.day).difference(DateTime.utc(de.year, de.month, de.day)).inDays;

String _quando(DateTime dia, DateTime alvo) => switch (_dias(dia, alvo)) {
  0 => 'hoje',
  1 => 'amanhã',
  _ => _diaMes(alvo),
};

/// Por que não há aula no dia: feriado da lista do app ou dia sem aula do calendário da Ufac.
String? _motivoSemAula(DateTime dia) {
  if (semAulaPorFeriado(dia)) return feriadosDoAno(dia.year).firstWhere((f) => f.data == dia).nome;
  return semAulaNoCalendario(dia);
}

List<Aula> _aulasDoDia(List<Aula> aulas, DateTime dia) => _motivoSemAula(dia) != null
    ? const []
    : (aulas.where((a) => a.diaSemana == dia.weekday && a.valeNoDia(dia)).toList()
        ..sort((a, b) => a.inicioMin.compareTo(b.inicioMin)));

String? _volta(List<Aula> aulas, DateTime dia) {
  for (var i = 1; i <= diasNoWidget; i++) {
    final d = DateTime(dia.year, dia.month, dia.day + i);
    final doDia = _aulasDoDia(aulas, d);
    if (doDia.isEmpty) continue;
    final nome = i == 1 ? 'amanhã' : (i < 7 ? _semana[d.weekday - 1] : _diaMes(d));
    return 'Volta $nome, ${formatarHoraMin(doDia.first.inicioMin)} · ${doDia.first.disciplina}';
  }
  return null;
}

/// Até 3 linhas curtas: devolução de livro, atividades do Classroom e o próximo dia sem aula.
List<Map<String, Object>> _avisos(DateTime dia, List<EmprestimoHistorico> emprestimos, List<Atividade> atividades) {
  final avisos = <Map<String, Object>>[];

  final prazos = [
    for (final e in emprestimos)
      if (e.entrega case final p? when _dias(dia, p) >= 0 && _dias(dia, p) <= 7) _soDia(p),
  ]..sort();
  if (prazos.isNotEmpty) {
    avisos.add({
      'i': 'livro',
      't': prazos.length == 1 ? 'Devolver livro' : 'Devolver ${prazos.length} livros',
      'v': _quando(dia, prazos.first),
      'forte': _dias(dia, prazos.first) <= 1,
    });
  }

  final pendentes = [
    for (final a in atividades)
      if (a.prazo case final p?
          when a.situacao == SituacaoEntrega.pendente && _dias(dia, p) >= 0 && _dias(dia, p) <= 7)
        p,
  ]..sort();
  if (pendentes.isNotEmpty) {
    final p = pendentes.first;
    avisos.add({
      'i': 'atividade',
      't': pendentes.length == 1 ? '1 atividade' : '${pendentes.length} atividades',
      'v': _dias(dia, p) <= 1 ? _quando(dia, p) : _semana[p.weekday - 1],
      'forte': _dias(dia, p) <= 1,
    });
  }

  final hoje = _motivoSemAula(dia);
  for (var i = 1; i <= 30; i++) {
    final d = DateTime(dia.year, dia.month, dia.day + i);
    final motivo = _motivoSemAula(d);
    // Só o começo de um período novo sem aula; o que já está valendo aparece no destaque.
    if (motivo == null || motivo == hoje) continue;
    avisos.add({'i': 'calendario', 't': motivo, 'v': _quando(dia, d), 'forte': i == 1});
    break;
  }
  return avisos;
}

/// Conteúdo gravado para o widget. [aulas] null = ainda não leu os horários.
/// [cardapio] só vale no dia em que foi lido (a página do eTICKET não tem data).
Map<String, Object?> dadosDoWidget(
  List<Aula>? aulas,
  DateTime agora, {
  CardapioDoDia? cardapio,
  List<EmprestimoHistorico> emprestimos = const [],
  List<Atividade> atividades = const [],
  String? Function(String disciplina)? localDe,
}) {
  if (aulas == null) return {'lido': false};
  final dias = <String, Object?>{};
  for (var i = 0; i < diasNoWidget; i++) {
    final dia = DateTime(agora.year, agora.month, agora.day + i);
    final motivo = _motivoSemAula(dia);
    final doCardapio = <String, String>{
      if (cardapio != null && cardapio.valeEm(dia))
        for (final r in Refeicao.values)
          if (cardapio.itens(r).isNotEmpty && !cardapio.repetida(r)) r.name: cardapio.itens(r).join(', '),
    };
    dias[_chaveDia(dia)] = {
      'titulo': formatarData(dia),
      'semAula': ?motivo,
      'aulas': [
        for (final a in _aulasDoDia(aulas, dia))
          {
            'h': formatarHoraMin(a.inicioMin),
            'ate': formatarHoraMin(a.fimMin),
            'ini': a.inicioMin,
            'fim': a.fimMin,
            'd': a.disciplina,
            'l': ?localDe?.call(a.disciplina),
          },
      ],
      'volta': ?_volta(aulas, dia),
      if (doCardapio.isNotEmpty) 'cardapio': doCardapio,
      'avisos': _avisos(dia, emprestimos, atividades),
    };
  }
  return {
    'lido': true,
    'refeicoes': [
      for (final r in Refeicao.values)
        {
          'k': r.name,
          'n': r.nome,
          'h': '${formatarHoraMin(r.horario.inicioMin)} às ${formatarHoraMin(r.horario.fimMin)}',
          'fim': r.horario.fimMin,
        },
    ],
    'dias': dias,
  };
}

/// Mantém o widget em dia com o que está guardado. Escuta os repositórios: ler dados, "Sair" e
/// "Limpar dados salvos" já atualizam o widget.
class WidgetHorarios {
  WidgetHorarios._();
  static final instancia = WidgetHorarios._();

  bool _escutando = false;
  String? _ultimo;

  void iniciar() {
    if (!_escutando) {
      _escutando = true;
      RepositorioPortal.instancia.addListener(atualizar);
      RepositorioProfessor.instancia.addListener(atualizar);
      RepositorioRu.instancia.addListener(atualizar);
      RepositorioBiblioteca.instancia.addListener(atualizar);
      AtividadesDaSemana.instancia.addListener(atualizar);
      LocaisDasAulas.instancia.addListener(atualizar);
    }
    atualizar();
  }

  Future<void> atualizar() async {
    final professor = Perfil.instancia.ehProfessor;
    final agora = DateTime.now();
    final json = jsonEncode(
      dadosDoWidget(
        professor ? RepositorioProfessor.instancia.aulas : RepositorioPortal.instancia.aulas,
        agora,
        cardapio: RepositorioRu.instancia.cardapioDeHoje,
        emprestimos: [
          if (!professor)
            for (final e in RepositorioBiblioteca.instancia.historico ?? const <EmprestimoHistorico>[])
              if (e.comVoce(agora)) e,
        ],
        atividades: professor ? const [] : AtividadesDaSemana.instancia.lista ?? const [],
        localDe: LocaisDasAulas.instancia.de,
      ),
    );
    if (json == _ultimo) return;
    _ultimo = json;
    try {
      await HomeWidget.saveWidgetData<String>(chaveWidget, json);
      await HomeWidget.updateWidget(qualifiedAndroidName: _classeWidget);
    } catch (e) {
      debugPrint('Widget: não consegui atualizar (${e.runtimeType})');
    }
  }
}
