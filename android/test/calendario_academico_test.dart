// Issue #16: calendário acadêmico local, conferido no PDF da Resolução Consu nº 296/2026.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/calendario_academico.dart';
import 'package:ufac_no_bolso/screens/calendario.dart';
import 'package:ufac_no_bolso/theme/app_tema.dart';

void main() {
  test('datas principais batem com o PDF', () {
    EtapaCalendario etapa(String semestre, String nome) =>
        semestresCalendario.firstWhere((s) => s.nome == semestre).etapas.firstWhere((e) => e.nome == nome);
    expect(etapa('2026-2', 'Início das aulas').inicio, DateTime(2026, 10, 26));
    expect(etapa('2026-2', 'Trancamento de matrícula').fim, DateTime(2026, 12, 23));
    expect(etapa('2026-2', 'Fim das aulas').inicio, DateTime(2027, 4, 30));
    expect(etapa('2026-2', 'Exames finais').fim, DateTime(2027, 5, 5));
    expect(etapa('2027-1', 'Início das aulas').inicio, DateTime(2027, 5, 13));
    expect(etapa('2027-1', 'Exames finais').inicio, DateTime(2027, 9, 18));
    expect(etapa('2027-2', 'Fim das aulas').inicio, DateTime(2028, 2, 19));
  });

  test('férias entre as datas do PDF', () {
    expect(semAulaNoCalendario(DateTime(2026, 12, 23)), 'Recesso acadêmico');
    expect(semAulaNoCalendario(DateTime(2027, 1, 20)), 'Férias');
    expect(semAulaNoCalendario(DateTime(2027, 2, 15)), 'Férias');
    expect(semAulaNoCalendario(DateTime(2027, 2, 9)), 'Carnaval'); // dentro das férias, vale o próprio nome
    expect(semAulaNoCalendario(DateTime(2027, 2, 16)), isNull); // retorno às aulas
    expect(semAulaNoCalendario(DateTime(2027, 5, 5)), isNull); // último dia de exames
    expect(semAulaNoCalendario(DateTime(2027, 5, 6)), 'Férias');
    expect(semAulaNoCalendario(DateTime(2027, 5, 13)), isNull);
    expect(semAulaNoCalendario(DateTime(2027, 9, 24)), 'Férias');
    expect(semAulaNoCalendario(DateTime(2027, 9, 27)), isNull);
    expect(semAulaNoCalendario(DateTime(2028, 1, 3)), isNull);
  });

  test('a lista sai em ordem de data, mesmo entre semestres', () {
    final datas = [for (final p in etapasEmOrdem()) p.$2.inicio];
    for (var i = 1; i < datas.length; i++) {
      expect(datas[i].isBefore(datas[i - 1]), isFalse, reason: 'posição $i');
    }
    final nomes = [for (final p in etapasEmOrdem()) '${p.$1.nome} ${p.$2.nome}'];
    // A matrícula de 2027-1 (26/04) vem antes dos exames de 2026-2 (03/05).
    expect(nomes.indexOf('2027-1 Pedido de matrícula no Portal do Aluno'), lessThan(nomes.indexOf('2026-2 Exames finais')));
  });

  test('semestre atual vai até o fim dos exames', () {
    expect(semestreAtual(DateTime(2026, 11, 28))!.nome, '2026-2');
    expect(semestreAtual(DateTime(2027, 5, 5))!.nome, '2026-2');
    expect(semestreAtual(DateTime(2027, 5, 6))!.nome, '2027-1');
    expect(semestreAtual(DateTime(2028, 3, 1)), isNull);
  });

  group('aviso na véspera', () {
    test('começo de um prazo', () {
      final a = avisoCalendario(DateTime(2027, 5, 12, 20))!;
      expect(a.titulo, 'Amanhã: Início das aulas');
    });
    test('véspera do recesso: vale o recesso, com a volta às aulas, e o prazo que acaba junto fica no texto', () {
      final a = avisoCalendario(DateTime(2026, 12, 22))!;
      expect(a.titulo, 'Amanhã começa o recesso acadêmico');
      expect(
        a.texto,
        'Hoje é o último dia antes do recesso. As aulas voltam em 16/02. '
        'Amanhã também é o último dia: Trancamento de matrícula.',
      );
    });
    test('véspera das férias entre semestres', () {
      final a = avisoCalendario(DateTime(2027, 5, 5))!;
      expect(a.titulo, 'Amanhã começam as férias');
      expect(a.texto, 'Hoje é o último dia antes das férias. As aulas voltam em 13/05.');
    });
    test('férias coladas no recesso não avisam de novo', () {
      expect(avisoCalendario(DateTime(2027, 1, 2)), isNull);
    });
    test('último dia de um prazo sem recesso', () {
      final a = avisoCalendario(DateTime(2027, 5, 18))!;
      expect(a.titulo, 'Amanhã é o último dia: Ajuste de matrícula');
    });
    test('período avisa até quando vai', () {
      final a = avisoCalendario(DateTime(2027, 5, 2))!;
      expect(a.titulo, 'Amanhã começa: Exames finais');
      expect(a.texto, contains('até 05/05'));
    });
    test('dia sem aula fica com o aviso de feriado', () {
      expect(avisoCalendario(DateTime(2027, 3, 7)), isNull);
    });
    test('dia comum', () {
      expect(avisoCalendario(DateTime(2026, 11, 28)), isNull);
    });
  });

  testWidgets('a tela mostra os meses em grade, a partir do atual, e a fonte', (tester) async {
    await tester.pumpWidget(MaterialApp(theme: AppTema.claro, home: TelaCalendario(agora: DateTime(2027, 6, 1))));
    expect(find.text('Maio de 2027'), findsNothing);
    expect(find.text('Junho de 2027'), findsOneWidget);
    expect(find.text('Este mês'), findsOneWidget);
    expect(find.text('Aniversário do Acre'), findsOneWidget); // feriado de 15/06 na lista do mês
    expect(find.text('30'), findsWidgets); // a grade tem os dias
    await tester.scrollUntilVisible(find.text('Abrir o PDF oficial'), 300);
    expect(find.textContaining('Resolução Consu nº 296/2026'), findsOneWidget);
  });
}
