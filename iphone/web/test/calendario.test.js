// Issue #16: calendário acadêmico local, conferido no PDF da Resolução Consu nº 296/2026. Mesmos casos do Android.
import { describe, expect, test } from 'vitest';
import { avisoCalendario, SEMESTRES, semestreAtual } from '../src/lib/dominio/calendario.js';
import calendario from '../src/telas/calendario.js';

const ts = (d) => d.getTime();
const etapa = (semestre, nome) => SEMESTRES.find((s) => s.nome === semestre).etapas.find((e) => e.nome === nome);

test('datas principais batem com o PDF', () => {
  expect(ts(etapa('2026-2', 'Início das aulas').inicio)).toBe(ts(new Date(2026, 9, 26)));
  expect(ts(etapa('2026-2', 'Trancamento de matrícula').fim)).toBe(ts(new Date(2026, 11, 23)));
  expect(ts(etapa('2026-2', 'Fim das aulas').inicio)).toBe(ts(new Date(2027, 3, 30)));
  expect(ts(etapa('2026-2', 'Exames finais').fim)).toBe(ts(new Date(2027, 4, 5)));
  expect(ts(etapa('2027-1', 'Início das aulas').inicio)).toBe(ts(new Date(2027, 4, 13)));
  expect(ts(etapa('2027-1', 'Exames finais').inicio)).toBe(ts(new Date(2027, 8, 18)));
  expect(ts(etapa('2027-2', 'Fim das aulas').inicio)).toBe(ts(new Date(2028, 1, 19)));
});

test('semestre atual vai até o fim dos exames', () => {
  expect(semestreAtual(new Date(2026, 10, 28)).nome).toBe('2026-2');
  expect(semestreAtual(new Date(2027, 4, 5, 23, 59)).nome).toBe('2026-2');
  expect(semestreAtual(new Date(2027, 4, 6)).nome).toBe('2027-1');
  expect(semestreAtual(new Date(2028, 2, 1))).toBeNull();
});

describe('aviso na véspera', () => {
  test('começo de uma etapa', () => expect(avisoCalendario(new Date(2027, 4, 12, 20)).titulo).toBe('Amanhã: Início das aulas'));
  test('véspera do recesso: vale o recesso, com a volta às aulas, e o prazo que acaba junto fica no texto', () => {
    const a = avisoCalendario(new Date(2026, 11, 22, 18));
    expect(a.titulo).toBe('Amanhã começa o recesso acadêmico');
    expect(a.texto).toBe('Hoje é o último dia antes do recesso. As aulas voltam em 16/02. Amanhã também é o último dia: Trancamento de matrícula.');
  });
  test('véspera das férias', () => {
    const a = avisoCalendario(new Date(2027, 4, 5));
    expect(a.titulo).toBe('Amanhã começam as férias');
    expect(a.texto).toBe('Hoje é o último dia antes das férias. As aulas voltam em 13/05.');
  });
  test('férias coladas no recesso não avisam de novo', () => expect(avisoCalendario(new Date(2027, 0, 2))).toBeNull());
  test('último dia de um prazo, fora do recesso', () =>
    expect(avisoCalendario(new Date(2027, 6, 14)).titulo).toBe('Amanhã é o último dia: Trancamento de matrícula'));
  test('período avisa até quando vai', () => {
    const a = avisoCalendario(new Date(2027, 4, 2));
    expect(a.titulo).toBe('Amanhã começa: Exames finais');
    expect(a.texto).toContain('até 05/05');
  });
  test('dia sem aula fica com o aviso de feriado', () => expect(avisoCalendario(new Date(2027, 2, 7))).toBeNull());
  test('dia comum', () => expect(avisoCalendario(new Date(2026, 10, 28))).toBeNull());
});

