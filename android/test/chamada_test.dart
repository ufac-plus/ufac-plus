import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/chamada.dart';
import 'package:ufac_no_bolso/extractors/professor.dart';

String _fx(String n) => File('fixtures/$n').readAsStringSync();

void main() {
  final chamada = lerChamada(_fx('professor_chamada.html'))!;

  test('lê alunos, períodos e situações da página da chamada', () {
    expect(chamada.periodos, [1, 2]);
    expect(chamada.permiteAlteracao, isTrue);
    expect(chamada.alunos.map((a) => a.id), ['9001', '9002', '9003']);
    final ana = chamada.alunos.first;
    expect(ana.nome, 'Ana Clara de Teste');
    expect(ana.situacao, 'Matrícula');
    expect(ana.faltas, 2);
    expect(ana.periodos, {1: Presenca.presente, 2: Presenca.presente});
    expect(chamada.alunos[1].periodos, {1: Presenca.ausente, 2: Presenca.branco});
    expect(chamada.alunos[2].justificado, isTrue);
    expect(chamada.lancada, isFalse);
  });

  test('página sem a tabela ou com célula desconhecida não vira chamada', () {
    expect(lerChamada('<html><body>Sessão expirada</body></html>'), isNull);
    final estranha = _fx('professor_chamada.html').replaceFirst('aluno-presente-local', 'aluno-outro');
    expect(lerChamada(estranha), isNull);
  });

  test('chamada bloqueada pelo portal', () {
    final bloqueada = _fx('professor_chamada.html').replaceFirst(
      '<permitealteracao>true</permitealteracao>',
      '<permitealteracao>false</permitealteracao>',
    );
    expect(lerChamada(bloqueada)!.permiteAlteracao, isFalse);
  });

  test('marcação inicial: em branco começa presente; justificado fica de fora', () {
    expect(marcacaoInicial(chamada), {
      '9001': {1: true, 2: true},
      '9002': {1: false, 2: true},
    });
  });

  test('o script leva a marcação e usa as funções da própria página', () {
    final s = scriptLancarChamada({
      '9001': {1: true, 2: false},
    });
    expect(s, contains('{"9001":{"1":true,"2":false}}'));
    expect(s, contains('controleDePeriodosModificados(per)'));
    expect(s, contains('prepareCommand()'));
    expect(s, isNot(contains('.click(')));
    expect(s, isNot(contains('Encerrar')));
  });

  test('conferência aponta só quem ficou diferente do marcado', () {
    final marcado = {
      '9001': {1: true, 2: true},
      '9002': {1: false, 2: true},
      '9003': {1: false},
    };
    // Na página, 9002 continua em branco no P2; 9003 é justificado e não conta.
    expect(divergencias(chamada, marcado).map((a) => a.id), ['9002']);
    expect(divergencias(chamada, {'9001': {1: true, 2: true}}), isEmpty);
  });
}
