// #52: nota nova desde a última leitura.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/data/novidades_notas.dart';

NotasDisciplina d(String nome, String n1, {String media = ''}) => NotasDisciplina(
  disciplina: nome,
  situacao: 'Matrícula',
  notas: [NotaAvaliacao('N1', '50%', [ItemNota('Nota', '', n1)])],
  media: media,
);

void main() {
  const s = '2° Semestre / 2026';
  test('nota que apareceu ou mudou é novidade; igual com outra escrita não', () {
    final antes = [d('Civil', ''), d('Penal', '6,5')];
    expect(disciplinasComNovidade(s, antes, s, [d('Civil', '8'), d('Penal', '6.50')]), ['Civil']);
  });
  test('nota que sumiu, semestre novo ou primeira leitura não contam', () {
    expect(disciplinasComNovidade(s, [d('Civil', '8')], s, [d('Civil', '')]), isEmpty);
    expect(disciplinasComNovidade('1° Semestre / 2026', [d('Civil', '')], s, [d('Civil', '8')]), isEmpty);
    expect(disciplinasComNovidade(null, null, s, [d('Civil', '8')]), isEmpty);
    expect(disciplinasComNovidade(s, [d('Civil', '')], s, [d('Nova', '8')]), isEmpty);
  });
  test('texto da faixa', () {
    expect(textoNovidades(const []), isNull);
    expect(textoNovidades(['Civil']), 'Nova nota em Civil');
    expect(textoNovidades(['Civil', 'Penal']), 'Notas novas em 2 disciplinas');
  });
}
