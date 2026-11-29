// Issue #8: "Lembrar devolução" com o prazo que a Biblioteca informa.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/biblioteca.dart';
import 'package:ufac_no_bolso/data/lembrete_devolucao.dart';

void main() {
  final retirada = DateTime(2026, 11, 24, 15, 10);
  final livro = LembreteDevolucao(titulo: 'Livro de teste', retirada: retirada, prazo: DateTime(2026, 12, 4));

  test('avisa 2 dias antes do prazo, às 9h, numa faixa de IDs própria', () {
    final a = planejarDevolucoes([livro], DateTime(2026, 11, 29, 10)).single;
    expect(a.quando, DateTime(2026, 12, 2, 9));
    expect(a.id, greaterThanOrEqualTo(7300), reason: 'Classroom 7100–7106 e refeição 7200–7241');
    expect(a.texto, 'Livro de teste · devolva ou renove até 04/12');
  });

  test('se faltam menos de 2 dias, não agenda nada', () {
    expect(planejarDevolucoes([livro], DateTime(2026, 12, 2, 10)), isEmpty);
  });

  test('segue o prazo novo do site e larga o livro devolvido', () {
    final agora = DateTime(2026, 11, 29);
    final renovado = EmprestimoHistorico(titulo: 'Livro de teste', retirada: retirada, entrega: DateTime(2026, 12, 14));
    expect(sincronizarDevolucoes([livro], [renovado], agora).single.prazo, DateTime(2026, 12, 14));
    final devolvido = EmprestimoHistorico(titulo: 'Livro de teste', retirada: retirada, entrega: DateTime(2026, 11, 28));
    expect(sincronizarDevolucoes([livro], [devolvido], agora), isEmpty);
    // Sem prazo no site (data informada pela pessoa): fica a da pessoa.
    final semPrazo = EmprestimoHistorico(titulo: 'Livro de teste', retirada: retirada);
    expect(sincronizarDevolucoes([livro], [semPrazo], agora).single.prazo, DateTime(2026, 12, 4));
  });
}
