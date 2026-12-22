// #56: a carteira fica só na pasta do app, troca de tipo sem sobrar a antiga, e "Sair" apaga.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/carteira.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late Directory pasta;
  setUp(() {
    pasta = Directory.systemTemp.createTempSync('carteira');
    CarteiraEstudante.pastaDeTeste = pasta;
  });
  tearDown(() {
    CarteiraEstudante.pastaDeTeste = null;
    pasta.deleteSync(recursive: true);
  });

  test('guardar foto, trocar por PDF, apagar', () async {
    final c = CarteiraEstudante.instancia;
    await c.carregar();
    expect(c.guardada, isFalse);
    await c.guardarBytes([1, 2, 3], pdf: false);
    expect(c.pdf, isFalse);
    expect(File('${pasta.path}/carteira.jpg').existsSync(), isTrue);
    await c.guardarBytes('%PDF-1.4'.codeUnits, pdf: true);
    expect(c.pdf, isTrue);
    expect(File('${pasta.path}/carteira.jpg').existsSync(), isFalse);
    await c.carregar();
    expect(c.arquivo!.path, endsWith('carteira.pdf'));
    await c.remover();
    expect(c.guardada, isFalse);
    expect(pasta.listSync(), isEmpty);
  });
}
