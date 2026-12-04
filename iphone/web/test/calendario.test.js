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
  test('último dia do trancamento', () =>
    expect(avisoCalendario(new Date(2026, 11, 22)).titulo).toBe('Amanhã é o último dia: Trancamento de matrícula'));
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
