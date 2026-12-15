// Novidades nas Notas desde a última leitura: compara com o cache, sem nenhum pedido a mais à Ufac.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { disciplinasComNovidade, juntarNovidades, temNovidade, textoNovidades } from '../src/lib/dominio/novidadesNotas.js';

const banco = new Map();
vi.mock('../src/lib/armazenamento.js', () => ({
  ler: async (k) => banco.get(k),
  gravar: async (k, v) => void banco.set(k, v),
  apagar: async (k) => void banco.delete(k),
  apagarTudo: async () => banco.clear(),
}));

const fixture = (nome) => readFileSync(resolve(__dirname, '../../fixtures', nome), 'utf8');
const { atualizarNotas } = await import('../src/lib/dados.js');

const SEM = '2° Semestre / 2026';
const disc = (disciplina, { n1 = '', media = '', exame = '', faltas = '' } = {}) => ({
  disciplina,
  situacao: 'Matrícula',
  notas: [{ rotulo: 'Nota 1', peso: '(50.00%)', itens: n1 === '' ? [] : [{ rotulo: 'Total', valor: n1 }] }],
  resumo: [{ rotulo: 'Média', valor: media }, { rotulo: 'Exame', valor: exame }],
  media: '',
  faltas,
});
const leitura = (...disciplinas) => ({ semestre: SEM, disciplinas });

describe('o que conta como nota nova', () => {
  test('nota lançada e exame lançado contam; o resto não', () => {
    const antes = leitura(disc('Direito Civil VI'), disc('Direito Penal', { n1: '7,0' }), disc('Processo Civil IV', { n1: '6,0', media: '6,0' }));
    const depois = leitura(disc('Direito Civil VI', { n1: '8,5' }), disc('Direito Penal', { n1: '7,0' }), disc('Processo Civil IV', { n1: '6,0', media: '6,0', exame: '5,0' }));
    expect(disciplinasComNovidade(antes, depois)).toEqual(['Direito Civil VI', 'Processo Civil IV']);
  });
  test('a mesma nota escrita de outro jeito não é novidade', () => {
    expect(disciplinasComNovidade(leitura(disc('A', { n1: '6,50' })), leitura(disc('A', { n1: '6.5' })))).toEqual([]);
    expect(disciplinasComNovidade(leitura(disc('A', { n1: ' 7,0 ' })), leitura(disc('A', { n1: '7' })))).toEqual([]);
  });
  test('nota que some do quadro não é novidade; nota corrigida é', () => {
    expect(disciplinasComNovidade(leitura(disc('A', { n1: '7,0' })), leitura(disc('A')))).toEqual([]);
    expect(disciplinasComNovidade(leitura(disc('A', { n1: '7,0' })), leitura(disc('A', { n1: '7,5' })))).toEqual(['A']);
  });
  test('falta nova não vira "nova nota"', () => {
    expect(disciplinasComNovidade(leitura(disc('A', { faltas: '2' })), leitura(disc('A', { faltas: '4' })))).toEqual([]);
  });
  test('primeira leitura, semestre novo e disciplina que não existia não contam', () => {
    const depois = leitura(disc('A', { n1: '9,0' }));
    expect(disciplinasComNovidade(null, depois)).toEqual([]);
    expect(disciplinasComNovidade({ semestre: '1° Semestre / 2026', disciplinas: [disc('A')] }, depois)).toEqual([]);
    expect(disciplinasComNovidade(leitura(disc('B')), depois)).toEqual([]);
  });
  test('o nome com o código da turma no fim ainda é a mesma disciplina', () => {
    expect(disciplinasComNovidade(leitura(disc('Direito Penal (T01)')), leitura(disc('Direito  Penal', { n1: '5' })))).toEqual(['Direito  Penal']);
  });
});

describe('faixa e destaque', () => {
  test('junta sem repetir e recomeça num semestre novo', () => {
    const a = juntarNovidades(null, SEM, ['A']);
    const b = juntarNovidades(a, SEM, ['A', 'B']);
    expect(b).toEqual({ semestre: SEM, disciplinas: ['A', 'B'] });
    expect(juntarNovidades(b, '1° Semestre / 2027', ['C'])).toEqual({ semestre: '1° Semestre / 2027', disciplinas: ['C'] });
  });
  test('texto da faixa no singular e no plural', () => {
    expect(textoNovidades(null)).toBeNull();
    expect(textoNovidades({ semestre: SEM, disciplinas: [] })).toBeNull();
    expect(textoNovidades({ semestre: SEM, disciplinas: ['Direito Civil VI'] })).toBe('Nova nota em Direito Civil VI');
    expect(textoNovidades({ semestre: SEM, disciplinas: ['A', 'B'] })).toBe('Notas novas em 2 disciplinas');
  });
  test('destaque pelo nome comparável', () => {
    expect(temNovidade({ semestre: SEM, disciplinas: ['Direito Penal (T01)'] }, 'Direito Penal')).toBe(true);
    expect(temNovidade(null, 'Direito Penal')).toBe(false);
  });
});

describe('ao ler as Notas', () => {
  let quadro;
  beforeEach(() => {
    banco.clear();
    banco.set('idInterno', '44444');
    quadro = 'portal_notaturma_exame_ajax.html';
    vi.stubGlobal('fetch', async (url) => {
      const u = new URL(url);
      const caminho = u.pathname.slice('/portal'.length) + u.search;
      const corpo = caminho.includes('nota/nota.action')
        ? fixture('portal_notas.html')
        : caminho.includes('notaturma.action')
          ? fixture(quadro)
          : caminho.includes('turma.action')
            ? fixture('portal_turma.html')
            : '<p></p>';
      return new Response(corpo, { status: 200, headers: { 'X-Url-Final': `https://portal.ufac.br${caminho}` } });
    });
  });

  test('a primeira leitura não avisa; a seguinte, com quadro mudado, avisa e fica guardada', async () => {
    await atualizarNotas();
    expect(banco.get('novidadesNotas')).toBeUndefined();
    await atualizarNotas(); // mesmo quadro: nada
    expect(banco.get('novidadesNotas')).toBeUndefined();
    quadro = 'portal_notaturma_ajax.html';
    await atualizarNotas();
    const n = banco.get('novidadesNotas');
    expect(n.semestre).toBe(SEM);
    expect(n.disciplinas.length).toBeGreaterThan(0);
    expect(textoNovidades(n)).toMatch(/^(Nova nota em |Notas novas em \d disciplinas)/);
    // Lido de novo sem mudança: continua até a pessoa abrir Notas.
    await atualizarNotas();
    expect(banco.get('novidadesNotas')).toEqual(n);
  });
});
