// Correções do web app levadas ao Android: quadro de horários vazio (#45) e recesso e férias (#46, #62).
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/config.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/data/agenda.dart';
import 'package:ufac_no_bolso/data/calendario_academico.dart';
import 'package:ufac_no_bolso/data/lembrete_aula.dart';
import 'package:ufac_no_bolso/extractors/portal.dart';

void main() {
  group('#45 quadro vazio no período especial', () {
    test('o quadro vazio do Portal é lido como lista vazia, não como erro', () {
      expect(lerHorarios(File('fixtures/portal_horarios_vazio_ajax.html').readAsStringSync()), isEmpty);
    });
    test('as turmas vêm do semestre mais recente das Notas, sem repetir', () {
      final semestres = lerSemestresDeNotas(File('fixtures/portal_notas.html').readAsStringSync())!;
      expect(turmasDoSemestreAtual(semestres), ['10001', '10002']);
      expect(turmasDoSemestreAtual(const []), isEmpty);
    });
    test('o endereço do quadro leva as turmas só quando há', () {
      expect(urlHorarios('7'), endsWith('quadrohorario.action?matricula=7'));
      expect(urlHorarios('7', ['10001', '10002']), endsWith('quadrohorario.action?matricula=7&turmas=10001,10002'));
    });
  });

  group('#46 recesso e férias', () {
    // Quarta, 23/12/2026: primeiro dia do recesso. As aulas voltam na terça, 16/02/2027.
    final quarta = Aula(disciplina: 'Quarta', diaSemana: DateTime.wednesday, inicioMin: 19 * 60, fimMin: 22 * 60);
    final terca = Aula(disciplina: 'Terça', diaSemana: DateTime.tuesday, inicioMin: 19 * 60, fimMin: 22 * 60);

    test('motivo do dia sem aula: feriado, recesso, férias; dia comum não tem', () {
      expect(motivoSemAula(DateTime(2026, 12, 23, 15)), 'Recesso acadêmico');
      expect(motivoSemAula(DateTime(2027, 1, 20)), 'Férias');
      expect(motivoSemAula(DateTime(2026, 12, 25)), isNotNull); // Natal
      expect(motivoSemAula(DateTime(2026, 12, 22)), isNull);
      expect(motivoSemAula(DateTime(2027, 2, 16)), isNull);
    });

    test('a próxima aula pula o recesso', () {
      expect(proximaAula([quarta], DateTime(2026, 12, 22, 10)), isNull, reason: 'a quarta 23/12 já é recesso');
      expect(proximaAula([terca], DateTime(2026, 12, 22, 10))!.rotulo, 'hoje às 19h');
      expect(proximaAula([terca], DateTime(2027, 2, 12, 10))!.rotulo, 'terça às 19h');
    });

    test('nenhum aviso de aula no recesso', () {
      expect(planejarAvisosAula([quarta, terca], DateTime(2026, 12, 23, 8)), isEmpty);
      final vespera = planejarAvisosAula([quarta, terca], DateTime(2026, 12, 22, 8));
      expect([for (final a in vespera) a.quando], [DateTime(2026, 12, 22, 18, 45)]);
    });

    test('o .ics tira os dias do recesso e das férias', () {
      final ics = gerarIcs([quarta], DateTime(2026, 12, 14)).texto;
      expect(ics, contains('EXDATE;TZID=America/Rio_Branco:20261223T190000'));
      expect(ics, contains('EXDATE;TZID=America/Rio_Branco:20261230T190000'));
    });
  });

  group('#62 pausa de aulas', () {
    test('junta recesso e férias e diz quando as aulas voltam', () {
      final p = pausaDeAulas(DateTime(2026, 12, 22))!;
      expect(p.nome, 'Recesso acadêmico');
      expect(p.inicio, DateTime(2026, 12, 23));
      expect(p.volta, DateTime(2027, 2, 16));
      expect(pausaDeAulas(DateTime(2027, 1, 10))!.nome, 'Férias');
    });
    test('só olha até 7 dias à frente e some na volta', () {
      expect(pausaDeAulas(DateTime(2026, 12, 10)), isNull);
      expect(pausaDeAulas(DateTime(2027, 2, 16)), isNull);
    });
  });
}
