// Issue #14: lembrete local 15 min antes da refeição escolhida.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/config.dart';
import 'package:ufac_no_bolso/data/lembrete_refeicao.dart';

void main() {
  // Segunda, 7 de dezembro de 2026, 8h.
  final segunda = DateTime(2026, 12, 7, 8);

  test('15 min antes, só de segunda a sexta, 14 dias à frente', () {
    final avisos = planejarLembretes({Refeicao.almoco}, segunda);
    expect(avisos.first.quando, DateTime(2026, 12, 7, 10, 45));
    expect(avisos.every((a) => a.quando.weekday <= DateTime.friday), isTrue);
    expect(avisos.length, 10); // duas semanas úteis, sem feriado
    expect(avisos.last.quando.isBefore(DateTime(2026, 12, 21)), isTrue);
    expect(avisos.map((a) => a.id).toSet().length, avisos.length);
    expect(avisos.every((a) => a.id >= 7200), isTrue, reason: 'os do Classroom usam 7100–7106');
  });

  test('refeição que já passou hoje não é agendada', () {
    final avisos = planejarLembretes({Refeicao.cafe, Refeicao.almoco}, segunda);
    expect(avisos.first.titulo, 'Almoço às 11h'); // o café de hoje (6h15) já passou
    expect(avisos.where((a) => a.quando.day == 8).length, 2);
  });

  test('pula feriado, mas não ponto facultativo', () {
    // 28/12/2026 (segunda) é Aniversário de Rio Branco.
    final natal = planejarLembretes({Refeicao.jantar}, DateTime(2026, 12, 21, 8));
    expect(natal.where((a) => a.quando.day == 25 && a.quando.month == 12), isEmpty);
    expect(natal.where((a) => a.quando.day == 28 && a.quando.month == 12), isEmpty);
    // Carnaval de 2026 (16 e 17/02) é ponto facultativo: o lembrete continua.
    final carnaval = planejarLembretes({Refeicao.almoco}, DateTime(2026, 2, 16, 8));
    expect(carnaval.first.quando, DateTime(2026, 2, 16, 10, 45));
  });

  test('o texto nunca diz que o RU está aberto e o saldo baixo vai sem valor', () {
    final normal = planejarLembretes({Refeicao.jantar}, segunda).first;
    expect(normal.titulo, 'Jantar às 18h');
    expect(normal.texto, 'Horário do jantar no RU: 18h às 19h30.');
    final baixo = planejarLembretes({Refeicao.jantar}, segunda, saldoBaixo: true).first;
    expect(baixo.texto, endsWith('Saldo baixo, recarregue.'));
    for (final a in [normal, baixo]) {
      expect('${a.titulo} ${a.texto}'.toLowerCase(), isNot(anyOf(contains('aberto'), contains('r\$'), contains('qr'))));
    }
  });

  test('sem refeição escolhida, nada', () {
    expect(planejarLembretes({}, segunda), isEmpty);
  });
}
