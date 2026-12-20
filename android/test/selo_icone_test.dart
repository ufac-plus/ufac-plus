import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/classroom.dart';
import 'package:ufac_no_bolso/data/selo_icone.dart';
import 'package:ufac_no_bolso/screens/relatar.dart';

void main() {
  test('aluno: o selo conta as atividades da lista', () {
    final lista = [
      Atividade(id: '1', titulo: 'A', prazo: DateTime(2026, 12, 20), situacao: SituacaoEntrega.pendente),
      Atividade(id: '2', titulo: 'B', prazo: DateTime(2026, 12, 21), situacao: SituacaoEntrega.pendente),
    ];
    expect(pendenciasDoSelo(professor: false, atividades: lista), 2);
    expect(pendenciasDoSelo(professor: false), 0);
  });

  test('professor sem turmas lidas: selo zerado', () {
    expect(pendenciasDoSelo(professor: true), 0);
  });

  test('sugestão leva só a versão, sem modelo nem registro técnico', () {
    final t = montarSugestao(versao: '0.1.23', android: '15');
    expect(t, contains('Versão do app: 0.1.23'));
    expect(t, contains('Android: 15'));
    expect(t, isNot(contains('Celular')));
    expect(t, isNot(contains('Eventos')));
  });
}
