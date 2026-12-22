// #53: saldo do RU em refeições, pelo valor da última refeição do histórico.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/historico.dart';
import 'package:ufac_no_bolso/ui/formatos.dart';

RegistroRefeicao r(String data, String hora, double? valor) =>
    RegistroRefeicao(data: data, hora: hora, refeicao: 'Almoço', prato: '', valor: valor, status: 'Consumido');

HistoricoRu h(List<RegistroRefeicao> refeicoes) => HistoricoRu(lidoEm: DateTime(2026, 12, 1), refeicoes: refeicoes, recargas: const []);

void main() {
  test('vale o valor da refeição mais recente com valor', () {
    final hist = h([r('01/12/2026', '11:30', 1.0), r('02/12/2026', '18:00', 3.0), r('03/12/2026', '12:00', null)]);
    expect(valorDaUltimaRefeicao(hist), 3.0);
    expect(valorDaUltimaRefeicao(null), isNull);
    expect(valorDaUltimaRefeicao(h([r('01/12/2026', '11:30', null)])), isNull);
  });

  test('frase com a quantidade, sem erro de arredondamento', () {
    final um = h([r('01/12/2026', '11:30', 1.0)]);
    expect(fraseRefeicoesNoSaldo(12.5, um, formatarMoeda), 'Dá para cerca de 12 refeições, pelo valor da sua última (R\$ 1,00)');
    expect(fraseRefeicoesNoSaldo(1.0, um, formatarMoeda), startsWith('Dá para cerca de 1 refeição,'));
    expect(fraseRefeicoesNoSaldo(0.5, um, formatarMoeda), startsWith('Não dá para uma refeição'));
    expect(fraseRefeicoesNoSaldo(3.0, h([r('01/12/2026', '11:30', 0.1)]), formatarMoeda), startsWith('Dá para cerca de 30 refeições'));
    expect(fraseRefeicoesNoSaldo(null, um, formatarMoeda), isNull);
    expect(fraseRefeicoesNoSaldo(5, null, formatarMoeda), isNull);
  });
}
