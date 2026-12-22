// #58: os mesmos testes da capivara do web app (iphone/web/test/capivara.test.js).
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/capivara.dart';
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

List<({String modo, QuadroCapivara q, double y})> ate(Capivara c, bool Function(Capivara) cond, [double max = 20]) {
  final vistos = <({String modo, QuadroCapivara q, double y})>[];
  for (var t = 0.0; t < max && !cond(c); t += 1 / 60) {
    passoCapivara(c, 1 / 60, nunca);
    vistos.add((modo: c.modo, q: quadroCapivara(c, t), y: c.y));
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
    test('começa sentada no poleiro', () {
      final c = nova();
      expect((c.modo, c.x, c.y), ('sentada', 300, 200));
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
      expect(c.modo, isNot('andando'));
      expect(c.x, 300);
      final d = nova(calma: true);
      passoCapivara(d, 1 / 60, () => 0.0025);
      expect(d.modo, 'sentada');
    });
  });

  group('toques', () {
    test('dormindo, um toque acorda assustada', () => expect(tocarCapivara(rodar(nova(), 40)).modo, 'acordando'));
    test('acordada, um toque deixa feliz e depois ela volta a sentar', () {
      final c = tocarCapivara(nova(), () => 0);
      expect(c.modo, 'feliz');
      rodar(c, 3);
      expect((c.modo, c.y), ('sentada', poleiro.y));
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
      for (var t = 0.0; t < 15 && c.modo != 'sentada'; t += 1 / 60) {
        passoCapivara(c, 1 / 60, nunca);
        modos.add(c.modo);
      }
      expect(modos, containsAll(['paraquedas', 'pousando']));
      expect((c.modo, c.y), ('sentada', poleiro.y));
    });
    test('de paraquedas desce devagar', () {
      final c = jogadaParaCima();
      while (c.modo != 'paraquedas') {
        passoCapivara(c, 1 / 60, nunca);
      }
      expect(quadroCapivara(c, 0).paraquedas, isTrue);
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
    test('solta abaixo do cartão, liga o jetpack e sobe de volta para o poleiro', () {
      final c = nova();
      agarrarCapivara(c, 300, 190);
      moverCapivara(c, 200, 400, 1 / 60);
      moverCapivara(c, 200, 400, 1 / 60);
      soltarCapivara(c);
      expect(c.modo, 'jetpack');
      expect(quadroCapivara(c, 0).jetpack, isTrue);
      final ys = <double>[];
      final modos = <String>{};
      for (var t = 0.0; t < 10 && c.modo != 'sentada'; t += 1 / 60) {
        passoCapivara(c, 1 / 60, nunca);
        ys.add(c.y);
        modos.add(c.modo);
      }
      expect(ys.reduce(min), lessThan(poleiro.y));
      expect(ys.reduce(max), lessThanOrEqualTo(410));
      expect(modos, contains('pousando'));
      expect((c.modo, c.y), ('sentada', poleiro.y));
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
      expect(rodar(c, 6).modo, 'sentada');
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

  group('o que desenhar e sprites', () {
    test('dormindo mostra zzz', () => expect(quadroCapivara(rodar(nova(), 40), 0).zzz, isTrue));
    test('cada modo aponta para um sprite que existe', () {
      final c = nova();
      for (final modo in [
        'sentada',
        'andando',
        'dormindo',
        'acordando',
        'feliz',
        'tonta',
        'arrastada',
        'voando',
        'paraquedas',
        'pousando',
        'jetpack',
        'caixa',
        'ovni',
        'abduzida',
        'danca',
        'bocejo',
        'mortal',
        'brava',
      ]) {
        c.modo = modo;
        for (final t in [0, 0.3, 0.7, 2.1]) {
          expect(spritesCapivara[quadroCapivara(c, t.toDouble()).sprite], isNotNull, reason: '$modo $t');
        }
      }
    });
    test('todas as linhas de um sprite têm a mesma largura e só usam cores da paleta', () {
      for (final MapEntry(:key, :value) in spritesCapivara.entries) {
        expect(value.map((l) => l.length).toSet(), hasLength(1), reason: key);
        for (final ch in value.join().split('')) {
          expect(ch == '.' || paletaCapivara.containsKey(ch), isTrue, reason: '$key: $ch');
        }
      }
    });
    test('na dança ela fica em pé: o desenho é mais alto que largo', () {
      for (final n in ['danca1', 'danca2']) {
        expect(spritesCapivara[n]!.length, greaterThan(spritesCapivara[n]![0].length));
      }
    });
  });

  group('animações sorteadas', () {
    test('o sorteio alcança todas as animações, e o OVNI é a mais rara', () {
      final contagem = <String, int>{};
      for (var r = 0.0; r < 1; r += 0.001) {
        final t = escolherTruque(() => r);
        contagem[t] = (contagem[t] ?? 0) + 1;
      }
      expect(contagem.keys.toSet(), {'bocejo', 'caixa', 'coracao', 'danca', 'mortal', 'ovni'});
      expect(contagem['ovni'], contagem.values.reduce(min));
    });
    test('parada, de vez em quando faz uma animação sorteada sozinha', () {
      final c = nova();
      passoCapivara(c, 1 / 60, () => 0.0025);
      expect(['caixa', 'danca', 'feliz', 'bocejo', 'mortal', 'ovni'], contains(c.modo));
    });
    test('caixa: se esconde, aparece um "!" e depois sai; um toque faz pular para fora', () {
      final c = fazerTruque(nova(), 'caixa');
      expect(quadroCapivara(c, 0).caixa, isTrue);
      final vistos = ate(c, (x) => x.modo == 'sentada');
      expect(vistos.any((v) => v.modo == 'caixa' && v.q.exclamacao), isTrue);
      expect(c.modo, 'sentada');
      final d = rodar(fazerTruque(nova(), 'caixa'), 1);
      expect(tocarCapivara(d).modo, 'acordando');
    });
    test('OVNI: desce, liga o raio, abduz e ela volta de paraquedas; toques não fazem nada', () {
      final c = fazerTruque(nova(), 'ovni');
      expect(quadroCapivara(c, 0).ovni, isNotNull);
      final vistos = ate(c, (x) => x.modo == 'sentada', 30);
      expect(vistos.any((v) => v.q.raio), isTrue);
      expect(vistos.map((v) => v.y).reduce(min), lessThan(poleiro.y - 40));
      expect(vistos.any((v) => v.modo == 'paraquedas'), isTrue);
      expect((c.modo, c.y), ('sentada', poleiro.y));
      final d = rodar(fazerTruque(nova(), 'ovni'), 2.5);
      final antes = d.modo;
      expect(tocarCapivara(d).modo, antes);
    });
    test('dança: alterna dois passos e solta notas', () {
      final c = fazerTruque(nova(), 'danca');
      expect(
        {
          for (final t in [0, 0.2, 0.4, 0.6]) quadroCapivara(c, t.toDouble()).sprite,
        },
        {'danca1', 'danca2'},
      );
      expect(quadroCapivara(c, 0).notas, isTrue);
      ate(c, (x) => x.modo == 'sentada');
      expect(c.modo, 'sentada');
    });
    test('bocejo: abre a boca e volta a sentar', () {
      final c = rodar(fazerTruque(nova(), 'bocejo'), 0.5);
      expect(quadroCapivara(c, 0).sprite, 'bocejo');
      ate(c, (x) => x.modo == 'sentada');
      expect(c.modo, 'sentada');
    });
    test('mortal: dá uma volta inteira no ar e cai de pé', () {
      final c = fazerTruque(nova(), 'mortal');
      final vistos = ate(c, (x) => x.modo == 'sentada');
      final giros = vistos.where((v) => v.modo == 'mortal').map((v) => v.q.inclinacao.abs());
      expect(giros.reduce(max), greaterThan(pi * 1.8));
      expect(vistos.map((v) => v.y).reduce(min), lessThan(poleiro.y - 30));
      expect((c.modo, c.y), ('sentada', poleiro.y));
    });
    test('um toque faz uma graça sorteada e depois ela volta a sentar', () {
      final gracas = <String>{};
      for (final r in [0, 0.4, 0.8, 0.99]) {
        final c = tocarCapivara(nova(), () => r.toDouble());
        gracas.add(c.modo);
        ate(c, (x) => x.modo == 'sentada');
        expect((c.modo, c.y), ('sentada', poleiro.y));
      }
      expect(gracas.length, greaterThan(1));
      expect({'feliz', 'mortal', 'danca'}.containsAll(gracas), isTrue);
    });
  });

  group('raiva', () {
    test('muitos toques seguidos deixam brava, vermelha e com a veia saltando', () {
      final c = nova();
      for (var i = 0; i < 12; i++) {
        tocarCapivara(c, () => 0);
        passoCapivara(c, 0.1, nunca);
      }
      final q = quadroCapivara(c, 0);
      expect((c.modo, q.sprite, q.vermelha, q.veia), ('brava', 'brava', true, true));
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
      expect(rodar(c, 10).modo, 'sentada');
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
