// Saldo em refeições: o valor sai do histórico do eTICKET já guardado, nunca de uma tabela de preços.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { fraseRefeicoesNoSaldo, refeicoesNoSaldo, valorDaUltimaRefeicao } from '../src/lib/dominio/saldo.js';
import { lerEticketInicio, lerHistoricoRefeicoes } from '../src/lib/extratores/eticket.js';

const fixture = (nome) => readFileSync(resolve(__dirname, '../../fixtures', nome), 'utf8');
const refeicao = (data, hora, valor) => ({ data, hora, refeicao: 'Almoço', prato: '', valor, status: '' });

describe('valor da última refeição', () => {
  test('a mais recente pela data e pela hora, pulando as sem valor', () => {
    const h = { refeicoes: [refeicao('03/11/2026', '11:30', 1), refeicao('04/11/2026', '18:10', 2.5), refeicao('04/11/2026', '11:40', 1.5), refeicao('05/11/2026', '11:30', null)] };
    expect(valorDaUltimaRefeicao(h)).toBe(2.5);
  });
  test('sem histórico, lista vazia, só zeros ou datas ilegíveis: null', () => {
    expect(valorDaUltimaRefeicao(null)).toBeNull();
    expect(valorDaUltimaRefeicao({ refeicoes: [] })).toBeNull();
    expect(valorDaUltimaRefeicao({ refeicoes: [refeicao('01/10/2026', '11:30', 0), refeicao('sem data', '11:30', 1)] })).toBeNull();
  });
  test('com as fixtures do eTICKET', () => {
    const historico = { refeicoes: lerHistoricoRefeicoes(fixture('eticket_refeicoes.html')) };
    expect(valorDaUltimaRefeicao(historico)).toBe(1);
    const ru = lerEticketInicio(fixture('eticket_home.html'));
    const e = refeicoesNoSaldo(ru, historico);
    expect(e).toEqual({ quantidade: Math.floor(ru.saldo), valor: 1 });
  });
});

describe('quantas refeições o saldo paga', () => {
  const h = (valor) => ({ refeicoes: [refeicao('01/10/2026', '11:30', valor)] });
  test('arredonda para baixo, em centavos', () => {
    expect(refeicoesNoSaldo({ saldo: 7.5 }, h(1))).toEqual({ quantidade: 7, valor: 1 });
    expect(refeicoesNoSaldo({ saldo: 3 }, h(0.1))).toEqual({ quantidade: 30, valor: 0.1 });
    expect(refeicoesNoSaldo({ saldo: 0.5 }, h(1))).toEqual({ quantidade: 0, valor: 1 });
    expect(refeicoesNoSaldo({ saldo: -2 }, h(1))).toEqual({ quantidade: 0, valor: 1 });
  });
  test('sem saldo lido ou sem valor no histórico, não diz nada', () => {
    expect(refeicoesNoSaldo(null, h(1))).toBeNull();
    expect(refeicoesNoSaldo({ saldo: null }, h(1))).toBeNull();
    expect(refeicoesNoSaldo({ saldo: 10 }, null)).toBeNull();
    expect(fraseRefeicoesNoSaldo(null)).toBeNull();
  });
  test('frase diz de onde veio o valor', () => {
    expect(fraseRefeicoesNoSaldo({ quantidade: 7, valor: 1 })).toBe('Dá para cerca de 7 refeições, pelo valor da sua última (R$ 1,00)');
    expect(fraseRefeicoesNoSaldo({ quantidade: 1, valor: 2.5 })).toBe('Dá para cerca de 1 refeição, pelo valor da sua última (R$ 2,50)');
    expect(fraseRefeicoesNoSaldo({ quantidade: 0, valor: 1 })).toBe('Não dá para uma refeição pelo valor da sua última (R$ 1,00)');
  });
});
