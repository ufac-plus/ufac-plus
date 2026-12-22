// Grade completa (a semana normal de aulas) e as faltas de cada disciplina em Horários.
import { describe, expect, test } from 'vitest';
import { faltasDaDisciplina, gradeDaSemana, textoDasFaltas } from '../src/lib/dominio/gradeCompleta.js';

const H = (h, m = 0) => h * 60 + m;
const aula = (disciplina, diaSemana, inicioMin, fimMin, extra = {}) => ({ disciplina, diaSemana, inicioMin, fimMin, ...extra });
const TER = new Date(2026, 11, 22, 18); // terça, véspera do recesso
const AULAS = [
  aula('Trabalho II', 4, H(20, 50), H(22, 30)),
  aula('Ambiental', 4, H(19), H(20, 40)),
  aula('Civil VI', 2, H(19), H(20, 40)),
  aula('Civil VI', 2, H(20, 50), H(22, 30)),
];

describe('gradeDaSemana', () => {
  test('segunda a sexta, com hoje marcado e a posição de cada dia nas pílulas', () => {
    const g = gradeDaSemana(AULAS, TER);
    expect(g.map((d) => d.nome)).toEqual(['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta']);
    expect(g.filter((d) => d.hoje).map((d) => d.nome)).toEqual(['Terça']);
    expect(g.map((d) => d.indice)).toEqual([6, 0, 1, 2, 3]);
  });

  test('é a semana normal: a quinta tem aula mesmo caindo no recesso, em ordem de horário', () => {
    expect(gradeDaSemana(AULAS, TER)[3].disciplinas.map((d) => d.disciplina)).toEqual(['Ambiental', 'Trabalho II']);
  });

  test('dois blocos da mesma disciplina viram uma linha', () => {
    const [civil, ...resto] = gradeDaSemana(AULAS, TER)[1].disciplinas;
    expect(resto).toEqual([]);
    expect(civil.horarios).toEqual([{ inicioMin: H(19), fimMin: H(20, 40) }, { inicioMin: H(20, 50), fimMin: H(22, 30) }]);
  });

  test('sábado e domingo só entram com aula', () => {
    expect(gradeDaSemana([...AULAS, aula('Extensão', 6, H(8), H(12))], TER).map((d) => d.nome)).toEqual(['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']);
  });

  test('turma que acabou sai; a que ainda vai começar diz quando', () => {
    const g = gradeDaSemana([aula('Velha', 1, H(19), H(20), { valeAte: '2026-12-21' }), aula('Nova', 1, H(19), H(20), { valeDe: '2027-02-16' }), aula('Atual', 1, H(20), H(21), { valeDe: '2026-10-26', valeAte: '2026-12-22' })], TER);
    expect(g[0].disciplinas.map((d) => [d.disciplina, d.comecaEm])).toEqual([['Nova', '2027-02-16'], ['Atual', null]]);
  });
});

describe('faltas da disciplina', () => {
  const nota = (extra) => ({ disciplina: 'Civil VI', situacao: 'Matrícula', faltas: '4', cargaHoraria: 72, ...extra });
  const notas = (extra) => ({ semestre: '2º Semestre / 2026', disciplinas: [nota(extra)] });
  const ver = (n, anotacoes = {}) => faltasDaDisciplina(n, anotacoes, 'CIVIL VI (Turma A)');

  test('vem das Notas, mesmo com o nome escrito de outro jeito', () => {
    expect(ver(notas())).toMatchObject({ faltas: 4, permitidas: 16, nivel: 'tranquilo', restantes: 12 });
  });

  test('vale o maior entre o portal e as anotadas', () => {
    const anotacoes = { '2º Semestre / 2026|civil vi': [{ data: '2026-12-15', quantidade: 6 }] };
    expect(ver(notas(), anotacoes).faltas).toBe(6);
  });

  test('sem Notas, sem a disciplina ou sem faltas lançadas: null, nunca zero', () => {
    expect(ver(null)).toBeNull();
    expect(faltasDaDisciplina(notas(), {}, 'Penal')).toBeNull();
    expect(ver(notas({ faltas: '' }))).toBeNull();
  });

  test('disciplina encerrada não promete faltas que cabem', () => {
    expect(ver(notas({ situacao: 'Aprovado' }))).toMatchObject({ faltas: 4, restantes: null });
  });

  test('textos: normal, singular, estimativa, perto e acima do limite', () => {
    expect(textoDasFaltas(ver(notas()))).toEqual({ texto: '4 de 16 faltas', extra: 'cabem mais 12' });
    expect(textoDasFaltas(ver(notas({ faltas: '15' })))).toEqual({ texto: '15 de 16 faltas', extra: 'cabe mais 1' });
    expect(textoDasFaltas(ver(notas({ faltas: '16' })))).toEqual({ texto: '16 de 16 faltas', extra: 'nenhuma sobrando' });
    expect(textoDasFaltas(ver(notas({ faltas: '17' })))).toEqual({ texto: '17 faltas, passou do limite de 16', extra: '' });
    expect(textoDasFaltas(ver(notas({ faltas: '1', cargaHoraria: null })))).toEqual({ texto: '1 de 16 faltas', extra: 'limite estimado' });
    expect(textoDasFaltas(ver(notas({ situacao: 'Aprovado' })))).toEqual({ texto: '4 de 16 faltas', extra: '' });
  });
});
