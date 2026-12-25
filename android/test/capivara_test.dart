// #58: comportamento e poses da capivara (a base são os testes do web app, iphone/web/test/capivara.test.js).
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/capivara.dart';
import 'package:ufac_no_bolso/data/nome_capivara.dart';
import 'package:ufac_no_bolso/ui/capivara_sprites.dart';

const poleiro = Poleiro(x: 300, y: 200, min: 40, max: 340);
Capivara nova({bool calma = false}) => Capivara(poleiro: poleiro, largura: 390, calma: calma);
double nunca() => 0.99;
double sempre() => 0;

Capivara rodar(Capivara c, double segundos, [Sorte sorte = nunca, double dt = 1 / 60]) {
  for (var t = 0.0; t < segundos; t += dt) {
    passoCapivara(c, dt, sorte);
  }
  return c;
}

List<({String modo, PoseCapivara p, double y})> ate(Capivara c, bool Function(Capivara) cond, [double max = 20]) {
  final vistos = <({String modo, PoseCapivara p, double y})>[];
  for (var t = 0.0; t < max && !cond(c); t += 1 / 60) {
    passoCapivara(c, 1 / 60, nunca);
    vistos.add((modo: c.modo, p: poseCapivara(c, t), y: c.y));
  }
  return vistos;
}

Capivara jogadaParaCima() {
  final c = nova();
  agarrarCapivara(c, 300, 190);
  moverCapivara(c, 300, 0, 1 / 60);
  moverCapivara(c, 300, -100, 1 / 60);
  soltarCapivara(c);
  return c;
}

