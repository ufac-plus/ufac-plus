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
    test('último dia do trancamento', () {
      final a = avisoCalendario(DateTime(2026, 12, 22))!;
      expect(a.titulo, 'Amanhã é o último dia: Trancamento de matrícula');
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

  testWidgets('a tela mostra a fonte e esconde semestres que já acabaram', (tester) async {
    await tester.pumpWidget(MaterialApp(theme: AppTema.claro, home: TelaCalendario(agora: DateTime(2027, 6, 1))));
    expect(find.text('Semestre 2026-2'), findsNothing);
    expect(find.text('Semestre 2027-1'), findsOneWidget);
    expect(find.text('Agora'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('Abrir o PDF oficial'), 300);
    expect(find.textContaining('Resolução Consu nº 296/2026'), findsOneWidget);
  });
}
