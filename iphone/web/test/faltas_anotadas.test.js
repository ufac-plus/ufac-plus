// Faltas anotadas pelo aluno: para professores que fazem a chamada no papel e só lançam no portal no fim.
// Regra: vale o maior entre o portal e as anotações, para nunca contar a mesma falta duas vezes.
import { beforeEach, describe, expect, test, vi } from 'vitest';

const gravados = {};
vi.mock('../src/lib/armazenamento.js', () => ({
  ler: async (k) => gravados[k],
  gravar: async (k, v) => { gravados[k] = v; },
  apagar: async (k) => { delete gravados[k]; },
}));

const { faltasCombinadas, horasAulaDoBloco, sugestaoDeFaltas, totalAnotado } = await import('../src/lib/dominio/faltasAnotadas.js');
const { anotarFalta, lerAnotacoes, removerFalta } = await import('../src/lib/faltasAnotadas.js');

const SEM = '2° Semestre / 2026';

describe('juntar portal e anotações', () => {
  test('sem anotações, vale o portal', () => {
    expect(faltasCombinadas('4', [])).toEqual({ portal: 4, anotadas: 0, consideradas: 4, origem: 'portal' });
  });

  test('portal ainda em 0 e 6 anotadas: valem as 6 anotadas', () => {
    const r = faltasCombinadas('0', [{ data: '2026-11-03', quantidade: 2 }, { data: '2026-11-10', quantidade: 4 }]);
    expect(r).toEqual({ portal: 0, anotadas: 6, consideradas: 6, origem: 'anotadas' });
  });

  test('o professor lançou mais do que o aluno anotou: vale o portal, sem somar', () => {
    const r = faltasCombinadas('8', [{ data: '2026-11-03', quantidade: 6 }]);
    expect(r.consideradas).toBe(8);
    expect(r.origem).toBe('portal');
  });

  test('empate fica com o portal (o número oficial)', () => {
    expect(faltasCombinadas('6', [{ data: '2026-11-03', quantidade: 6 }]).origem).toBe('portal');
  });

  test('portal sem faltas publicadas ("" ou "–"): valem as anotações; sem nada, null', () => {
    expect(faltasCombinadas('', [{ data: '2026-11-03', quantidade: 2 }])).toEqual({ portal: null, anotadas: 2, consideradas: 2, origem: 'anotadas' });
    expect(faltasCombinadas('–', [])).toBeNull();
    expect(faltasCombinadas(undefined, undefined)).toBeNull();
  });

  test('totalAnotado ignora quantidades inválidas', () => {
    expect(totalAnotado([{ quantidade: 2 }, { quantidade: 0 }, { quantidade: -1 }, { quantidade: 'x' }, { quantidade: 3 }])).toBe(5);
  });
});

describe('sugestão de quantas faltas anotar', () => {
  // O portal conta uma falta por hora-aula (P1, P2… da chamada). Bloco de 50 min = 1.
  test('hora-aula de 50 min: 19h às 20h40 são 2; 18h às 21h20 são 4', () => {
    expect(horasAulaDoBloco({ inicioMin: 19 * 60, fimMin: 20 * 60 + 40 })).toBe(2);
    expect(horasAulaDoBloco({ inicioMin: 18 * 60, fimMin: 21 * 60 + 20 })).toBe(4);
    expect(horasAulaDoBloco({ inicioMin: 600, fimMin: 610 })).toBe(1);
  });

  const aulas = [
    { disciplina: 'Direito Civil VI', diaSemana: 2, inicioMin: 19 * 60, fimMin: 20 * 60 + 40 },
    { disciplina: 'Direito Civil VI', diaSemana: 2, inicioMin: 20 * 60 + 50, fimMin: 22 * 60 + 30 },
    { disciplina: 'Direito Penal', diaSemana: 3, inicioMin: 19 * 60, fimMin: 20 * 60 + 40 },
  ];

  test('soma os blocos da disciplina no dia escolhido, com o nome escrito diferente', () => {
    // 01/12/2026 é uma terça.
    expect(sugestaoDeFaltas(aulas, 'DIREITO CIVIL VI (T01)', new Date(2026, 11, 1))).toBe(4);
    expect(sugestaoDeFaltas(aulas, 'Direito Penal', new Date(2026, 11, 2))).toBe(2);
  });

  test('sem aula da disciplina nesse dia ou sem horários: null', () => {
    expect(sugestaoDeFaltas(aulas, 'Direito Penal', new Date(2026, 11, 1))).toBeNull();
    expect(sugestaoDeFaltas(null, 'Direito Penal', new Date(2026, 11, 1))).toBeNull();
  });
});

describe('guardar as anotações no iPhone', () => {
  beforeEach(() => Object.keys(gravados).forEach((k) => delete gravados[k]));

  test('anota, lê em ordem de data e separa por semestre e disciplina', async () => {
    await anotarFalta(SEM, 'Direito Penal', { data: '2026-11-10', quantidade: 2 });
    await anotarFalta(SEM, 'Direito Penal', { data: '2026-11-03', quantidade: 2 });
    await anotarFalta(SEM, 'Direito Civil VI', { data: '2026-11-04', quantidade: 4 });
    expect(await lerAnotacoes(SEM, 'DIREITO PENAL (T01)')).toEqual([
      { data: '2026-11-03', quantidade: 2 },
      { data: '2026-11-10', quantidade: 2 },
    ]);
    expect(await lerAnotacoes('1° Semestre / 2026', 'Direito Penal')).toEqual([]);
  });

  test('anotar de novo no mesmo dia troca a quantidade, sem duplicar', async () => {
    await anotarFalta(SEM, 'Direito Penal', { data: '2026-11-03', quantidade: 2 });
    await anotarFalta(SEM, 'Direito Penal', { data: '2026-11-03', quantidade: 1 });
    expect(await lerAnotacoes(SEM, 'Direito Penal')).toEqual([{ data: '2026-11-03', quantidade: 1 }]);
  });

  test('remover apaga só aquele dia', async () => {
    await anotarFalta(SEM, 'Direito Penal', { data: '2026-11-03', quantidade: 2 });
    await anotarFalta(SEM, 'Direito Penal', { data: '2026-11-10', quantidade: 2 });
    await removerFalta(SEM, 'Direito Penal', '2026-11-03');
    expect(await lerAnotacoes(SEM, 'Direito Penal')).toEqual([{ data: '2026-11-10', quantidade: 2 }]);
  });

  test('quantidade fora de 1 a 8 ou data inválida não é gravada', async () => {
    await expect(anotarFalta(SEM, 'Direito Penal', { data: '2026-11-03', quantidade: 0 })).rejects.toThrow();
    await expect(anotarFalta(SEM, 'Direito Penal', { data: '2026-11-03', quantidade: 9 })).rejects.toThrow();
    await expect(anotarFalta(SEM, 'Direito Penal', { data: '03/11/2026', quantidade: 2 })).rejects.toThrow();
    expect(await lerAnotacoes(SEM, 'Direito Penal')).toEqual([]);
  });
});
