// #51: com os dois filtros dos editais ligados, o vazio explica a combinação.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/screens/editais.dart';

void main() {
  test('dois filtros: vazio da combinação', () {
    final m = semEditaisNoFiltro(nome: 'Prograd', ano: 2026, horas: true, monitoria: true, comHoras: 3, deMonitoria: 2);
    expect(m.titulo, 'Nenhum edital de monitoria com horas complementares');
    expect(m.texto, 'Há 3 editais com horas complementares e 2 de monitoria, mas nenhum com os dois. Desligue um dos filtros.');
    final nada = semEditaisNoFiltro(nome: 'Prograd', ano: 2026, horas: true, monitoria: true, comHoras: 0, deMonitoria: 0);
    expect(nada.texto, 'A Prograd não tem edital de monitoria nem com horas complementares em 2026.');
  });

  test('um filtro só', () {
    expect(semEditaisNoFiltro(nome: 'Prograd', ano: 2026, horas: false, monitoria: true, comHoras: 0, deMonitoria: 0).titulo,
        'Nenhum edital de monitoria agora');
    expect(semEditaisNoFiltro(nome: 'Proaes', ano: 2026, horas: true, monitoria: false, comHoras: 0, deMonitoria: 0).titulo,
        'Nenhum edital com horas complementares agora');
  });
}