void main() {
  group('parada', () {
    test('começa parada no poleiro', () {
      final c = nova();
      expect((c.modo, c.x, c.y), ('parada', 300, 200));
    });
    test('cochila depois de um tempo sem ninguém mexer', () => expect(rodar(nova(), 40).modo, 'dormindo'));
    test('às vezes sai andando pela borda, sem cair do cartão', () {
      final c = nova();
      passoCapivara(c, 1 / 60, sempre);
      expect(c.modo, 'andando');
      var i = 0;
      rodar(c, 30, () => i++ % 2 == 1 ? 0.99 : 0.5);
      expect(c.x, inInclusiveRange(poleiro.min, poleiro.max));
      expect(c.y, poleiro.y);
    });
    test('com movimento reduzido não anda nem faz graça sozinha', () {
      final c = rodar(nova(calma: true), 10, sempre);
      expect((c.modo, c.x), ('parada', 300));
      expect(rodar(nova(calma: true), 60).modo, 'parada');
    });
  });

  group('toques', () {
    test('dormindo, um toque acorda assustada', () => expect(tocarCapivara(rodar(nova(), 40)).modo, 'acordando'));
    test('acordada, um toque deixa feliz e depois ela volta a ficar parada', () {
      final c = tocarCapivara(nova(), () => 0);
      expect(c.modo, 'feliz');
      rodar(c, 3);
      expect((c.modo, c.y), ('parada', poleiro.y));
    });
    test('muitos toques seguidos deixam tonta', () {
      final c = nova();
      for (var i = 0; i < 5; i++) {
        tocarCapivara(c, () => 0);
        passoCapivara(c, 0.1, nunca);
      }
      expect(c.modo, 'tonta');
    });
    test('um toque zera o tempo até o cochilo', () {
      final c = rodar(nova(), 15);
      tocarCapivara(c);
      expect(rodar(c, 15).modo, isNot('dormindo'));
    });
  });

  group('arrastar e jogar', () {
    test('agarrada, segue o dedo', () {
      final c = nova();
      agarrarCapivara(c, 300, 190);
      moverCapivara(c, 250, 120, 1 / 60);
      expect((c.modo, c.x, c.y), ('arrastada', 250, 130));
    });
    test('jogada para cima sobe, abre o paraquedas e pousa no poleiro', () {
      final c = nova();
      agarrarCapivara(c, 300, 190);
      moverCapivara(c, 300, 170, 1 / 60);
      moverCapivara(c, 300, 150, 1 / 60);
      soltarCapivara(c);
      expect(c.modo, 'voando');
      rodar(c, 0.1);
      expect(c.y, lessThan(150));
      final modos = <String>{};
      for (var t = 0.0; t < 15 && c.modo != 'parada'; t += 1 / 60) {
        passoCapivara(c, 1 / 60, nunca);
        modos.add(c.modo);
      }
      expect(modos, containsAll(['paraquedas', 'pousando']));
      expect((c.modo, c.y), ('parada', poleiro.y));
    });
    test('de paraquedas desce devagar', () {
      final c = jogadaParaCima();
      while (c.modo != 'paraquedas') {
        passoCapivara(c, 1 / 60, nunca);
      }
      expect(poseCapivara(c, 0).anim, 'paraquedas');
      rodar(c, 0.4);
      final v = <double>[];
      while (c.modo == 'paraquedas') {
        passoCapivara(c, 1 / 60, nunca);
        if (c.modo == 'paraquedas') v.add(c.vy);
      }
      expect(v.length, greaterThan(10));
      expect(v.reduce(max), lessThanOrEqualTo(90));
    });
    test('jogada de lado quica na beira da tela', () {
      final c = nova();
      agarrarCapivara(c, 300, 190);
      moverCapivara(c, 340, 150, 1 / 60);
      moverCapivara(c, 380, 110, 1 / 60);
      soltarCapivara(c);
      for (var t = 0.0; t < 1; t += 1 / 60) {
        passoCapivara(c, 1 / 60, nunca);
        expect(c.x, inInclusiveRange(0, 390));
      }
    });
    test('parou o dedo antes de soltar: só cai, sem sair voando', () {
      final c = nova();
      agarrarCapivara(c, 300, 190);
      moverCapivara(c, 300, 150, 1 / 60);
      soltarCapivara(c, parado: true);
      expect((c.vx, c.vy), (0, 0));
    });
    test('nunca fica presa fora do cartão, nem se a página rolar com ela no ar', () {
      final sorte = Random(7);
      final c = nova();
      for (var k = 0; k < 500; k++) {
        ajustarPoleiro(c, Poleiro(x: 300, y: k.isEven ? 200 : -300, min: 40, max: 340), 390);
        agarrarCapivara(c, c.x, c.y);
        for (var i = 0; i < 5; i++) {
          moverCapivara(c, sorte.nextDouble() * 390, sorte.nextDouble() * 844, 0.016);
        }
        soltarCapivara(c);
        rodar(c, 0.2);
        ajustarPoleiro(c, poleiro, 390);
        ate(c, (x) => x.modo == 'parada', 30);
        expect((c.modo, c.y), ('parada', poleiro.y), reason: 'arremesso $k');
      }
    });
    test('solta abaixo do cartão, liga o jetpack e sobe de volta para o poleiro', () {
      final c = nova();
      agarrarCapivara(c, 300, 190);
      moverCapivara(c, 200, 400, 1 / 60);
      moverCapivara(c, 200, 400, 1 / 60);
      soltarCapivara(c);
      expect(c.modo, 'jetpack');
      final ys = <double>[];
      final modos = <String>{};
      for (var t = 0.0; t < 10 && c.modo != 'parada'; t += 1 / 60) {
        passoCapivara(c, 1 / 60, nunca);
        ys.add(c.y);
        modos.add(c.modo);
      }
      expect(ys.reduce(min), lessThan(poleiro.y));
      expect(ys.reduce(max), lessThanOrEqualTo(410));
      expect(modos, contains('pousando'));
      expect((c.modo, c.y), ('parada', poleiro.y));
      expect(c.x, inInclusiveRange(poleiro.min, poleiro.max));
    });
    test('balançada de um lado para o outro fica tonta ao ser solta', () {
      final c = nova();
      agarrarCapivara(c, 300, 190);
      for (var i = 0; i < 8; i++) {
        moverCapivara(c, i.isOdd ? 340 : 260, 150, 1 / 30);
      }
      moverCapivara(c, 300, 190, 1 / 30);
      moverCapivara(c, 300, 190, 1 / 30);
      soltarCapivara(c);
      rodar(c, 3);
      expect(['tonta', 'pousando'], contains(c.modo));
      expect(c.tontura, greaterThan(0));
    });
  });

  group('sacudir o celular', () {
    test('deixa tonta e a tontura passa sozinha', () {
      final c = sacudirCapivara(nova());
      expect(c.modo, 'tonta');
      expect(rodar(c, 6).modo, 'parada');
    });
    test('acorda quem estava dormindo', () => expect(sacudirCapivara(rodar(nova(), 40)).modo, 'tonta'));
    test('três trancos fortes em menos de um segundo contam; parado ou espaçado não', () {
      var d = criarDetectorSacudida();
      final fortes = [for (var i = 0; i < 6; i++) d(i.isEven ? 25 : -25, 0, 9.8, i * 0.1)];
      expect(fortes, contains(true));
      d = criarDetectorSacudida();
      expect([for (var i = 0; i < 30; i++) d(0.3 * (i % 3), 0, 9.8, i * 0.05)], everyElement(false));
      d = criarDetectorSacudida();
      expect([for (var i = 0; i < 6; i++) d(i.isEven ? 25 : -25, 0, 9.8, i * 1.0)], everyElement(false));
    });
  });

  group('nome', () {
    test('guarda só o que dá para desenhar, com no máximo 16 letras', () {
      expect(limparNomeCapivara('  Dona   Capí 😀 '), 'Dona Capí');
      expect(limparNomeCapivara('abcdefghijklmnopqrstuvwxyz'), 'abcdefghijklmnop');
      expect((limparNomeCapivara(null), limparNomeCapivara('😀')), ('', ''));
    });
    test('toda letra tem 11 linhas e cabe em 5 pixels; o nome mais largo cabe na tela', () {
      for (final MapEntry(:key, :value) in letrasCapivara.entries) {
        expect(value, hasLength(11), reason: key);
        final d = desenharNomeCapivara(key);
        expect(d.largura, inInclusiveRange(1, 5), reason: key);
        expect(d.pixels.isEmpty, key == ' ');
      }
      expect(desenharNomeCapivara('W' * 16).largura, 95);
    });
  });

  group('poses e desenhos', () {
    test('cada modo aponta para uma animação da tabela', () {
      final c = nova();
      for (final modo in [
        'parada', 'andando', 'dormindo', 'acordando', 'feliz', 'tonta', 'arrastada', 'voando', 'paraquedas', //
        'pousando', 'jetpack', 'baralho', 'caixa', 'ovni', 'abduzida', 'danca', 'bocejo', 'mortal', 'brava',
      ]) {
        c.modo = modo;
        for (final t in [0.0, 0.3, 0.7, 2.1]) {
          c.t = t;
          expect(animacoesCapivara[poseCapivara(c, t).anim], isNotNull, reason: '$modo $t');
        }
      }
    });
    test('todo quadro da tabela cabe na folha de imagens', () {
      // Largura e altura ficam no cabeçalho do PNG.
      final d = ByteData.sublistView(File('assets/capivara.png').readAsBytesSync(), 16, 24);
      for (final MapEntry(:key, :value) in animacoesCapivara.entries) {
        expect((value.quadros.reduce(max) + 1) * 56, lessThanOrEqualTo(d.getUint32(0)), reason: key);
        expect((value.linha + 1) * 56, lessThanOrEqualTo(d.getUint32(4)), reason: key);
        if (value.tempos case final t?) expect(t, hasLength(value.quadros.length), reason: key);
      }
    });
    test('todas as linhas de um enfeite têm a mesma largura e só usam cores da paleta', () {
      for (final MapEntry(:key, :value) in enfeitesCapivara.entries) {
        expect(value.map((l) => l.length).toSet(), hasLength(1), reason: key);
        for (final ch in value.join().split('')) {
          expect(ch == '.' || paletaCapivara.containsKey(ch), isTrue, reason: '$key: $ch');
        }
      }
    });
  });

  group('animações sorteadas', () {
    test('o sorteio alcança todas as animações, e as secretas são as mais raras', () {
      final contagem = <String, int>{};
      for (var r = 0.0; r < 1; r += 0.001) {
        final t = escolherTruque(() => r);
        contagem[t] = (contagem[t] ?? 0) + 1;
      }
      expect(contagem.keys.toSet(), {for (final (nome, _) in truquesCapivara) nome});
      final comuns = contagem.entries.where((e) => !secretasCapivara.contains(e.key)).map((e) => e.value);
      expect(secretasCapivara.map((s) => contagem[s]!).reduce(max), lessThan(comuns.reduce(min)));
    });
    test('parada, de vez em quando faz uma animação sorteada sozinha', () {
      final c = nova();
      passoCapivara(c, 1 / 60, () => 0.0025);
      expect(['parada', 'andando'], isNot(contains(c.modo)));
    });
    test('caixa: termina saindo da caixa fechada; um toque faz pular para fora', () {
      final c = fazerTruque(nova(), 'caixa');
      final caixa = animacoesCapivara['caixa']!;
      final vistos = ate(c, (x) => x.modo == 'parada').where((v) => v.modo == 'caixa');
      expect({for (final v in vistos) caixa.quadroEm(v.p.t)}, {0, 1, 2, 3, 4});
      expect(c.modo, 'parada');
      final d = rodar(fazerTruque(nova(), 'caixa'), 1);
      expect(tocarCapivara(d).modo, 'acordando');
    });
    test('OVNI: desce, abduz e ela volta de paraquedas; toques não fazem nada', () {
      final c = fazerTruque(nova(), 'ovni');
      expect(c.ovni, isNotNull);
      final vistos = ate(c, (x) => x.modo == 'parada', 30);
      expect(vistos.map((v) => v.y).reduce(min), lessThan(poleiro.y - 40));
      expect(vistos.map((v) => v.modo), containsAll(['abduzida', 'paraquedas']));
      expect((c.modo, c.y), ('parada', poleiro.y));
      final d = rodar(fazerTruque(nova(), 'ovni'), 2.5);
      final antes = d.modo;
      expect(tocarCapivara(d).modo, antes);
    });
    test('dança e bocejo acabam e ela volta a ficar parada', () {
      for (final truque in ['danca', 'bocejo']) {
        final c = fazerTruque(nova(), truque);
        ate(c, (x) => x.modo == 'parada');
        expect(c.modo, 'parada');
      }
    });
    test('secretas: desenham só quadros da tabela, dos dois lados, e ela volta ao cartão', () {
      for (final secreta in secretasCapivara) {
        for (final dir in [1, -1]) {
          for (final largura in [320.0, 390.0, 900.0]) {
            final p = Poleiro(x: largura - 90, y: 200, min: 40, max: largura - 50);
            final c = fazerTruque(Capivara(poleiro: p, largura: largura)..dir = dir, secreta);
            expect(c.sumida, isTrue); // o toque passa direto para a Início
            var i = 0;
            for (; i < 60 * 25 && c.modo != 'parada'; i++) {
              passoCapivara(c, 1 / 60, () => 0.999);
              for (final item in cenaCapivara(c) ?? const <ItemCena>[]) {
                expect(animacoesCapivara, contains(item.anim), reason: secreta);
                expect(item.x.isFinite && item.y.isFinite, isTrue);
                expect(item.alfa, inInclusiveRange(0, 1));
              }
            }
            expect((c.modo, c.y, c.sumida), ('parada', 200, false), reason: '$secreta $dir $largura');
          }
        }
      }
    });
    test('nyan: voa sem nunca pular tanto de um quadro para o outro que pareça travar', () {
      for (final largura in [360.0, 411.0, 900.0]) {
        final p = Poleiro(x: largura - 90, y: 200, min: 40, max: largura - 50);
        final c = fazerTruque(Capivara(poleiro: p, largura: largura), 'nyan');
        final xs = <double>[];
        while (c.modo == 'nyan') {
          if (cenaCapivara(c) case final itens?) xs.add(itens.last.x);
          passoCapivara(c, 1 / 60, () => 0.999);
        }
        final passos = [for (var i = 1; i < xs.length; i++) (xs[i] - xs[i - 1]).abs()];
        // Descontada a volta pela beira da tela, um quarto do corpo dela por quadro.
        expect(passos.where((d) => d < largura / 2).reduce(max), lessThan(19), reason: '$largura');
        expect(passos.last, lessThan(1)); // e chega freando
      }
    });
    test('um toque raramente chama uma secreta; com movimento reduzido, nunca', () {
      for (final (r, nome) in [(0.951, 'nyan'), (0.965, 'comecome'), (0.98, 'paciencia'), (0.999, 'setas')]) {
        expect(tocarCapivara(nova(), () => r).modo, nome);
        expect(tocarCapivara(nova(calma: true), () => r).modo, 'danca');
      }
    });
    test('mortal: gira no ar, cai de pé e comemora', () {
      final c = fazerTruque(nova(), 'mortal');
      final vistos = ate(c, (x) => x.modo == 'parada');
      expect(vistos.map((v) => v.y).reduce(min), lessThan(poleiro.y - 30));
      expect(vistos.map((v) => v.p.anim), containsAll(['mortal', 'fimDoMortal']));
      expect((c.modo, c.y), ('parada', poleiro.y));
    });
    test('um toque faz uma graça sorteada e depois ela volta a ficar parada', () {
      final gracas = <String>{};
      for (final r in [0, 0.4, 0.8, 0.94]) {
        final c = tocarCapivara(nova(), () => r.toDouble());
        gracas.add(c.modo);
        ate(c, (x) => x.modo == 'parada');
        expect((c.modo, c.y), ('parada', poleiro.y));
      }
      expect(gracas.length, greaterThan(1));
      expect({'feliz', 'mortal', 'danca'}.containsAll(gracas), isTrue);
    });
  });

  group('raiva', () {
    test('muitos toques seguidos deixam brava', () {
      final c = nova();
      for (var i = 0; i < 12; i++) {
        tocarCapivara(c, () => 0);
        passoCapivara(c, 0.1, nunca);
      }
      expect((c.modo, poseCapivara(c, 0).anim), ('brava', 'brava'));
    });
    test('sacudir também irrita', () {
      final c = nova();
      for (var i = 0; i < 4; i++) {
        sacudirCapivara(c);
        rodar(c, 0.2);
      }
      expect(c.modo, 'brava');
    });
    test('a raiva passa sozinha e depois um toque volta a ser carinho', () {
      final c = nova();
      for (var i = 0; i < 12; i++) {
        tocarCapivara(c, () => 0);
        passoCapivara(c, 0.1, nunca);
      }
      expect(rodar(c, 10).modo, 'parada');
      expect(tocarCapivara(c, () => 0).modo, isNot('brava'));
    });
    test('um toque de vez em quando não irrita', () {
      final c = nova();
      for (var i = 0; i < 20; i++) {
        tocarCapivara(c, () => 0);
        rodar(c, 3);
      }
      expect(c.modo, isNot('brava'));
    });
  });
}
