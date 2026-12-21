// Fases do cartão Agora, escala da linha do tempo e textos de contagem da aba Horários.
import { describe, expect, test } from 'vitest';
import { semanaDeAulas } from '../src/lib/dominio/academico.js';
import {
  colunasDasAulas,
  contagemTexto,
  duracaoFalada,
  duracaoTexto,
  escalaDoDia,
  estadoDaAula,
  faseDoDia,
  proximaDepoisDoDia,
  rotuloContagem,
} from '../src/lib/dominio/horarioHoje.js';

const H = (h, m = 0) => h * 60 + m;
const aula = (disciplina, diaSemana, inicioMin, fimMin) => ({ disciplina, diaSemana, inicioMin, fimMin });

// Segunda, 14/12/2026 (dia comum de aula: antes do recesso de 23/12).
const SEG = (h, m = 0) => new Date(2026, 11, 14, h, m);
const AULAS = [
  aula('Processo Civil IV', 1, H(19), H(20, 40)),
  aula('Trabalho II', 1, H(20, 50), H(22, 30)),
  aula('Empresarial II', 2, H(19), H(20, 40)),
];
const fase = (aulas, agora) => faseDoDia(semanaDeAulas(aulas, agora), agora);

describe('faseDoDia', () => {
  test('antes: a primeira aula ainda vai começar', () => {
    const f = fase(AULAS, SEG(17, 30));
    expect(f).toMatchObject({ tipo: 'antes', falta: 90 });
    expect(f.aula.disciplina).toBe('Processo Civil IV');
  });

  test('poucos: com 15 min ou menos (o limite é inclusivo)', () => {
    expect(fase(AULAS, SEG(18, 44)).tipo).toBe('antes');
    expect(fase(AULAS, SEG(18, 45))).toMatchObject({ tipo: 'poucos', falta: 15 });
    expect(fase(AULAS, SEG(18, 59))).toMatchObject({ tipo: 'poucos', falta: 1 });
  });

  test('andamento: progresso e quanto falta', () => {
    const f = fase(AULAS, SEG(19, 50));
    expect(f).toMatchObject({ tipo: 'andamento', resta: 50 });
    expect(f.progresso).toBeCloseTo(0.5);
    expect(fase(AULAS, SEG(19)).progresso).toBe(0); // no minuto em que começa
  });

  test('intervalo: já houve aula hoje e há outra depois', () => {
    const f = fase(AULAS, SEG(20, 44));
    expect(f).toMatchObject({ tipo: 'intervalo', falta: 6 });
    expect(f.aula.disciplina).toBe('Trabalho II');
    expect(f.anterior.disciplina).toBe('Processo Civil IV');
  });

  test('aula que termina no minuto em que a outra começa: vale a nova, em andamento', () => {
    const coladas = [aula('A', 1, H(19), H(20)), aula('B', 1, H(20), H(21))];
    const f = fase(coladas, SEG(20));
    expect(f.tipo).toBe('andamento');
    expect(f.aula.disciplina).toBe('B');
    expect(f.resta).toBe(60);
  });

  test('fim: aulas de hoje acabaram, com a próxima aula dos dias seguintes', () => {
    const f = fase(AULAS, SEG(22, 30));
    expect(f.tipo).toBe('fim');
    expect(f.proxima.aula.disciplina).toBe('Empresarial II');
    expect(f.proxima.indice).toBe(1);
  });

  test('livre: hoje sem aula na grade', () => {
    const qua = new Date(2026, 11, 16, 10);
    const f = fase(AULAS, qua);
    expect(f.tipo).toBe('livre');
    // Quarta → a próxima é segunda que vem (21/12), dentro dos 7 dias.
    expect(f.proxima.aula.disciplina).toBe('Processo Civil IV');
    expect(f.proxima.data.getDate()).toBe(21);
  });

  test('fim com uma aula por semana: acha a do mesmo dia da semana seguinte (8º dia)', () => {
    const terca = [aula('Só às terças', 2, H(19), H(20, 40))];
    const ter21h = new Date(2026, 2, 3, 21);
    const quinze = [...semanaDeAulas(terca, ter21h), ...semanaDeAulas(terca, new Date(2026, 2, 10, 21))];
    const f = faseDoDia(quinze, ter21h);
    expect(f.tipo).toBe('fim');
    expect(f.proxima).toMatchObject({ indice: 7 });
    expect(f.proxima.data.getDate()).toBe(10);
    // Só com os 7 dias da semana (sem o 8º), não há como achar: null.
    expect(faseDoDia(semanaDeAulas(terca, ter21h), ter21h).proxima).toBeNull();
  });

  test('vão longo (manhã e noite) não é "intervalo": volta a ser antes', () => {
    const dia = [aula('Manhã', 1, H(7, 30), H(9, 10)), aula('Noite', 1, H(19), H(20, 40))];
    expect(fase(dia, SEG(12))).toMatchObject({ tipo: 'antes', falta: 420 });
    expect(fase(dia, SEG(18, 50)).tipo).toBe('poucos');
    expect(fase(dia, SEG(12)).anterior.disciplina).toBe('Manhã');
  });

  test('livre sem nenhuma aula nos próximos dias', () => {
    expect(fase([], SEG(10))).toEqual({ tipo: 'livre', proxima: null });
  });

  test('feriado: com o nome e se tiraria aula', () => {
    // 02/11/2026: Finados, segunda.
    const f = fase(AULAS, new Date(2026, 10, 2, 19, 30));
    expect(f).toMatchObject({ tipo: 'feriado', nome: 'Finados', teriaAula: true });
    expect(f.proxima.aula.disciplina).toBe('Empresarial II');
  });

  test('recesso: o motivo do calendário acadêmico', () => {
    // 29/12/2026, terça: Recesso acadêmico (23/12 a 02/01).
    const f = fase(AULAS, new Date(2026, 11, 29, 19, 30));
    expect(f).toMatchObject({ tipo: 'recesso', nome: 'Recesso acadêmico', teriaAula: true });
  });

  test('um dia com uma aula só', () => {
    const uma = [aula('Única', 1, H(8), H(9, 40))];
    expect(fase(uma, SEG(7)).tipo).toBe('antes');
    expect(fase(uma, SEG(9)).tipo).toBe('andamento');
    expect(fase(uma, SEG(9, 40)).tipo).toBe('fim');
  });

  test('aulas fora de ordem e sobrepostas: vale a que termina primeiro', () => {
    const baguncadas = [aula('Longa', 1, H(19), H(22)), aula('Curta', 1, H(19, 30), H(20, 30)), aula('Cedo', 1, H(14), H(15))];
    expect(fase(baguncadas, SEG(13)).aula.disciplina).toBe('Cedo');
    expect(fase(baguncadas, SEG(19, 45)).aula.disciplina).toBe('Curta');
    expect(fase(baguncadas, SEG(20, 45)).aula.disciplina).toBe('Longa');
    expect(fase(baguncadas, SEG(16)).tipo).toBe('antes'); // vão de 4 h: não é intervalo
    const curtas = [aula('Depois', 1, H(16), H(17)), aula('Antes', 1, H(14), H(15, 30))];
    expect(fase(curtas, SEG(15, 40)).tipo).toBe('intervalo');
  });
});

