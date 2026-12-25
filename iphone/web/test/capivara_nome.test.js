// Nome da capivara (issue #64): até 16 letras, com acento, desenhado em letras de pixel.
import { expect, test } from 'vitest';
import { desenharNome, limparNome, NOME_MAX } from '../src/lib/capivaraNome.js';

test('guarda até 16 letras, com acento, sem espaço sobrando', () => {
  expect(NOME_MAX).toBe(16);
  expect(limparNome('  Dona   Conceição ')).toBe('Dona Conceição');
  expect(limparNome('A'.repeat(30))).toBe('A'.repeat(16));
  expect(limparNome('Joa\u0303o')).toBe('João'); // acento separado, como alguns teclados mandam
});

test('tira o que não dá para desenhar; vazio continua vazio', () => {
  expect(limparNome('Bia🐹<b>')).toBe('Biab');
  for (const v of ['', '   ', null, undefined, 'constructor'.slice(0, 0)]) expect(limparNome(v)).toBe('');
  expect(desenharNome('').pixels).toEqual([]);
});

test('as letras têm 11 linhas e o nome maior é mais largo', () => {
  const { largura, pixels } = desenharNome('Conceição');
  expect(pixels.length).toBeGreaterThan(0);
  for (const [x, y] of pixels) {
    expect(x).toBeLessThan(largura);
    expect(y).toBeLessThan(11);
  }
  expect(desenharNome('Bia Maria').largura).toBeGreaterThan(desenharNome('Bia').largura);
});
