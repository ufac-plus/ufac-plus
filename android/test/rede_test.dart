// #51: sem internet, a falha diz "Sem internet agora." e não culpa a Ufac.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/rede.dart';

void main() {
  tearDown(() => Rede.instancia.conectado = true);
  test('com internet fica a frase de antes; sem, "Sem internet agora." mais o que continua valendo', () {
    expect(fraseDeFalha('Não consegui falar com o eTICKET agora.'), 'Não consegui falar com o eTICKET agora.');
    Rede.instancia.conectado = false;
    expect(fraseDeFalha('Não consegui falar com o eTICKET agora.'), 'Sem internet agora.');
    expect(
      fraseDeFalha('Não consegui ler o Portal agora. Mostrando os dados salvos.', resto: 'Mostrando os dados salvos.'),
      'Sem internet agora. Mostrando os dados salvos.',
    );
  });
}