describe('proximaDepoisDoDia e estadoDaAula', () => {
  test('pula dias sem aula', () => {
    const semana = semanaDeAulas(AULAS, SEG(10));
    expect(proximaDepoisDoDia(semana, 1)).toBeNull(); // de terça até domingo não há mais nada
    // Com 14 dias, a busca vai até 7 dias depois do dia escolhido, e não além.
    const quatorze = [...semana, ...semanaDeAulas(AULAS, new Date(2026, 11, 21, 10))];
    expect(proximaDepoisDoDia(quatorze, 1).data.getDate()).toBe(21);
    expect(proximaDepoisDoDia(semana, 0).aula.disciplina).toBe('Empresarial II');
  });

  test('passada, agora e futura', () => {
    const a = AULAS[0];
    expect(estadoDaAula(a, H(18))).toBe('futura');
    expect(estadoDaAula(a, H(19))).toBe('agora');
    expect(estadoDaAula(a, H(20, 40))).toBe('passada');
  });
});

describe('textos de contagem', () => {
  test('odômetro e duração', () => {
    expect(rotuloContagem(42)).toEqual([{ numero: '42', unidade: 'min' }]);
    expect(rotuloContagem(60)).toEqual([{ numero: '1', unidade: 'h' }]);
    expect(rotuloContagem(63)).toEqual([{ numero: '1', unidade: 'h' }, { numero: '03', unidade: 'min' }]);
    // A unidade fica separada: "1h03" pareceria 1:03 do relógio.
    expect(contagemTexto(42)).toBe('42 min');
    expect(contagemTexto(63)).toBe('1 h 03 min');
    expect(contagemTexto(750)).toBe('12 h 30 min');
    expect(contagemTexto(120)).toBe('2 h');
    expect(duracaoTexto(10)).toBe('10 min');
    expect(duracaoTexto(100)).toBe('1h40');
    expect(duracaoTexto(120)).toBe('2h');
    expect(duracaoTexto(560)).toBe('9h20');
  });

  test('falado para o leitor de tela', () => {
    expect(duracaoFalada(1)).toBe('1 minuto');
    expect(duracaoFalada(42)).toBe('42 minutos');
    expect(duracaoFalada(60)).toBe('1 hora');
    expect(duracaoFalada(65)).toBe('1 hora e 5 minutos');
    expect(duracaoFalada(120)).toBe('2 horas');
  });
});

