// Faltas anotadas pelo aluno, para professores que fazem a chamada no papel e só lançam no portal no fim.
// Anotação = { data: 'AAAA-MM-DD', quantidade: 1..8 } (horas-aula, como o portal conta).
import { aulaValeNoDia, nomeDeDisciplinaComparavel } from './academico.js';
import { dataISO, diaDaSemana } from './formatos.js';

/** Hora-aula de 50 min: o portal lança uma falta por período (P1, P2…) da chamada. */
const MINUTOS_HORA_AULA = 50;

export const chaveDaAnotacao = (semestre, disciplina) => `${semestre}|${nomeDeDisciplinaComparavel(disciplina)}`;

/** Anotações de uma disciplina já lidas de `lerTodasAnotacoes`, sem ir ao banco. */
export const anotacoesDe = (todas, semestre, disciplina) => todas?.[chaveDaAnotacao(semestre, disciplina)] ?? [];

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

// ---------- Planejador de faltas ----------
// Estimativa: o professor pode lançar de outro jeito. Nunca afirma aprovação; só converte o limite em encontros.

/** Faltas que ainda cabem até o limite (permitidas − consideradas). Null sem a carga horária ou já acima do limite. */
export function faltasQueCabem(situacao) {
  if (!situacao || situacao.estimado || situacao.faltas > situacao.permitidas) return null;
  return situacao.permitidas - situacao.faltas;
}

/**
 * Encontros da disciplina por dia da semana no quadro de horários, com as faltas que cada um rende
 * (blocos de 50 min, como a sugestão das faltas anotadas). Ignora turma que já acabou (valeAte antes de hoje).
 * [{ diaSemana, faltas, noite }] em ordem de dia; `noite` quando a primeira aula do dia começa às 18h ou depois.
 */
export function encontrosDaDisciplina(aulas, disciplina, hoje) {
  const alvo = nomeDeDisciplinaComparavel(disciplina);
  const porDia = new Map();
  for (const a of aulas ?? []) {
    if (nomeDeDisciplinaComparavel(a.disciplina) !== alvo) continue;
    if (a.valeAte && a.valeAte < dataISO(hoje)) continue;
    const dia = porDia.get(a.diaSemana) ?? { diaSemana: a.diaSemana, faltas: 0, inicioMin: a.inicioMin };
    dia.faltas += horasAulaDoBloco(a);
    dia.inicioMin = Math.min(dia.inicioMin, a.inicioMin);
    porDia.set(a.diaSemana, dia);
  }
  return [...porDia.values()].sort((a, b) => a.diaSemana - b.diaSemana).map(({ diaSemana, faltas, inicioMin }) => ({ diaSemana, faltas, noite: inicioMin >= 18 * 60 }));
}

/**
 * Converte as faltas que cabem em encontros. Com encontros de tamanhos diferentes, conta pelo maior, para não
 * prometer encontros a mais. { encontros, faltasPorEncontro, diaSemana (só com um dia na semana), noite, iguais }
 * ou null sem horário da disciplina.
 */
export function encontrosQueCabem(restantes, encontros) {
  if (restantes == null || !encontros?.length) return null;
  const faltasPorEncontro = Math.max(...encontros.map((e) => e.faltas));
  return {
    encontros: Math.floor(restantes / faltasPorEncontro),
    faltasPorEncontro,
    diaSemana: encontros.length === 1 ? encontros[0].diaSemana : null,
    noite: encontros.every((e) => e.noite),
    iguais: encontros.every((e) => e.faltas === faltasPorEncontro),
  };
}

const NOMES_DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

/**
 * A frase do planejador. "Você ainda pode faltar 6 aulas: cerca de 3 noites de terça (2 faltas cada)."
 * "Aulas" são horas-aula, como o portal conta. Null quando não se aplica (sem carga horária ou acima do limite:
 * a barra de faltas já diz).
 */
export function frasePlanoDeFaltas(restantes, plano) {
  if (restantes == null) return null;
  if (restantes === 0) return 'Pelas contas do app, você já usou todas as faltas permitidas.';
  const aulas = restantes === 1 ? '1 aula' : `${restantes} aulas`;
  if (!plano) return `Você ainda pode faltar ${aulas} (horas-aula, como o portal conta).`;
  const cada = plano.faltasPorEncontro === 1 ? '1 falta' : `${plano.faltasPorEncontro} faltas`;
  if (plano.encontros === 0) return `Você ainda pode faltar ${aulas}: menos que um dia inteiro desta disciplina (${cada} cada).`;
  const tipo = plano.noite ? (plano.encontros === 1 ? 'noite' : 'noites') : plano.encontros === 1 ? 'dia de aula' : 'dias de aula';
  const dia = plano.diaSemana ? ` de ${NOMES_DIAS[plano.diaSemana - 1]}` : '';
  const conta = plano.iguais ? `${cada} cada` : `contando ${cada} por dia, o mais longo`;
  return `Você ainda pode faltar ${aulas}: cerca de ${plano.encontros} ${tipo}${dia} (${conta}).`;
}
