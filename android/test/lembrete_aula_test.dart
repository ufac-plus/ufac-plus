// Aviso de "Próxima aula" (issue #34): 15 min antes de cada aula, fora dos feriados, só com disciplina e horário.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/data/lembrete_aula.dart';

Aula aula(String d, int dia, int ini, int fim, {DateTime? de, DateTime? ate}) =>
    Aula(disciplina: d, diaSemana: dia, inicioMin: ini, fimMin: fim, valeDe: de, valeAte: ate);

void main() {
  final aulas = [
    aula('Direito Civil VI', DateTime.tuesday, 19 * 60, 20 * 60 + 40),
    aula('Direito Civil VI', DateTime.tuesday, 20 * 60 + 50, 22 * 60 + 30),
    aula('Direito Penal', DateTime.wednesday, 19 * 60, 20 * 60 + 40),
  ];

  test('15 min antes de cada aula dos próximos 7 dias, com disciplina e horário', () {
    // Segunda, 30/11/2026, 10h: terça 1/12 e quarta 2/12.
    final avisos = planejarAvisosAula(aulas, DateTime(2026, 11, 30, 10));
    expect([for (final a in avisos) a.quando], [
      DateTime(2026, 12, 1, 18, 45),
      DateTime(2026, 12, 1, 20, 35),
      DateTime(2026, 12, 2, 18, 45),
    ]);
    expect(avisos.first.titulo, 'Direito Civil VI');
    expect(avisos.first.texto, 'Começa às 19h, daqui a 15 minutos.');
    expect(avisos.map((a) => a.id).toSet(), hasLength(3), reason: 'cada aviso tem o seu id');
  });

  test('aviso que já passou não é agendado', () {
    final avisos = planejarAvisosAula(aulas, DateTime(2026, 12, 1, 19, 0));
    expect(avisos.first.quando, DateTime(2026, 12, 1, 20, 35));
  });

  test('feriado não tem aviso; ponto facultativo tem', () {
    // 19/11/2026 (quinta) é feriado no app (Tratado de Petrópolis).
    final quinta = [aula('Direito Penal', DateTime.thursday, 19 * 60, 20 * 60 + 40)];
    expect(planejarAvisosAula(quinta, DateTime(2026, 11, 16, 8)), isEmpty);
    // Corpus Christi (4/6/2026, quinta) é ponto facultativo: pode haver aula.
    expect(planejarAvisosAula(quinta, DateTime(2026, 6, 1, 8)), hasLength(1));
  });

  test('aula fora do período dela não tem aviso; sem horários, nada', () {
    final encerrada = [aula('X', DateTime.tuesday, 600, 700, ate: DateTime(2026, 11, 20))];
    expect(planejarAvisosAula(encerrada, DateTime(2026, 11, 30, 8)), isEmpty);
    expect(planejarAvisosAula(const [], DateTime(2026, 11, 30, 8)), isEmpty);
  });

  test('duas linhas no mesmo horário viram um aviso só', () {
    final dobrada = [aula('A', DateTime.tuesday, 600, 700), aula('A', DateTime.tuesday, 600, 700)];
    expect(planejarAvisosAula(dobrada, DateTime(2026, 11, 30, 8)), hasLength(1));
  });
}
