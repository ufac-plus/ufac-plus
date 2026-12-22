// Calendário acadêmico da graduação (issue #16). Porte de android/lib/data/calendario_academico.dart.
// Fonte: Calendário Acadêmico 2026.2 e 2027.1 – Cursos de Graduação, Resolução Consu nº 296, de 29/09/2026.
// Se a Ufac reprogramar, a lista muda numa versão nova do app. Não inventar datas: só o que está no PDF.
import { feriadoSemAula } from './feriados.js';

export const URL_CALENDARIO =
  'https://www.ufac.br/site/academico/calendario-academico/calendarios-academicos-antigos/calendario-academico-2026-2027-cursos-de-graduacao.pdf';
export const FONTE_CALENDARIO = 'Calendário Acadêmico da Graduação, Resolução Consu nº 296/2026';
export const CONFERIDO_CALENDARIO = '28/11/2026';

/**
 * marco: data ou período; prazo: avisa também na véspera do último dia; semAula: dia sem aula; ferias: recesso
 * ou férias, intervalo sem aulas. O PDF não usa a palavra "férias" para alunos: o intervalo sai das datas dele
 * (fim dos exames, recesso, retorno e início do semestre), como no Android.
 */
const etapa = (nome, inicio, fim = inicio, tipo = 'marco') => ({ nome, inicio, fim, tipo });
const prazo = (nome, inicio, fim) => etapa(nome, inicio, fim, 'prazo');
const diaSemAula = (nome, inicio, fim = inicio) => etapa(nome, inicio, fim, 'semAula');
const ferias = (nome, inicio, fim) => etapa(nome, inicio, fim, 'ferias');
const d = (dia, mes, ano) => new Date(ano, mes - 1, dia);

export const SEMESTRES = [
  { nome: '2026-2', etapas: [
    prazo('Pedido de matrícula no Portal do Aluno', d(15, 10, 2026), d(19, 10, 2026)),
    prazo('Trancamento de matrícula', d(21, 10, 2026), d(23, 12, 2026)),
    etapa('Início das aulas', d(26, 10, 2026)),
    prazo('Ajuste de matrícula', d(26, 10, 2026), d(30, 10, 2026)),
    diaSemAula('Dia do Servidor Público', d(28, 10, 2026)),
    ferias('Recesso acadêmico', d(23, 12, 2026), d(2, 1, 2027)),
    // Janeiro tem 0 dia letivo e o "Retorno às aulas" é em 16/02.
    ferias('Férias', d(3, 1, 2027), d(15, 2, 2027)),
    etapa('Início do Período Letivo Especial (PLE 2027)', d(4, 1, 2027)),
    diaSemAula('Carnaval', d(8, 2, 2027), d(10, 2, 2027)),
    etapa('Volta às aulas', d(16, 2, 2027)),
    diaSemAula('Dia Internacional da Mulher', d(8, 3, 2027)),
    diaSemAula('Não letivo (aprovado no Consu)', d(27, 3, 2027)),
    etapa('Fim das aulas', d(30, 4, 2027)),
    etapa('Exames finais', d(3, 5, 2027), d(5, 5, 2027)),
  ] },
  { nome: '2027-1', etapas: [
    prazo('Pedido de matrícula no Portal do Aluno', d(26, 4, 2027), d(30, 4, 2027)),
    // Entre o fim dos exames de 2026-2 (05/05) e o início de 2027-1 (13/05).
    ferias('Férias', d(6, 5, 2027), d(12, 5, 2027)),
    etapa('Início das aulas', d(13, 5, 2027)),
    prazo('Ajuste de matrícula', d(13, 5, 2027), d(19, 5, 2027)),
    prazo('Trancamento de matrícula', d(13, 5, 2027), d(15, 7, 2027)),
    diaSemAula('Corpus Christi', d(27, 5, 2027), d(28, 5, 2027)),
    etapa('Fim das aulas', d(17, 9, 2027)),
    etapa('Exames finais', d(18, 9, 2027), d(21, 9, 2027)),
  ] },
  { nome: '2027-2', etapas: [
    prazo('Pedido de matrícula no Portal do Aluno', d(13, 9, 2027), d(17, 9, 2027)),
    // Entre o fim dos exames de 2027-1 (21/09) e o início de 2027-2 (27/09).
    ferias('Férias', d(22, 9, 2027), d(26, 9, 2027)),
    etapa('Início das aulas', d(27, 9, 2027)),
    prazo('Ajuste de matrícula', d(27, 9, 2027), d(30, 9, 2027)),
    // O PDF diz "no 1º semestre" nesta linha (erro de cópia): fica só "Trancamento de matrícula".
    prazo('Trancamento de matrícula', d(27, 9, 2027), d(3, 12, 2027)),
    diaSemAula('Dia do Servidor Público', d(28, 10, 2027)),
    ferias('Recesso acadêmico', d(20, 12, 2027), d(2, 1, 2028)),
    // Janeiro de 2028 tem 25 dias letivos: as aulas voltam na segunda, 03/01.
    etapa('Volta às aulas', d(3, 1, 2028)),
    etapa('Fim das aulas', d(19, 2, 2028)),
    etapa('Prazo final dos exames', d(23, 2, 2028)),
  ] },
];

const soDia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
export const ultimoDia = (s) => Math.max(...s.etapas.map((e) => e.fim.getTime()));
export const ehPeriodo = (e) => e.fim.getTime() !== e.inicio.getTime();

