// Issue #15: o que o app grava para o widget "Aulas de hoje".
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/data/widget_horarios.dart';

void main() {
  final segunda = DateTime(2026, 11, 30, 8);
  final aulas = [
    const Aula(disciplina: 'Direito Civil', diaSemana: 1, inicioMin: 20 * 60 + 40, fimMin: 22 * 60 + 20),
    const Aula(disciplina: 'Direito Penal', diaSemana: 1, inicioMin: 19 * 60, fimMin: 20 * 60 + 40),
    Aula(
      disciplina: 'Optativa que acabou',
      diaSemana: 1,
      inicioMin: 18 * 60,
      fimMin: 19 * 60,
      valeAte: DateTime(2026, 11, 20),
    ),
  ];

  test('sem leitura, o widget mostra "ainda não li seus horários"', () {
    expect(dadosDoWidget(null, segunda), {'lido': false});
  });

  test('aulas do dia em ordem, só as válidas, com horário e disciplina', () {
    final dados = dadosDoWidget(aulas, segunda);
    final dia = (dados['dias'] as Map)['2026-11-30'] as Map;
    expect(dia['aulas'], [
      {'h': '19h – 20h40', 'd': 'Direito Penal'},
      {'h': '20h40 – 22h20', 'd': 'Direito Civil'},
    ]);
    expect(((dados['dias'] as Map)['2026-12-01'] as Map)['aulas'], isEmpty);
    expect((dados['dias'] as Map).length, diasNoWidget);
  });

  test('feriado fica sem aula e com o nome', () {
    // 28/12/2026 é segunda e Aniversário de Rio Branco.
    final dia = (dadosDoWidget(aulas, segunda)['dias'] as Map)['2026-12-28'] as Map;
    expect(dia['feriado'], 'Aniversário de Rio Branco');
    expect(dia['aulas'], isEmpty);
  });

  test('nada de matrícula, QR ou saldo no que vai para o widget', () {
    final texto = jsonEncode(dadosDoWidget(aulas, segunda)).toLowerCase();
    for (final proibido in ['matr', 'qr', 'saldo', 'cpf']) {
      expect(texto, isNot(contains(proibido)));
    }
  });
}
