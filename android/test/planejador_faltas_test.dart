// #54: planejador de faltas ("Você ainda pode faltar X aulas").
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/data/faltas_anotadas.dart';

void main() {
  final hoje = DateTime(2026, 11, 30);
  final aulas = [
    Aula(disciplina: 'Direito Civil VI', diaSemana: DateTime.tuesday, inicioMin: 19 * 60, fimMin: 20 * 60 + 40),
    Aula(disciplina: 'Direito Civil VI', diaSemana: DateTime.tuesday, inicioMin: 20 * 60 + 50, fimMin: 22 * 60 + 30),
    Aula(disciplina: 'Outra', diaSemana: DateTime.monday, inicioMin: 8 * 60, fimMin: 9 * 60 + 40),
  ];

  test('faltas que cabem: só com carga horária e dentro do limite', () {
    expect(faltasQueCabem(const SituacaoFaltas(4, 16, NivelFaltas.tranquilo, estimado: false)), 12);
    expect(faltasQueCabem(const SituacaoFaltas(4, 16, NivelFaltas.tranquilo, estimado: true)), isNull);
    expect(faltasQueCabem(const SituacaoFaltas(17, 16, NivelFaltas.limite, estimado: false)), isNull);
  });

  test('encontros por dia, juntando os blocos do mesmo dia', () {
    final e = encontrosDaDisciplina(aulas, 'Direito Civil VI', hoje);
    expect(e, hasLength(1));
    expect(e.single.diaSemana, DateTime.tuesday);
    expect(e.single.faltas, 4);
    expect(e.single.noite, isTrue);
  });

  test('frase do plano', () {
    final plano = encontrosQueCabem(12, encontrosDaDisciplina(aulas, 'Direito Civil VI', hoje));
    expect(frasePlanoDeFaltas(12, plano), 'Você ainda pode faltar 12 aulas: cerca de 3 noites de terça (4 faltas cada).');
    expect(frasePlanoDeFaltas(2, encontrosQueCabem(2, encontrosDaDisciplina(aulas, 'Direito Civil VI', hoje))),
        'Você ainda pode faltar 2 aulas: menos que um dia inteiro desta disciplina (4 faltas cada).');
    expect(frasePlanoDeFaltas(0, null), 'Pelas contas do app, você já usou todas as faltas permitidas.');
    expect(frasePlanoDeFaltas(5, null), 'Você ainda pode faltar 5 aulas (horas-aula, como o portal conta).');
    expect(frasePlanoDeFaltas(null, null), isNull);
  });

  test('disciplina encerrada não tem plano', () {
    expect(disciplinaEncerrada('Aprovado por Média'), isTrue);
    expect(disciplinaEncerrada('Matrícula'), isFalse);
  });
}
