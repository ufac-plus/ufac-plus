// Planejador de faltas: quantas faltas ainda cabem e quantos dias de aula isso dá, pelos Horários. É estimativa.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { situacaoFaltas } from '../src/lib/dominio/academico.js';
import { encontrosDaDisciplina, encontrosQueCabem, faltasCombinadas, faltasQueCabem, frasePlanoDeFaltas } from '../src/lib/dominio/faltasAnotadas.js';
import { lerCargaHoraria, lerHorarios } from '../src/lib/extratores/portal.js';

const fixture = (nome) => readFileSync(resolve(__dirname, '../../fixtures', nome), 'utf8');
const aula = (disciplina, diaSemana, inicio, fim, extra = {}) => ({ disciplina, diaSemana, inicioMin: inicio * 60, fimMin: fim * 60, ...extra });
const HOJE = new Date(2026, 9, 5); // 05/10/2026, dentro do semestre das fixtures

describe('faltas que ainda cabem', () => {
  test('permitidas menos as consideradas', () => {
    expect(faltasQueCabem(situacaoFaltas('6', { cargaHoraria: 72 }))).toBe(10);
    expect(faltasQueCabem(situacaoFaltas('16', { cargaHoraria: 72 }))).toBe(0);
    expect(faltasQueCabem(situacaoFaltas('0', { cargaHoraria: 36 }))).toBe(8);
  });
  test('acima do limite ou sem a carga horária, não diz nada', () => {
    expect(faltasQueCabem(situacaoFaltas('17', { cargaHoraria: 72 }))).toBeNull();
    expect(faltasQueCabem(situacaoFaltas('2'))).toBeNull(); // limite estimado: não planeja em cima de estimativa
    expect(faltasQueCabem(null)).toBeNull();
  });
  test('vale o maior entre o portal e as anotadas', () => {
    const c = faltasCombinadas('2', [{ data: '2026-10-01', quantidade: 4 }, { data: '2026-10-02', quantidade: 2 }]);
    expect(faltasQueCabem(situacaoFaltas(String(c.consideradas), { cargaHoraria: 72 }))).toBe(10);
  });
});

describe('encontros pelos Horários', () => {
  test('soma os blocos de 50 min de cada dia e marca a noite', () => {
    const aulas = [aula('Direito Penal', 2, 19, 20.5), aula('Direito Penal', 2, 20.5, 22), aula('Direito Penal', 4, 8, 9.5), aula('Outra', 2, 19, 22)];
    expect(encontrosDaDisciplina(aulas, 'Direito Penal (T01)', HOJE)).toEqual([
      { diaSemana: 2, faltas: 4, noite: true },
      { diaSemana: 4, faltas: 2, noite: false },
    ]);
  });
  test('turma que já acabou fica de fora', () => {
    const aulas = [aula('A', 3, 19, 22, { valeAte: '2026-09-30' })];
    expect(encontrosDaDisciplina(aulas, 'A', HOJE)).toEqual([]);
    expect(encontrosDaDisciplina(null, 'A', HOJE)).toEqual([]);
  });
  test('com a fixture do quadro de horários', () => {
    const aulas = lerHorarios(fixture('portal_horarios_ajax.html'));
    expect(encontrosDaDisciplina(aulas, 'Disciplina Terca', HOJE)).toEqual([{ diaSemana: 2, faltas: 4, noite: true }]);
    expect(encontrosDaDisciplina(aulas, 'Disciplina Sabado', HOJE)).toEqual([{ diaSemana: 6, faltas: 5, noite: false }]);
  });
});

describe('frase do planejador', () => {
  test('um dia por semana, à noite', () => {
    const plano = encontrosQueCabem(6, [{ diaSemana: 2, faltas: 2, noite: true }]);
    expect(plano).toEqual({ encontros: 3, faltasPorEncontro: 2, diaSemana: 2, noite: true, iguais: true });
    expect(frasePlanoDeFaltas(6, plano)).toBe('Você ainda pode faltar 6 aulas: cerca de 3 noites de terça (2 faltas cada).');
  });
  test('arredonda para baixo: 7 faltas em noites de 2 são 3 noites', () => {
    expect(frasePlanoDeFaltas(7, encontrosQueCabem(7, [{ diaSemana: 2, faltas: 2, noite: true }]))).toBe('Você ainda pode faltar 7 aulas: cerca de 3 noites de terça (2 faltas cada).');
  });
  test('dias de tamanhos diferentes contam pelo mais longo', () => {
    const plano = encontrosQueCabem(10, [{ diaSemana: 2, faltas: 4, noite: true }, { diaSemana: 4, faltas: 2, noite: false }]);
    expect(plano.encontros).toBe(2);
    expect(frasePlanoDeFaltas(10, plano)).toBe('Você ainda pode faltar 10 aulas: cerca de 2 dias de aula (contando 4 faltas por dia, o mais longo).');
  });
  test('dois dias iguais à noite, sem nome de dia', () => {
    const plano = encontrosQueCabem(8, [{ diaSemana: 1, faltas: 2, noite: true }, { diaSemana: 3, faltas: 2, noite: true }]);
    expect(frasePlanoDeFaltas(8, plano)).toBe('Você ainda pode faltar 8 aulas: cerca de 4 noites (2 faltas cada).');
  });
  test('menos que um dia, nenhuma restante, sem horário e sem limite', () => {
    expect(frasePlanoDeFaltas(1, encontrosQueCabem(1, [{ diaSemana: 2, faltas: 4, noite: true }]))).toBe('Você ainda pode faltar 1 aula: menos que um dia inteiro desta disciplina (4 faltas cada).');
    expect(frasePlanoDeFaltas(0, null)).toBe('Pelas contas do app, você já usou todas as faltas permitidas.');
    expect(frasePlanoDeFaltas(5, encontrosQueCabem(5, []))).toBe('Você ainda pode faltar 5 aulas (horas-aula, como o portal conta).');
    expect(frasePlanoDeFaltas(null, null)).toBeNull();
  });
  test('ponta a ponta com as fixtures: carga da turma e quadro de horários', () => {
    const carga = lerCargaHoraria(fixture('portal_turma.html'));
    const s = situacaoFaltas('4', { cargaHoraria: carga });
    const restantes = faltasQueCabem(s);
    expect(restantes).toBe(s.permitidas - 4);
    const plano = encontrosQueCabem(restantes, encontrosDaDisciplina(lerHorarios(fixture('portal_horarios_ajax.html')), 'Disciplina Terca', HOJE));
    expect(frasePlanoDeFaltas(restantes, plano)).toBe(`Você ainda pode faltar ${restantes} aulas: cerca de ${Math.floor(restantes / 4)} noites de terça (4 faltas cada).`);
  });
});
