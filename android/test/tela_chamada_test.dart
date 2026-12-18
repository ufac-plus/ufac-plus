// Tela da chamada com um portal falso: nada sai do computador.
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/professor.dart';
import 'package:ufac_no_bolso/screens/chamada.dart';
import 'package:ufac_no_bolso/session/regras_sessao.dart';
import 'package:ufac_no_bolso/session/sessao.dart';
import 'package:ufac_no_bolso/theme/app_tema.dart';

String _fx() => File('fixtures/professor_chamada.html').readAsStringSync();

const _turma = TurmaProfessor(id: '1001', disciplina: 'Direito Civil I', nome: 'Turma A');
final _aula = AulaAgenda(data: DateTime(2026, 12, 9), inicioMin: 600, fimMin: 700, chamadaLancada: false, idAgenda: '555');

Future<void> _abrir(WidgetTester tester) async {
  await tester.binding.setSurfaceSize(const Size(412, 1400));
  await tester.pumpWidget(MaterialApp(theme: AppTema.claro, home: TelaChamada(turma: _turma, aula: _aula)));
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets('mostra os alunos, lança e confere', (tester) async {
    var html = _fx();
    String? scriptEnviado;
    Sessao.instancia.leitor = (sistema, url) async =>
        url.contains('horaaula') ? PaginaLida(ResultadoVerificacao.ativa, html) : const PaginaLida(ResultadoVerificacao.semResposta);
    Sessao.instancia.executor = (sistema, url, script) async {
      expect(sistema, Sistema.professor);
      scriptEnviado = script;
      // O portal salvou: Bruno (9002) fica presente nas duas horas-aula.
      html = html.replaceAll('class="periodoLocal aluno-ausente-local" aluno="9002"', 'class="periodoLocal aluno-presente-local" aluno="9002"')
          .replaceAll('class="periodoLocal aluno-branco-local" aluno="9002"', 'class="periodoLocal aluno-presente-local" aluno="9002"');
      return ('enviado:12', ResultadoVerificacao.ativa);
    };
    await _abrir(tester);
    expect(find.text('Ana Clara de Teste'), findsOneWidget);
    expect(find.text('Justificada'), findsOneWidget);
    expect(find.text('Lançar chamada'), findsOneWidget);

    await tester.tap(find.text('Todos presentes'));
    await tester.pump();
    expect(find.text('2 presentes'), findsOneWidget);

    await tester.tap(find.text('Lançar chamada'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Lançar'));
    await tester.pumpAndSettle();

    expect(scriptEnviado, contains('"9002":{"1":true,"2":true}'));
    expect(find.text('Chamada lançada e conferida'), findsOneWidget);
    expect(find.text('Conferir no portal'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('aponta quem ficou diferente depois do envio', (tester) async {
    Sessao.instancia.leitor = (_, url) async => PaginaLida(ResultadoVerificacao.ativa, _fx());
    Sessao.instancia.executor = (_, _, _) async => ('enviado:12', ResultadoVerificacao.ativa);
    await _abrir(tester);
    await tester.tap(find.text('Todos presentes'));
    await tester.pump();
    await tester.tap(find.text('Lançar chamada'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Lançar'));
    await tester.pumpAndSettle();
    expect(find.text('O portal ficou diferente em 1 aluno'), findsOneWidget);
    expect(find.text('Bruno Exemplo Lima'), findsOneWidget);
  });

  testWidgets('nada é enviado quando a página recusa', (tester) async {
    Sessao.instancia.leitor = (_, url) async => PaginaLida(ResultadoVerificacao.ativa, _fx());
    Sessao.instancia.executor = (_, _, _) async => ('erro:bloqueada', ResultadoVerificacao.ativa);
    await _abrir(tester);
    await tester.tap(find.text('Lançar chamada'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Lançar'));
    await tester.pumpAndSettle();
    expect(find.text('Nada foi lançado'), findsOneWidget);
    expect(find.text('O portal não deixa mais alterar esta chamada.'), findsOneWidget);
  });

  testWidgets('chamada fechada pelo portal: só ver', (tester) async {
    final bloqueada = _fx().replaceFirst('<permitealteracao>true', '<permitealteracao>false');
    Sessao.instancia.leitor = (_, url) async => PaginaLida(ResultadoVerificacao.ativa, bloqueada);
    await _abrir(tester);
    expect(find.textContaining('não deixa mais alterar'), findsOneWidget);
    expect(find.text('Lançar chamada'), findsNothing);
  });

  testWidgets('sessão caída pede para entrar de novo', (tester) async {
    Sessao.instancia.leitor = (_, url) async => const PaginaLida(ResultadoVerificacao.expirada);
    await _abrir(tester);
    expect(find.text('Entre de novo no Portal do Professor'), findsOneWidget);
  });
}
