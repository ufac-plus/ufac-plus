// Ajustes sobre as métricas anônimas (issue #25): texto honesto nas boas-vindas, aviso antes do primeiro
// envio e a escolha da pessoa continuando depois do "Sair".
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/metricas.dart';
import 'package:ufac_no_bolso/data/preferencias.dart';
import 'package:ufac_no_bolso/screens/boas_vindas.dart';
import 'package:ufac_no_bolso/theme/app_tema.dart';

class _GuardaEmMemoria implements GuardaMetricas {
  final valores = <String, String>{};
  @override
  Future<String?> ler(String chave) async => valores[chave];
  @override
  Future<void> gravar(String chave, String? valor) async =>
      valor == null ? valores.remove(chave) : valores[chave] = valor;
}

const _dados = DadosDoAviso(versao: '0.1.16', perfil: 'aluno');

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('as boas-vindas não prometem mais que nada sai do celular', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(MaterialApp(theme: AppTema.claro, home: const TelaBoasVindas()));
    expect(find.textContaining('sem enviar nada'), findsNothing);
    expect(find.textContaining('nunca vê nem guarda'), findsNothing);
    expect(find.textContaining('estatísticas anônimas'), findsOneWidget);
  });

  test('sem a pessoa responder ao aviso, nada é enviado; "Entendi" libera', () async {
    final guarda = _GuardaEmMemoria();
    final enviados = <Map<String, Object>>[];
    final metricas = Metricas(
      guarda: guarda,
      enviar: (a) async {
        enviados.add(a);
        return true;
      },
    );
    await metricas.aoSairDoApp(_dados);
    expect(enviados, isEmpty);
    await metricas.escolher(true);
    await metricas.aoSairDoApp(_dados);
    expect(enviados.map((a) => a['tipo']), ['login', 'dia']);
  });

  test('quem desligou continua desligado depois de "Sair" e de reabrir o app', () async {
    FlutterSecureStorage.setMockInitialValues({});
    await Preferencias.instancia.carregar();
    await Preferencias.instancia.definirCompartilharMetricas(false);
    // "Sair": o cofre é apagado e as preferências voltam ao padrão.
    FlutterSecureStorage.setMockInitialValues({});
    Preferencias.instancia.limpar();
    expect(Preferencias.instancia.compartilharMetricas, isFalse);
    await Preferencias.instancia.carregar();
    expect(Preferencias.instancia.compartilharMetricas, isFalse);
    expect(metricasDoApp.ligado, isFalse);
  });

  test('a escolha fica fora do cofre: outra abertura lê a mesma resposta', () async {
    final guarda = _GuardaEmMemoria();
    await Metricas(guarda: guarda, enviar: (_) async => true).escolher(false);
    final depois = Metricas(guarda: guarda, enviar: (_) async => true);
    await depois.carregar();
    expect(depois.ligado, isFalse);
    expect(depois.avisoVisto, isTrue);
  });
}
