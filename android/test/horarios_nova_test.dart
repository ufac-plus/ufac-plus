// #55 e #61: cartão Agora e grade completa da aba Horários.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/data/grade_completa.dart';
import 'package:ufac_no_bolso/data/horario_hoje.dart';

Aula aula(String d, int dia, int ini, int fim, {DateTime? de, DateTime? ate}) =>
    Aula(disciplina: d, diaSemana: dia, inicioMin: ini, fimMin: fim, valeDe: de, valeAte: ate);

void main() {
  // Segunda, 2 de março de 2026: dia de aula normal.
  final seg = DateTime(2026, 3, 2);
  final aulas = [aula('Civil', 1, 19 * 60, 20 * 60 + 40), aula('Penal', 1, 20 * 60 + 50, 22 * 60 + 30), aula('Civil', 3, 8 * 60, 10 * 60)];
  FaseDoDia fase(int h, int m) {
    final agora = seg.add(Duration(hours: h, minutes: m));
    return faseDoDia(semanaDeAulas(aulas, agora, dias: 8), agora);
  }

  test('antes, quase na hora, em andamento, intervalo e fim', () {
    expect(fase(10, 0).tipo, TipoFase.antes);
    expect(fase(10, 0).falta, 9 * 60);
    expect(fase(18, 50).tipo, TipoFase.poucos);
    final anda = fase(19, 40);
    expect(anda.tipo, TipoFase.andamento);
    expect(anda.resta, 60);
    expect(anda.progresso, closeTo(0.4, 0.01));
    expect(fase(20, 45).tipo, TipoFase.intervalo);
    expect(fase(20, 45).aula!.disciplina, 'Penal');
    final fim = fase(23, 0);
    expect(fim.tipo, TipoFase.fim);
    expect(fim.proxima!.disciplina, 'Civil');
    expect(fim.dataProxima, DateTime(2026, 3, 4));
  });

  test('dia sem aula na grade e feriado', () {
    final ter = DateTime(2026, 3, 3, 9);
    expect(faseDoDia(semanaDeAulas(aulas, ter, dias: 8), ter).tipo, TipoFase.livre);
    // 21 de abril de 2026 (terça): Tiradentes. Com aula na terça, "teria aula".
    final tiradentes = DateTime(2026, 4, 21, 9);
    final f = faseDoDia(semanaDeAulas([...aulas, aula('Ética', 2, 19 * 60, 20 * 60)], tiradentes, dias: 8), tiradentes);
    expect(f.tipo, TipoFase.feriado);
    expect(f.teriaAula, isTrue);
  });

  test('textos de contagem e de vão', () {
    expect(contagemTexto(42), '42 min');
    expect(contagemTexto(63), '1 h 03 min');
    expect(contagemTexto(120), '2 h');
    expect(duracaoTexto(100), '1h40');
    expect(textoDoVao(600, 610), 'intervalo de 10 min');
    expect(textoDoVao(600, 1160), 'livre por 9h20');
    expect(textoDoVao(600, 1160, agora: 1040), 'livre · próxima em 2 h');
  });

  test('grade: dias úteis, blocos juntos, turma futura e encerrada', () {
    final g = gradeDaSemana([
      ...aulas,
      aula('Civil', 1, 21 * 60, 22 * 60),
      aula('Antiga', 2, 8 * 60, 9 * 60, ate: DateTime(2026, 2, 1)),
      aula('Nova', 4, 8 * 60, 9 * 60, de: DateTime(2026, 3, 10)),
    ], seg.add(const Duration(hours: 9)));
    expect(g.map((d) => d.nome), ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta']);
    expect(g.first.hoje, isTrue);
    expect(g.first.disciplinas.map((d) => d.disciplina), ['Civil', 'Penal']);
    expect(g.first.disciplinas.first.horarios, hasLength(2));
    expect(g[1].disciplinas, isEmpty);
    expect(g[3].disciplinas.single.comecaEm, DateTime(2026, 3, 10));
  });

  test('faltas na grade', () {
    final notas = [
      NotasDisciplina(disciplina: 'CIVIL', situacao: 'Matrícula', faltas: '4', cargaHoraria: 72),
      NotasDisciplina(disciplina: 'Penal', situacao: 'Matrícula'),
    ];
    final f = faltasDaDisciplina(notas: notas, lidasEm: seg, semestre: 's', disciplina: 'Civil');
    expect(textoDasFaltas(f!), '4 de 16 faltas · cabem mais 12');
    expect(faltasDaDisciplina(notas: notas, lidasEm: seg, semestre: 's', disciplina: 'Penal'), isNull);
    expect(faltasSemNumero(notas, seg, 'Penal', null), SemFaltas.naoLancadas);
    expect(faltasSemNumero(notas, seg, 'Outra', null), SemFaltas.ausente);
    expect(faltasSemNumero(null, null, 'Civil', null), SemFaltas.abrir);
    // Notas lidas antes de a turma começar são do semestre passado.
    expect(faltasSemNumero(notas, seg, 'Civil', DateTime(2026, 3, 10)), SemFaltas.abrir);
  });

  test('escala: vão longo comprimido, aula com altura mínima e colunas', () {
    final l = [aula('A', 1, 8 * 60, 10 * 60), aula('B', 1, 10 * 60 + 10, 10 * 60 + 30), aula('C', 1, 19 * 60, 20 * 60)];
    final e = EscalaDoDia.de(l)!;
    expect(e.inicio, 7 * 60);
    expect(e.fim, 21 * 60);
    expect(e.vaos.map((v) => v.longo), [false, true]);
    expect(e.vaos.last.y1 - e.vaos.last.y0, 64);
    expect(e.y(10 * 60 + 30) - e.y(10 * 60 + 10), greaterThanOrEqualTo(64));
    expect(e.horas.every((h) => h.min <= 10 * 60 + 30 || h.min >= 19 * 60), isTrue);
    final c = colunasDasAulas([aula('X', 1, 600, 700), aula('Y', 1, 650, 750), aula('Z', 1, 800, 900)]);
    expect(c.map((i) => (i.coluna, i.colunas)), [(0, 2), (1, 2), (0, 1)]);
  });
}
