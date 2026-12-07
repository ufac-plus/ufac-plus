// Faltas anotadas pelo aluno (issue #33), com os mesmos casos de iphone/web/test/faltas_anotadas.test.js.
// Regra: vale o maior entre o portal e as anotações, para nunca contar a mesma falta duas vezes.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/data/faltas_anotadas.dart';

const sem = '2° Semestre / 2026';

AnotacaoFalta a(int mes, int dia, int q) => AnotacaoFalta(DateTime(2026, mes, dia), q);

void main() {
  group('juntar portal e anotações', () {
    test('sem anotações, vale o portal', () {
      final r = faltasCombinadas('4', const [])!;
      expect((r.portal, r.anotadas, r.consideradas, r.origem), (4, 0, 4, OrigemFaltas.portal));
    });

    test('portal ainda em 0 e 6 anotadas: valem as 6 anotadas', () {
      final r = faltasCombinadas('0', [a(11, 3, 2), a(11, 10, 4)])!;
      expect((r.portal, r.anotadas, r.consideradas, r.origem), (0, 6, 6, OrigemFaltas.anotadas));
    });

    test('o professor lançou mais do que o aluno anotou: vale o portal, sem somar', () {
      final r = faltasCombinadas('8', [a(11, 3, 6)])!;
      expect(r.consideradas, 8);
      expect(r.origem, OrigemFaltas.portal);
    });

    test('empate fica com o portal (o número oficial)', () {
      expect(faltasCombinadas('6', [a(11, 3, 6)])!.origem, OrigemFaltas.portal);
    });

    test('portal sem faltas publicadas ("" ou "–"): valem as anotações; sem nada, null', () {
      final r = faltasCombinadas('', [a(11, 3, 2)])!;
      expect((r.portal, r.anotadas, r.consideradas), (null, 2, 2));
      expect(faltasCombinadas('–', const []), isNull);
      expect(faltasCombinadas('', null), isNull);
    });

    test('totalAnotado ignora quantidades inválidas', () {
      expect(totalAnotado([a(11, 1, 2), a(11, 2, 0), a(11, 3, -1), a(11, 4, 3)]), 5);
    });

    test('o aviso de faltas conta as anotadas quando passam das do portal', () {
      const nota = NotasDisciplina(disciplina: 'Direito Penal', situacao: 'Matrícula', faltas: '2', cargaHoraria: 72);
      expect(faltasConsideradas(nota, [a(11, 3, 4), a(11, 10, 4), a(11, 17, 4)]), '12');
      final s = situacaoFaltas(faltasConsideradas(nota, [a(11, 3, 4), a(11, 10, 4), a(11, 17, 4)]),
          cargaHoraria: 72, permitidasSemCarga: 16)!;
      expect(s.nivel, NivelFaltas.atencao);
      expect(faltasConsideradas(nota, const []), '2');
    });
  });

  group('sugestão de quantas faltas anotar', () {
    // O portal conta uma falta por hora-aula (P1, P2… da chamada). Bloco de 50 min = 1.
    Aula aula(String d, int dia, int ini, int fim) => Aula(disciplina: d, diaSemana: dia, inicioMin: ini, fimMin: fim);

    test('hora-aula de 50 min: 19h às 20h40 são 2; 18h às 21h20 são 4', () {
      expect(horasAulaDoBloco(aula('x', 1, 19 * 60, 20 * 60 + 40)), 2);
      expect(horasAulaDoBloco(aula('x', 1, 18 * 60, 21 * 60 + 20)), 4);
      expect(horasAulaDoBloco(aula('x', 1, 600, 610)), 1);
    });

    final aulas = [
      aula('Direito Civil VI', 2, 19 * 60, 20 * 60 + 40),
      aula('Direito Civil VI', 2, 20 * 60 + 50, 22 * 60 + 30),
      aula('Direito Penal', 3, 19 * 60, 20 * 60 + 40),
    ];

    test('soma os blocos da disciplina no dia escolhido, com o nome escrito diferente', () {
      // 01/12/2026 é uma terça.
      expect(sugestaoDeFaltas(aulas, 'DIREITO CIVIL VI (T01)', DateTime(2026, 12, 1)), 4);
      expect(sugestaoDeFaltas(aulas, 'Direito Penal', DateTime(2026, 12, 2)), 2);
    });

    test('sem aula da disciplina nesse dia ou sem horários: null', () {
      expect(sugestaoDeFaltas(aulas, 'Direito Penal', DateTime(2026, 12, 1)), isNull);
      expect(sugestaoDeFaltas(null, 'Direito Penal', DateTime(2026, 12, 1)), isNull);
    });
  });

  group('guardar as anotações no celular', () {
    final f = FaltasAnotadas.instancia;
    final agora = DateTime(2026, 12, 7, 10);
    setUp(() async {
      FaltasAnotadas.semCofre = true;
      await f.limpar();
    });

    test('anota, lê em ordem de data e separa por semestre e disciplina', () async {
      await f.anotar(sem, 'Direito Penal', DateTime(2026, 11, 10), 2, agora: agora);
      await f.anotar(sem, 'Direito Penal', DateTime(2026, 11, 3, 15, 30), 2, agora: agora);
      await f.anotar(sem, 'Direito Civil VI', DateTime(2026, 11, 4), 4, agora: agora);
      expect(
        [for (final x in f.de(sem, 'DIREITO PENAL (T01)')) (x.data, x.quantidade)],
        [(DateTime(2026, 11, 3), 2), (DateTime(2026, 11, 10), 2)],
      );
      expect(f.de('1° Semestre / 2026', 'Direito Penal'), isEmpty);
      expect(f.de(null, 'Direito Penal'), isEmpty);
    });

    test('anotar de novo no mesmo dia troca a quantidade, sem duplicar', () async {
      await f.anotar(sem, 'Direito Penal', DateTime(2026, 11, 3), 2, agora: agora);
      await f.anotar(sem, 'Direito Penal', DateTime(2026, 11, 3), 1, agora: agora);
      expect([for (final x in f.de(sem, 'Direito Penal')) x.quantidade], [1]);
    });

    test('remover apaga só aquele dia', () async {
      await f.anotar(sem, 'Direito Penal', DateTime(2026, 11, 3), 2, agora: agora);
      await f.anotar(sem, 'Direito Penal', DateTime(2026, 11, 10), 2, agora: agora);
      await f.remover(sem, 'Direito Penal', DateTime(2026, 11, 3));
      expect([for (final x in f.de(sem, 'Direito Penal')) x.data], [DateTime(2026, 11, 10)]);
    });

    test('quantidade fora de 1 a 8 ou dia futuro não é gravado', () async {
      expect(() => f.anotar(sem, 'Direito Penal', DateTime(2026, 11, 3), 0, agora: agora), throwsArgumentError);
      expect(() => f.anotar(sem, 'Direito Penal', DateTime(2026, 11, 3), 9, agora: agora), throwsArgumentError);
      expect(() => f.anotar(sem, 'Direito Penal', DateTime(2026, 12, 8), 2, agora: agora), throwsArgumentError);
      expect(f.de(sem, 'Direito Penal'), isEmpty);
    });

    test('o formato guardado volta igual', () {
      final x = AnotacaoFalta.deMapa(a(11, 3, 2).paraMapa())!;
      expect((x.data, x.quantidade), (DateTime(2026, 11, 3), 2));
      expect(a(11, 3, 2).paraMapa(), {'data': '2026-11-03', 'quantidade': 2});
    });
  });
}
