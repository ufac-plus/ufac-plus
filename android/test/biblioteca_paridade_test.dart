// #49: dois livros do mesmo minuto não se confundem, e o livro atrasado aparece no widget.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/data/biblioteca.dart';
import 'package:ufac_no_bolso/data/widget_horarios.dart';

void main() {
  test('título normalizado ignora autor, acento, espaço antes de pontuação e ponto final', () {
    expect(tituloNormalizado('Curso de exemplo : parte geral / Souza, Maria.'), 'curso de exemplo: parte geral');
    expect(tituloNormalizado('Teoria geral de exemplo /'), 'teoria geral de exemplo');
    expect(tituloNormalizado('Manual fictício'), 'manual ficticio');
  });

  test('mesmo minuto, um devolvido: só o que está na Renovação fica com você', () {
    final retirada = DateTime(2026, 10, 26, 10);
    final historico = [
      EmprestimoHistorico(titulo: 'Manual fictício de contratos /', retirada: retirada, entrega: DateTime(2026, 11, 5)),
      EmprestimoHistorico(titulo: 'Teoria geral de exemplo /', retirada: retirada, entrega: DateTime(2026, 10, 30)),
    ];
    final ativos = [EmprestimoAtivo(titulo: 'Manual fictício de contratos', retirada: retirada)];
    final cruzado = cruzarComRenovacao(historico, ativos);
    expect(cruzado.map((e) => e.naRenovacao), [true, false]);
    expect(cruzado.where((e) => e.comVoce(DateTime(2026, 11, 2))).map((e) => e.titulo), ['Manual fictício de contratos /']);
  });

  test('subtítulo: "Curso" casa com "Curso: parte geral", mas "Direito civil" não casa com "Direito civil II"', () {
    final r = DateTime(2026, 10, 13, 15, 10);
    final h = [EmprestimoHistorico(titulo: 'Curso de direito : parte geral / Souza.', retirada: r)];
    expect(cruzarComRenovacao(h, [EmprestimoAtivo(titulo: 'Curso de direito', retirada: r)]).single.naRenovacao, isTrue);
    final h2 = [EmprestimoHistorico(titulo: 'Direito civil II', retirada: r)];
    expect(cruzarComRenovacao(h2, [EmprestimoAtivo(titulo: 'Direito civil', retirada: r)]).single.naRenovacao, isFalse);
  });

  test('widget: livro atrasado não some', () {
    final atrasado = EmprestimoHistorico(
      titulo: 'Livro',
      retirada: DateTime(2026, 12, 1),
      entrega: DateTime(2026, 12, 15),
      naRenovacao: true,
    );
    final dados = dadosDoWidget(const <Aula>[], DateTime(2026, 12, 18, 8), emprestimos: [atrasado]);
    final avisos = ((dados['dias'] as Map)['2026-12-18'] as Map)['avisos'] as List;
    expect(avisos.first, {'i': 'livro', 't': 'Devolver livro', 'v': 'atrasado', 'forte': true});
  });
}
