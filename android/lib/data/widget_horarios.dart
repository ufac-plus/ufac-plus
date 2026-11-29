import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:home_widget/home_widget.dart';

import '../ui/formatos.dart';
import 'academico.dart';
import 'feriados.dart';
import 'perfil.dart';
import 'repositorio_portal.dart';
import 'repositorio_professor.dart';

// Widget de horários na tela inicial (issue #15). O app monta aqui, dia a dia, as aulas dos próximos
// [diasNoWidget] dias (respeitando a validade de cada aula e os feriados) e grava num arquivo do próprio app.
// O widget nativo (WidgetHorarios.kt) só lê esse arquivo: sem rede, sem conta e sem matrícula ou QR.
const diasNoWidget = 60;
const chaveWidget = 'horarios_widget';
const _classeWidget = 'io.github.ufacnobolso.ufac_no_bolso.WidgetHorarios';

String _chaveDia(DateTime d) =>
    '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

/// Conteúdo gravado para o widget. [aulas] null = ainda não leu os horários.
Map<String, Object?> dadosDoWidget(List<Aula>? aulas, DateTime agora) {
  if (aulas == null) return {'lido': false};
  final dias = <String, Object?>{};
  for (var i = 0; i < diasNoWidget; i++) {
    final dia = DateTime(agora.year, agora.month, agora.day + i);
    final feriado = semAulaPorFeriado(dia) ? feriadosDoAno(dia.year).firstWhere((f) => f.data == dia).nome : null;
    final doDia = feriado != null
        ? const <Aula>[]
        : (aulas.where((a) => a.diaSemana == dia.weekday && a.valeNoDia(dia)).toList()
            ..sort((a, b) => a.inicioMin.compareTo(b.inicioMin)));
    dias[_chaveDia(dia)] = {
      'titulo': formatarData(dia),
      'feriado': ?feriado,
      'aulas': [
        for (final a in doDia)
          {'h': '${formatarHoraMin(a.inicioMin)} – ${formatarHoraMin(a.fimMin)}', 'd': a.disciplina},
      ],
    };
  }
  return {'lido': true, 'dias': dias};
}

/// Mantém o widget em dia com os horários guardados. Escuta os repositórios: ler horários, "Sair" e
/// "Limpar dados salvos" (que zeram as aulas) já atualizam o widget.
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
    }
    atualizar();
  }

  Future<void> atualizar() async {
    final aulas = Perfil.instancia.ehProfessor ? RepositorioProfessor.instancia.aulas : RepositorioPortal.instancia.aulas;
    final json = jsonEncode(dadosDoWidget(aulas, DateTime.now()));
    if (json == _ultimo) return;
    _ultimo = json;
    try {
      await HomeWidget.saveWidgetData<String>(chaveWidget, json);
      await HomeWidget.updateWidget(qualifiedAndroidName: _classeWidget);
    } catch (e) {
      debugPrint('Widget de horários: não consegui atualizar (${e.runtimeType})');
    }
  }
}
