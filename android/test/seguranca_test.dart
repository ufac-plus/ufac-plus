// Auditoria de 19/12/2026: atualização só com a assinatura do app e login avisado só pela página da Ufac.
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/atualizacoes.dart';
import 'package:ufac_no_bolso/session/credenciais.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const canal = MethodChannel('maisufac/atualizacao');
  final mensageiro = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  tearDown(() => mensageiro.setMockMethodCallHandler(canal, null));

  test('só confia no APK quando o Android confirma a assinatura', () async {
    Object? resposta = true;
    mensageiro.setMockMethodCallHandler(canal, (c) async {
      expect(c.method, 'conferirApk');
      expect(c.arguments, {'caminho': '/x.apk'});
      return resposta;
    });
    expect(await apkConfiavel('/x.apk'), isTrue);
    resposta = false;
    expect(await apkConfiavel('/x.apk'), isFalse);
    resposta = null;
    expect(await apkConfiavel('/x.apk'), isFalse);
  });

  test('erro ou falta da conferência conta como não confiável', () async {
    expect(await apkConfiavel('/x.apk'), isFalse);
    mensageiro.setMockMethodCallHandler(canal, (_) async => throw PlatformException(code: 'erro'));
    expect(await apkConfiavel('/x.apk'), isFalse);
  });

  test('o login digitado só vem dos sites de login da Ufac', () {
    // O plugin compara a origem inteira (Matcher.matches).
    bool aceita(String origem) => origensDoLogin.any((p) => RegExp('^(?:$p)\$').hasMatch(origem));
    expect(aceita('https://portal.ufac.br'), isTrue);
    expect(aceita('https://sistemas.ufac.br'), isTrue);
    for (final o in ['http://portal.ufac.br', 'https://calendar.google.com', 'https://portal.ufac.br.evil.dev', 'https://portalxufac.br', 'null']) {
      expect(aceita(o), isFalse, reason: o);
    }
  });

  test('a cópia para outro celular fica bloqueada', () {
    final manifesto = File('android/app/src/main/AndroidManifest.xml').readAsStringSync();
    expect(manifesto, contains('android:allowBackup="false"'));
    expect(manifesto, contains('android:dataExtractionRules="@xml/regras_de_copia"'));
    final regras = File('android/app/src/main/res/xml/regras_de_copia.xml').readAsStringSync();
    for (final parte in ['cloud-backup', 'device-transfer']) {
      final bloco = regras.split('<$parte>')[1].split('</$parte>').first;
      for (final d in ['root', 'file', 'database', 'sharedpref', 'external']) {
        expect(bloco, contains('domain="$d"'));
      }
    }
  });
}
