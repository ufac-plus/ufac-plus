// #57: cartões da Início.
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/preferencias.dart';
import 'package:ufac_no_bolso/theme/app_tema.dart';
import 'package:ufac_no_bolso/ui/edicao_inicio.dart';
import 'package:ufac_no_bolso/data/inicio_cartoes.dart';

void main() {
  testesDaEdicao();
  test('nada salvo é o padrão; vazio é escolha; lixo e repetidos somem', () {
    expect(lerCartoes(null), cartoesPadrao);
    expect(lerCartoes(''), isEmpty);
    expect(lerCartoes('mapa,xyz,mapa,saldo'), [CartaoInicio.mapa, CartaoInicio.saldo]);
    expect(lerCartoes(gravarCartoes(cartoesPadrao)), cartoesPadrao);
  });
  test('pôr, tirar e reordenar', () {
    var l = adicionarCartao([CartaoInicio.saldo], CartaoInicio.mapa);
    expect(l, [CartaoInicio.saldo, CartaoInicio.mapa]);
    expect(adicionarCartao(l, CartaoInicio.mapa), l);
    l = reordenarCartao([CartaoInicio.saldo, CartaoInicio.aula, CartaoInicio.mapa], 0, 2);
    expect(l, [CartaoInicio.aula, CartaoInicio.mapa, CartaoInicio.saldo]);
    expect(reordenarCartao(l, 2, 0).first, CartaoInicio.saldo);
    expect(removerCartao(l, CartaoInicio.mapa), [CartaoInicio.aula, CartaoInicio.saldo]);
    expect(cartoesDisponiveis(cartoesPadrao), [CartaoInicio.biblioteca, CartaoInicio.editais, CartaoInicio.mapa, CartaoInicio.calendario]);
  });
}

void testesDaEdicao() {
  Future<void> montar(WidgetTester t) async {
    FlutterSecureStorage.setMockInitialValues({});
    await Preferencias.instancia.definirCartoesInicio([...cartoesPadrao]);
    await t.pumpWidget(
      MaterialApp(
        theme: AppTema.claro,
        home: Scaffold(
          body: SingleChildScrollView(
            child: ListenableBuilder(
              listenable: Preferencias.instancia,
              builder: (_, _) => CartoesEditaveis(cartao: (c) => Text('conteúdo ${c.nome}')),
            ),
          ),
        ),
      ),
    );
  }

  testWidgets('na própria Início: − tira, "Adicionar cartões" põe, Restaurar volta ao padrão', (t) async {
    final sem = t.ensureSemantics();
    await montar(t);
    expect(find.text('Arraste os cartões para reorganizar ou toque no − para tirar.', findRichText: true), findsOneWidget);
    expect(find.bySemanticsLabel('Tirar Saldo do RU da Início'), findsOneWidget);
    await t.tap(find.bySemanticsLabel('Tirar Saldo do RU da Início'));
    await t.pump();
    expect(Preferencias.instancia.cartoesInicio, isNot(contains(CartaoInicio.saldo)));
    await t.ensureVisible(find.bySemanticsLabel('Pôr Mapa do campus na Início'));
    await t.tap(find.bySemanticsLabel('Pôr Mapa do campus na Início'));
    await t.pump();
    expect(Preferencias.instancia.cartoesInicio.last, CartaoInicio.mapa);
    await t.ensureVisible(find.text('Restaurar o padrão'));
    await t.tap(find.text('Restaurar o padrão'));
    await t.pump();
    expect(Preferencias.instancia.cartoesInicio, cartoesPadrao);
    sem.dispose();
  });

  testWidgets('Concluir sai do modo de edição', (t) async {
    await montar(t);
    editandoInicio.value = true;
    await t.ensureVisible(find.text('Concluir'));
    await t.tap(find.text('Concluir'));
    expect(editandoInicio.value, isFalse);
  });
}
