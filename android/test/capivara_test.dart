// #58: a capivara anda dentro do cartão, dorme, reage ao toque e cai de paraquedas.
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/capivara.dart';
import 'package:ufac_no_bolso/ui/capivara_sprites.dart';

void main() {
  test('todos os desenhos usam cores da paleta', () {
    for (final s in spritesCapivara.values) {
      for (final l in s) {
        for (final ch in l.split('')) {
          expect(ch == '.' || paletaCapivara.containsKey(ch), isTrue, reason: 'cor "$ch"');
        }
      }
    }
  });

  test('sem ninguém mexer, boceja e dorme; toque acorda assustada', () {
    final c = Capivara(min: 40, max: 40, sorte: Random(1));
    for (var i = 0; i < 400; i++) {
      c.passo(0.1);
    }
    expect(c.modo, ModoCapivara.dormindo);
    expect(c.extra, 'z');
    c.tocar();
    expect(c.modo, ModoCapivara.assustada);
  });

  test('anda sem sair do cartão', () {
    final c = Capivara(min: 40, max: 300, sorte: Random(3));
    for (var i = 0; i < 3000; i++) {
      c.passo(0.05);
      if (c.modo == ModoCapivara.dormindo) c.tocar();
      expect(c.x, inInclusiveRange(40, 300));
    }
  });

  test('quatro toques seguidos deixam tonta', () {
    final c = Capivara(min: 40, max: 300);
    for (var i = 0; i < 4; i++) {
      c.tocar();
      c.passo(0.1);
    }
    expect(c.modo, ModoCapivara.tonta);
  });

  test('solta do alto abre o paraquedas e pousa sentada', () {
    final c = Capivara(min: 40, max: 300)
      ..pegar()
      ..arrastar(100, -150);
    expect(c.y, -150);
    c.soltar();
    expect(c.modo, ModoCapivara.paraquedas);
    for (var i = 0; i < 40; i++) {
      c.passo(0.1);
    }
    expect(c.modo, ModoCapivara.sentada);
    expect(c.y, 0);
    c
      ..pegar()
      ..arrastar(500, 50);
    expect(c.x, 300);
    expect(c.y, 0);
  });
}