test('a tela mostra a fonte e esconde semestres que já acabaram', async () => {
  const tela = document.createElement('main');
  await calendario(tela, { voltar: () => {}, acoes: {} }, new Date(2027, 5, 1));
  const texto = tela.textContent;
  expect(texto).not.toContain('Semestre 2026-2');
  expect(texto).toContain('Semestre 2027-1');
  expect(tela.querySelectorAll('.selo.verde')).toHaveLength(1);
  expect(texto).toContain('Resolução Consu nº 296/2026');
  expect(tela.querySelector('a[href$="cursos-de-graduacao.pdf"]')).not.toBeNull();
  // Etapas antes de hoje ficam apagadas; as futuras, não.
  expect(tela.querySelector('.etapa-calendario.passou')?.textContent).toContain('Pedido de matrícula');
});

// Recesso e férias do calendário (Android v0.1.20): mesmas datas e casos de android/test/calendario_academico_test.dart.
describe('recesso, férias e dias sem aula', async () => {
  const { semAula, semAulaNoCalendario, motivoSemAula } = await import('../src/lib/dominio/calendario.js');
  const { proximaAula, semanaDeAulas } = await import('../src/lib/dominio/academico.js');
  const { gerarIcs } = await import('../src/lib/dominio/agenda.js');
  const { montarPausas, montarAgenda, MAX_PAUSAS, PAUSA_MAX_DIAS } = await import('../src/lib/push.js');

  test('férias entre as datas do PDF', () => {
    expect(semAulaNoCalendario(new Date(2026, 11, 23))).toBe('Recesso acadêmico');
    expect(semAulaNoCalendario(new Date(2027, 0, 20))).toBe('Férias');
    expect(semAulaNoCalendario(new Date(2027, 1, 15))).toBe('Férias');
    expect(semAulaNoCalendario(new Date(2027, 1, 9))).toBe('Carnaval'); // dentro das férias, vale o próprio nome
    expect(semAulaNoCalendario(new Date(2027, 1, 16))).toBeNull(); // retorno às aulas
    expect(semAulaNoCalendario(new Date(2027, 4, 5))).toBeNull(); // último dia de exames
    expect(semAulaNoCalendario(new Date(2027, 4, 6))).toBe('Férias');
    expect(semAulaNoCalendario(new Date(2027, 4, 13))).toBeNull();
    expect(semAulaNoCalendario(new Date(2027, 8, 24))).toBe('Férias');
    expect(semAulaNoCalendario(new Date(2027, 8, 27))).toBeNull();
    expect(semAulaNoCalendario(new Date(2028, 0, 3))).toBeNull();
    expect(semAulaNoCalendario(new Date(2026, 11, 22, 23, 59))).toBeNull();
  });

  test('semAula junta feriado e calendário; o feriado tem prioridade no motivo', () => {
    expect(motivoSemAula(new Date(2026, 11, 25))).toBe('Natal'); // dentro do recesso
    expect(motivoSemAula(new Date(2026, 11, 24))).toBe('Recesso acadêmico');
    expect(semAula(new Date(2026, 10, 2))).toBe(true); // Finados
    expect(semAula(new Date(2026, 11, 15))).toBe(false);
  });

  const aulas = [{ disciplina: 'Disciplina Terça', diaSemana: 2, inicioMin: 19 * 60, fimMin: 22 * 60, valeDe: '2026-10-26', valeAte: '2027-04-30' }];

  test('Próxima aula pula o recesso e as férias', () => {
    expect(proximaAula(aulas, new Date(2026, 11, 22, 18))?.rotulo).toBe('hoje às 19h');
    expect(proximaAula(aulas, new Date(2026, 11, 23, 10))).toBeNull(); // terça 29/12 está no recesso
    expect(proximaAula(aulas, new Date(2027, 0, 26, 10))).toBeNull(); // férias
    const volta = proximaAula(aulas, new Date(2027, 1, 12, 10)); // sexta antes da volta (16/02, terça)
    expect(volta?.rotulo).toBe('terça às 19h');
  });

  test('Horários mostra o motivo no lugar das aulas', () => {
    const semana = semanaDeAulas(aulas, new Date(2026, 11, 28, 10)); // segunda, recesso
    const terca = semana[1];
    expect(terca.lista).toEqual([]);
    expect(terca.semAula).toBe('Recesso acadêmico');
    expect(terca.feriado).toBeNull();
    expect(terca.teriaAula).toBe(true);
  });

  test('.ics tira da repetição as terças do recesso e das férias', () => {
    const { texto } = gerarIcs(aulas, new Date(2026, 11, 1));
    const exdates = [...texto.matchAll(/EXDATE;TZID=America\/Rio_Branco:(\d{8})/g)].map((m) => m[1]);
    for (const d of ['20261229', '20270105', '20270119', '20270209']) expect(exdates).toContain(d);
    expect(exdates).not.toContain('20270216');
    expect(exdates).not.toContain('20261222');
  });

  const ligado = { avisos: { aulas: true, refeicoes: [], classroom: false } };
  const semanaisAula = [{ m: 0, t: 'aula', r: '2-1140' }];

  test('pausas do recesso cabem no Worker em produção: até 2 dias cada, no máximo 40, sem buraco', () => {
    const agora = new Date(2026, 11, 15, 10);
    const pausas = montarPausas({ agora, semanais: semanaisAula });
    expect(pausas.length).toBeLessThanOrEqual(MAX_PAUSAS);
    for (const p of pausas) expect(p.ate - p.de).toBeLessThanOrEqual(PAUSA_MAX_DIAS * 1440);
    // Todo dia de 23/12/2026 a 15/02/2027 está coberto; 22/12 e 16/02 não.
    const coberto = (d) => {
      const min = Math.floor(d.getTime() / 60000) + 19 * 60;
      return pausas.some((p) => min >= p.de && min < p.ate);
    };
    for (let d = new Date(2026, 11, 23); d <= new Date(2027, 1, 15); d.setDate(d.getDate() + 1)) expect(coberto(d), d.toDateString()).toBe(true);
    expect(coberto(new Date(2026, 11, 22))).toBe(false);
    expect(coberto(new Date(2027, 1, 16))).toBe(false);
    // Natal é feriado (sem tipo: cala aula e refeição); o resto do recesso vai como "ferias".
    const natal = pausas.find((p) => p.de === Math.floor(new Date(2026, 11, 25).getTime() / 60000));
    expect(natal).toEqual({ de: natal.de, ate: natal.de + 1440 });
    expect(pausas.find((p) => p.de === Math.floor(new Date(2026, 11, 23).getTime() / 60000))).toMatchObject({ t: 'ferias', ate: Math.floor(new Date(2026, 11, 25).getTime() / 60000) });
  });

  test('só com aviso de refeição, o recesso não vai (o Worker antigo calaria o almoço); o feriado vai', () => {
    const pausas = montarPausas({ agora: new Date(2026, 11, 15), semanais: [{ m: 0, t: 'refeicao', r: 'almoco' }] });
    expect(pausas.some((p) => p.t === 'ferias')).toBe(false);
    expect(pausas.some((p) => p.de === Math.floor(new Date(2026, 11, 25).getTime() / 60000))).toBe(true);
  });

  test('montarAgenda manda as pausas do recesso com o aviso de aula ligado', () => {
    const a = montarAgenda({ prefs: ligado, aulas, agora: new Date(2026, 11, 15, 10) });
    expect(a.pausas.some((p) => p.t === 'ferias')).toBe(true);
  });
});

describe('pausaDeAulas', async () => {
  const { pausaDeAulas } = await import('../src/lib/dominio/calendario.js');
  test('junta recesso e férias e diz quando as aulas voltam', () => {
    for (const [hoje, nome] of [[new Date(2026, 11, 22), 'Recesso acadêmico'], [new Date(2026, 11, 28), 'Recesso acadêmico'], [new Date(2027, 0, 20), 'Férias']]) {
      const p = pausaDeAulas(hoje);
      expect(p.nome).toBe(nome); // o do dia, quando já começou
      expect(ts(p.inicio)).toBe(ts(new Date(2026, 11, 23)));
      expect(ts(p.volta)).toBe(ts(new Date(2027, 1, 16)));
    }
  });
  test('só avisa com até 7 dias de antecedência e some na volta', () => {
    expect(pausaDeAulas(new Date(2026, 11, 16))).not.toBeNull();
    expect(pausaDeAulas(new Date(2026, 11, 15))).toBeNull();
    expect(pausaDeAulas(new Date(2027, 1, 16))).toBeNull();
  });
});
