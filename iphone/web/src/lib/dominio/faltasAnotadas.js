// Faltas anotadas pelo aluno, para professores que fazem a chamada no papel e só lançam no portal no fim.
// Anotação = { data: 'AAAA-MM-DD', quantidade: 1..8 } (horas-aula, como o portal conta).
import { aulaValeNoDia, nomeDeDisciplinaComparavel } from './academico.js';
import { diaDaSemana } from './formatos.js';

/** Hora-aula de 50 min: o portal lança uma falta por período (P1, P2…) da chamada. */
const MINUTOS_HORA_AULA = 50;

export const totalAnotado = (anotacoes) =>
  (anotacoes ?? []).reduce((soma, a) => soma + (Number.isInteger(a.quantidade) && a.quantidade > 0 ? a.quantidade : 0), 0);

/**
 * Vale o maior entre o portal e as anotações: quando o professor lança, as mesmas faltas entram no portal,
 * e somar contaria cada uma duas vezes. Empate fica com o portal, que é o número oficial.
 * Null quando não há nem número do portal nem anotação.
 */
export function faltasCombinadas(faltasPortal, anotacoes) {
  const t = String(faltasPortal ?? '').trim();
  const portal = /^\d+$/.test(t) ? Number(t) : null;
  const anotadas = totalAnotado(anotacoes);
  if (portal == null && anotadas === 0) return null;
  const origem = portal != null && portal >= anotadas ? 'portal' : 'anotadas';
  return { portal, anotadas, consideradas: origem === 'portal' ? portal : anotadas, origem };
}

export const horasAulaDoBloco = (aula) => Math.max(1, Math.round((aula.fimMin - aula.inicioMin) / MINUTOS_HORA_AULA));

/** Quantas faltas uma ausência nesse dia rende, pelos blocos da disciplina no quadro de horários. Null se não houver aula. */
export function sugestaoDeFaltas(aulas, disciplina, dia) {
  const alvo = nomeDeDisciplinaComparavel(disciplina);
  const doDia = (aulas ?? []).filter(
    (a) => nomeDeDisciplinaComparavel(a.disciplina) === alvo && a.diaSemana === diaDaSemana(dia) && aulaValeNoDia(a, dia),
  );
  return doDia.length ? doDia.reduce((soma, a) => soma + horasAulaDoBloco(a), 0) : null;
}
