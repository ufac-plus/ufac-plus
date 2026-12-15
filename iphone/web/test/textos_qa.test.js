// Textos apontados no QA de 15/12/2026: formatos brasileiros e frases que não dizem algo falso.
import { describe, expect, test, vi } from 'vitest';

vi.mock('../src/lib/armazenamento.js', () => ({ ler: async () => undefined, gravar: async () => {}, apagar: async () => {}, apagarTudo: async () => {} }));

const { formatarHoraTexto, formatarPercentual } = await import('../src/lib/dominio/formatos.js');
const { fraseSemCardapio } = await import('../src/telas/ru.js');
const { REFEICOES } = await import('../src/lib/dominio/refeicoes.js');

describe('formatos', () => {
  test('hora do eTICKET no padrão do app', () => {
    expect(formatarHoraTexto('11:30')).toBe('11h30');
    expect(formatarHoraTexto('10:00:00')).toBe('10h');
    expect(formatarHoraTexto('07:05')).toBe('7h05');
    expect(formatarHoraTexto('')).toBe('');
    expect(formatarHoraTexto('sem hora')).toBe('sem hora');
  });
  test('peso do portal no padrão brasileiro', () => {
    expect(formatarPercentual('50.00%')).toBe('50%');
    expect(formatarPercentual('100.00%')).toBe('100%');
    expect(formatarPercentual('12,50%')).toBe('12,5%');
    expect(formatarPercentual('60%')).toBe('60%');
    expect(formatarPercentual('')).toBe('');
  });
});

describe('cardápio que não saiu', () => {
  const jantar = REFEICOES.find((r) => r.id === 'jantar');
  const lido = { lidoEm: new Date(2026, 10, 2, 18, 30).toISOString() };
  test('antes da refeição: ainda vai sair', () => {
    expect(fraseSemCardapio(jantar, lido, true, new Date(2026, 10, 2, 17, 0))).toMatch(/^O cardápio do jantar ainda não saiu\. Costuma aparecer perto do horário\./);
  });
  test('durante a refeição: não diz que vai aparecer perto do horário', () => {
    const frase = fraseSemCardapio(jantar, lido, true, new Date(2026, 10, 2, 18, 40));
    expect(frase).toBe('O jantar já começou e o eTICKET não publicou o cardápio. Conferido no eTICKET às 18h30.');
  });
  test('depois da refeição: como antes', () => {
    expect(fraseSemCardapio(jantar, lido, true, new Date(2026, 10, 2, 20, 0))).toMatch(/^O eTICKET não publicou o cardápio do jantar de hoje\./);
  });
});
