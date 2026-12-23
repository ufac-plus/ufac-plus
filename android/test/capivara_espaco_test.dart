// A capivara da Início não pode encostar nos botões do cabeçalho (compartilhar, avisos e menu).
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/data/preferencias.dart';
import 'package:ufac_no_bolso/data/repositorio_portal.dart';
import 'package:ufac_no_bolso/screens/casca.dart';
import 'package:ufac_no_bolso/session/sessao.dart';
import 'package:ufac_no_bolso/theme/app_tema.dart';
import 'package:ufac_no_bolso/ui/componentes.dart';

void main() {
  // Com a fonte de verdade: a de teste é mais larga, quebra o título e disfarça o aperto.
  setUpAll(() async {
    final fonte = FontLoader('PlusJakartaSans')..addFont(rootBundle.load('assets/fonts/PlusJakartaSans-Variable.ttf'));
    await fonte.load();
  });

  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    Sessao.instancia.leitor = (_, _) async => const PaginaLida(ResultadoVerificacao.semResposta);
    RepositorioPortal.instancia
      ..identificacao = const Identificacao(
        nome: 'Pessoa Teste de Exemplo',
        curso: 'Curso de Exemplo',
        periodo: '3',
        semestre: '2° Semestre / 2026',
      )
      ..matricula = '12345678901'
      ..aulas = const [];
  });

  testWidgets('a capivara fica abaixo dos botões; sem ela, o cartão volta a subir', (t) async {
    final sem = t.ensureSemantics();
    t.view.physicalSize = const Size(1080, 2400);
    t.view.devicePixelRatio = 2.625;
    addTearDown(t.view.reset);
    await t.pumpWidget(MaterialApp(theme: AppTema.claro, home: const Casca()));
    await t.pump(const Duration(milliseconds: 400));
    await t.pump();

    final capivara = find.bySemanticsLabel(RegExp('^Capivara do MaisUfac'));
    expect(capivara, findsOneWidget);
    final topo = t.getRect(capivara).top;
    for (final b in find.byType(BotaoRedondo).evaluate()) {
      expect(topo, greaterThanOrEqualTo(t.getRect(find.byWidget(b.widget)).bottom - 2));
    }

    final nome = find.text('Pessoa Teste de Exemplo');
    final comEla = t.getRect(nome).top;
    await Preferencias.instancia.definirNomeCapivara('Dona Capí');
    await t.pump();
    expect(t.getRect(nome).top, comEla + 14); // abre espaço para a plaquinha do nome
    await Preferencias.instancia.definirNomeCapivara('');
    await Preferencias.instancia.definirMostrarCapivara(false);
    await t.pump();
    expect(capivara, findsNothing);
    expect(t.getRect(nome).top, lessThan(comEla - 20));
    await Preferencias.instancia.definirMostrarCapivara(true);
    sem.dispose();
  });
}
