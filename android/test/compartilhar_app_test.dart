import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/config.dart';
import 'package:ufac_no_bolso/screens/compartilhar_app.dart';

void main() {
  test('compartilhar leva só o texto e o link público do site', () {
    final m = mensagemCompartilharApp();
    expect(m, startsWith('MaisUfac: Portal do Aluno e RU da Ufac num app só.'));
    expect(m, endsWith(urlSite));
    expect(urlSite, 'https://ufac-plus.github.io/ufac-plus/');
    // Nada de número longo (matrícula, CPF, QR) na mensagem.
    expect(RegExp(r'\d{6,}').hasMatch(m), isFalse);
  });
}
