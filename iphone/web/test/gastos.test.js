// Gastos do RU por mês (#18). Mesmos casos do Android (test/gastos_test.dart), contra as mesmas fixtures.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { formatarMesAno, gastosPorMes, lerDataEticket } from '../src/lib/dominio/historico.js';
import { lerHistoricoRecargas, lerHistoricoRefeicoes } from '../src/lib/extratores/eticket.js';

const banco = new Map();
vi.mock('../src/lib/armazenamento.js', () => ({
  ler: async (k) => banco.get(k),
  gravar: async (k, v) => void banco.set(k, v),
  apagar: async (k) => void banco.delete(k),
  apagarTudo: async () => banco.clear(),
}));
vi.mock('../src/lib/dados.js', () => ({ atualizarHistorico: async () => banco.get('historico') }));

const fixture = (nome) => readFileSync(resolve(__dirname, '../../fixtures', nome), 'utf8');
const refeicao = (data, valor) => ({ data, hora: '11:30', refeicao: 'Almoço', prato: '', valor, status: '' });
const recarga = (data, valor) => ({ valor, forma: 'PIX', data, hora: '10:20', situacao: '' });

describe('gastos do RU por mês', () => {
  test('lerDataEticket aceita dd/mm/aaaa e recusa o resto', () => {
    expect(lerDataEticket('01/10/2026')).toEqual(new Date(2026, 9, 1));
    expect(lerDataEticket(' 31/12/2025 ')).toEqual(new Date(2025, 11, 31));
    for (const ruim of ['', null, '2026-10-01', '32/13/2026', '31/02/2026']) expect(lerDataEticket(ruim)).toBeNull();
  });

  test('soma refeições e recargas de cada mês, do mais recente ao mais antigo', () => {
    const meses = gastosPorMes({
      refeicoes: [refeicao('03/11/2026', 1), refeicao('04/11/2026', 1), refeicao('30/10/2026', 1.5), refeicao('sem data', 9)],
      recargas: [recarga('01/11/2026', 10), recarga('02/09/2026', 5), recarga('05/11/2026', null)],
    });
    expect(meses.map((m) => formatarMesAno(m.inicio))).toEqual(['Novembro de 2026', 'Outubro de 2026', 'Setembro de 2026']);
    expect(meses[0]).toMatchObject({ refeicoes: 2, gastoRefeicoes: 2, recargas: 2, recarregado: 10 });
    expect(meses[1]).toMatchObject({ refeicoes: 1, gastoRefeicoes: 1.5, recargas: 0, recarregado: 0 });
    expect(meses[2]).toMatchObject({ refeicoes: 0, recarregado: 5 });
  });

  test('soma em centavos, sem erro de vírgula flutuante', () => {
    const [m] = gastosPorMes({ refeicoes: [refeicao('01/10/2026', 0.1), refeicao('02/10/2026', 0.2)], recargas: [] });
    expect(m.gastoRefeicoes).toBe(0.3);
  });

  test('quem nunca usou o RU fica sem meses', () => {
    expect(gastosPorMes({ refeicoes: [], recargas: [] })).toEqual([]);
    expect(gastosPorMes(null)).toEqual([]);
  });

  test('com as fixtures do eTICKET', () => {
    const meses = gastosPorMes({
      refeicoes: lerHistoricoRefeicoes(fixture('eticket_refeicoes.html')),
      recargas: lerHistoricoRecargas(fixture('eticket_historico.html')),
    });
    expect(meses[0].inicio).toEqual(new Date(2026, 9, 1));
    expect(meses[0].gastoRefeicoes).toBe(2);
    expect(meses[0].recarregado).toBe(5);
    expect(meses.at(-1).inicio).toEqual(new Date(2026, 8, 1));
  });
});

describe('aba Gastos do Histórico', () => {
  beforeEach(() => banco.clear());
  const abrir = async () => {
    const { default: historico } = await import('../src/telas/historico.js');
    const tela = document.createElement('main');
    document.body.append(tela);
    const acoes = {};
    await historico(tela, { voltar: () => {}, ir: () => {}, acoes });
    acoes.aba({ dataset: { valor: 'gastos' }, closest: () => null });
    await new Promise((ok) => setTimeout(ok, 250));
    return tela;
  };

  test('mostra o resumo de cada mês e o rodapé', async () => {
    banco.set('historico', {
      lidoEm: new Date(2026, 10, 23).toISOString(),
      refeicoes: [refeicao('03/11/2026', 1), refeicao('04/11/2026', 1), refeicao('30/10/2026', 1)],
      recargas: [recarga('01/11/2026', 10)],
    });
    const tela = await abrir();
    const texto = tela.textContent.replace(/\s+/g, ' ');
    expect(texto).toContain('Novembro de 2026');
    expect(texto).toContain('2 refeições');
    expect(texto).toContain('em 1 recarga');
    expect(texto).toContain('Outubro de 2026');
    expect(texto).toContain('1 refeição');
    expect(texto).toContain('Nenhuma recarga');
    expect(texto).toContain('Soma o que aparece no histórico do eTICKET');
    expect(tela.querySelectorAll('.gasto-mes')).toHaveLength(2);
    tela.remove();
  });

  test('sem uso do RU, estado vazio', async () => {
    banco.set('historico', { lidoEm: new Date(2026, 10, 23).toISOString(), refeicoes: [], recargas: [] });
    const tela = await abrir();
    expect(tela.textContent).toContain('Nenhum gasto ainda');
    tela.remove();
  });
});