describe('escalaDoDia', () => {
  test('aulas e intervalo curto proporcionais', () => {
    const e = escalaDoDia(AULAS.slice(0, 2), { pxMin: 2 });
    expect(e.inicio).toBe(H(18));
    expect(e.fim).toBe(H(23));
    expect(e.y(H(19))).toBe(120); // 60 min antes × 2 px
    expect(e.y(H(20, 40))).toBe(320);
    expect(e.vaos).toEqual([{ de: H(20, 40), ate: H(20, 50), y0: 320, y1: 350, longo: false }]); // 10 min = 20 px → mínimo 30
    expect(e.y(H(20, 50))).toBe(350);
    expect(e.y(H(19, 50))).toBe(220); // meio da aula
    expect(e.horas.map((h) => h.min)).toEqual([H(18), H(19), H(20), H(21), H(22), H(23)]);
  });

  test('vão longo comprimido, sem horas cheias dentro dele', () => {
    const dia = [aula('Manhã', 3, H(8), H(9, 40)), aula('Noite', 3, H(19), H(20, 40))];
    const e = escalaDoDia(dia, { pxMin: 2, vaoLongoPx: 64 });
    const [vao] = e.vaos;
    expect(vao).toMatchObject({ de: H(9, 40), ate: H(19), longo: true });
    expect(vao.y1 - vao.y0).toBe(64);
    expect(e.y(H(19)) - e.y(H(9, 40))).toBe(64);
    expect(e.horas.map((h) => h.min)).not.toContain(H(12));
    expect(e.horas.map((h) => h.min)).toContain(H(8));
    expect(e.horas.map((h) => h.min)).toContain(H(21));
  });

  test('uma aula só e aula curta com altura mínima', () => {
    const e = escalaDoDia([aula('Curta', 1, H(10), H(10, 20))], { pxMin: 1, aulaMinPx: 60 });
    expect(e.vaos).toEqual([]);
    expect(e.y(H(10, 20)) - e.y(H(10))).toBe(60);
    expect(e.y(H(10, 10)) - e.y(H(10))).toBe(30);
  });

  test('aulas sobrepostas e fora de ordem viram um bloco contínuo, com colunas', () => {
    const dia = [aula('B', 1, H(19, 30), H(21)), aula('A', 1, H(19), H(20)), aula('C', 1, H(21), H(22))];
    const e = escalaDoDia(dia, { pxMin: 1 });
    expect(e.vaos).toEqual([]); // 19h às 22h sem buraco
    expect(e.y(H(22)) - e.y(H(19))).toBe(180);
    const cols = colunasDasAulas(dia).map((c) => [c.aula.disciplina, c.coluna, c.colunas]);
    expect(cols).toEqual([['A', 0, 2], ['B', 1, 2], ['C', 0, 1]]);
  });

  test('aula curta colada na seguinte: cada uma tem a altura mínima, sem invadir a outra', () => {
    const dia = [aula('Curta', 1, H(19), H(19, 20)), aula('Longa', 1, H(19, 20), H(20, 40))];
    const e = escalaDoDia(dia, { pxMin: 1.7, aulaMinPx: 60 });
    expect(e.y(H(19, 20)) - e.y(H(19))).toBe(60);
    expect(e.y(H(20, 40)) - e.y(H(19, 20))).toBeCloseTo(80 * 1.7);
    const minuto = escalaDoDia([aula('1 min', 1, H(19), H(19, 1)), aula('B', 1, H(19, 1), H(20, 40))], { aulaMinPx: 60 });
    expect(minuto.y(H(19, 1)) - minuto.y(H(19))).toBe(60);
  });

  test('passadoAte: o que já acabou fica só com a altura mínima', () => {
    const dia = [aula('Manhã', 1, H(7, 30), H(9, 10)), aula('Noite', 1, H(19), H(20, 40))];
    const e = escalaDoDia(dia, { pxMin: 2, aulaMinPx: 60, passadoAte: H(19, 30) });
    expect(e.y(H(9, 10)) - e.y(H(7, 30))).toBe(60);
    expect(e.y(H(20, 40)) - e.y(H(19))).toBe(200); // a de agora continua proporcional
    expect(e.horas.map((h) => h.min)).not.toContain(H(8));
    expect(e.horas.map((h) => h.min)).not.toContain(H(9));
  });

  test('sem aulas: null', () => {
    expect(escalaDoDia([])).toBeNull();
  });

  test('y cresce sempre (monotônica)', () => {
    const dia = [aula('A', 1, H(7), H(7, 50)), aula('B', 1, H(8), H(9)), aula('C', 1, H(13), H(14)), aula('D', 1, H(13, 30), H(15))];
    const e = escalaDoDia(dia);
    let antes = -1;
    for (let t = e.inicio; t <= e.fim; t += 5) {
      expect(e.y(t)).toBeGreaterThanOrEqual(antes);
      antes = e.y(t);
    }
  });
});