/** O semestre que ainda não acabou (contando os exames). Null depois do último da lista. */
export const semestreAtual = (agora, lista = SEMESTRES) => lista.find((s) => ultimoDia(s) >= soDia(agora)) ?? null;

/** Semestres que ainda não acabaram, com as etapas em ordem de data. */
export const semestresVisiveis = (agora, lista = SEMESTRES) =>
  lista.filter((s) => ultimoDia(s) >= soDia(agora)).map((s) => ({ ...s, etapas: [...s.etapas].sort((a, b) => a.inicio - b.inicio) }));

const dentro = (dia, e) => dia >= e.inicio.getTime() && dia <= e.fim.getTime();

/**
 * O motivo de não haver aula no dia, segundo o calendário da Ufac: dia sem aula, recesso acadêmico ou férias.
 * Null se o calendário não diz nada. O que está dentro de outro período (Carnaval no meio das férias) vale pelo
 * próprio nome.
 */
export function semAulaNoCalendario(dia, lista = SEMESTRES) {
  const d = soDia(dia);
  for (const s of lista) {
    for (const e of s.etapas) {
      if (e.tipo === 'semAula' && dentro(d, e)) return e.nome;
    }
  }
  for (const s of lista) {
    for (const e of s.etapas) {
      if (e.tipo === 'ferias' && dentro(d, e)) return e.nome;
    }
  }
  return null;
}

/**
 * Por que não há aula no dia: feriado (não ponto facultativo) ou o calendário acadêmico (dia sem aula, recesso,
 * férias). Null em dia de aula. Vale para a Próxima aula, Horários, avisos de aula e o .ics.
 */
export const motivoSemAula = (dia) => feriadoSemAula(dia) ?? semAulaNoCalendario(dia);

/** Não há aula no dia (feriado ou calendário acadêmico). */
export const semAula = (dia) => motivoSemAula(dia) != null;

/** "16/02" */
export const diaMes = (x) => `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}`;

/** "26/10" ou "13/05 a 19/05". */
export const periodoCurto = (e) => (ehPeriodo(e) ? `${diaMes(e.inicio)} a ${diaMes(e.fim)}` : diaMes(e.inicio));

const maisDias = (x, n) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + n);
const feriasDoDia = (dia, lista) => lista.flatMap((s) => s.etapas).find((e) => e.tipo === 'ferias' && dentro(soDia(dia), e)) ?? null;

/**
 * O recesso ou as férias em curso, ou que começam em até `dias` dias. Períodos colados (recesso até 02/01, férias
 * a partir de 03/01) contam como um só, e `volta` é o primeiro dia depois do último. `nome` é o do
 * período de hoje ou, antes de começar, o do primeiro. Null
 * se não houver.
 */
export function pausaDeAulas(agora, dias = 7, lista = SEMESTRES) {
  let inicio = null;
  for (let i = 0; i <= dias && !inicio; i++) if (feriasDoDia(maisDias(agora, i), lista)) inicio = maisDias(agora, i);
  if (!inicio) return null;
  while (feriasDoDia(maisDias(inicio, -1), lista)) inicio = maisDias(inicio, -1);
  let volta = maisDias(inicio, 1);
  while (feriasDoDia(volta, lista)) volta = maisDias(volta, 1);
  return { nome: (feriasDoDia(agora, lista) ?? feriasDoDia(inicio, lista)).nome, inicio, volta };
}

/**
 * Aviso da véspera para a Início: começo de qualquer etapa e último dia de um prazo. O recesso e as férias vêm
 * primeiro (pedido de Matheus, 22/12/2026): o prazo que acaba no mesmo dia vira uma frase do texto.
 * Dias sem aula ficam com o aviso de feriado; o calendário não repete.
 */
export function avisoCalendario(agora, lista = SEMESTRES) {
  const dia = maisDias(agora, 1).getTime();
  const pausa = pausaDeAulas(agora, 1, lista);
  if (pausa?.inicio.getTime() === dia) {
    const recesso = /recesso/i.test(pausa.nome);
    const prazos = lista.flatMap((s) => s.etapas).filter((e) => e.tipo === 'prazo' && e.fim.getTime() === dia).map((e) => e.nome);
    return {
      titulo: recesso ? `Amanhã começa o ${pausa.nome.toLowerCase()}` : 'Amanhã começam as férias',
      texto: `Hoje é o último dia antes ${recesso ? 'do recesso' : 'das férias'}. As aulas voltam em ${diaMes(pausa.volta)}.${prazos.length ? ` Amanhã também é o último dia: ${prazos.join(', ')}.` : ''}`,
    };
  }
  for (const s of lista) {
    for (const e of s.etapas) {
      if (e.tipo === 'semAula' || e.tipo === 'ferias') continue; // férias coladas no recesso: já avisadas
      if (e.inicio.getTime() === dia) {
        return ehPeriodo(e)
          ? { titulo: `Amanhã começa: ${e.nome}`, texto: `Vai até ${diaMes(e.fim)}. Calendário acadêmico ${s.nome}.` }
          : { titulo: `Amanhã: ${e.nome}`, texto: `Calendário acadêmico ${s.nome}.` };
      }
      if (e.tipo === 'prazo' && e.fim.getTime() === dia) {
        return { titulo: `Amanhã é o último dia: ${e.nome}`, texto: `Calendário acadêmico ${s.nome}.` };
      }
    }
  }
  return null;
}
