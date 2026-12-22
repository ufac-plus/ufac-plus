// Grade completa: a semana normal de aulas, dia por dia, e as faltas de cada disciplina para a aba Horários.
// Nada de DOM aqui.
import { nomeDeDisciplinaComparavel, disciplinaEncerrada, notasDaDisciplina, situacaoFaltas } from './academico.js';
import { anotacoesDe, faltasCombinadas, faltasQueCabem } from './faltasAnotadas.js';
import { DIAS, dataISO, diaDaSemana } from './formatos.js';
import { ordenarAulas } from './horarioHoje.js';

/**
 * Segunda a sexta (sábado e domingo só com aula), sem olhar feriado nem recesso: responde "que aula eu tenho na
 * quinta?" mesmo nas férias. Turma que já acabou fica de fora; a que ainda vai começar traz `comecaEm`.
 * [{ diaSemana, nome, hoje, indice, disciplinas: [{ disciplina, horarios, comecaEm }] }], com `indice` = daqui a
 * quantos dias esse dia da semana cai (a posição nas pílulas). Os blocos da mesma disciplina no dia ficam juntos.
 */
export function gradeDaSemana(aulas, agora) {
  const hoje = dataISO(agora);
  const diaDeHoje = diaDaSemana(agora);
  const vigentes = ordenarAulas((aulas ?? []).filter((a) => !a.valeAte || a.valeAte >= hoje));
  return DIAS.map((nome, i) => {
    const diaSemana = i + 1;
    const porDisciplina = new Map();
    for (const a of vigentes) {
      if (a.diaSemana !== diaSemana) continue;
      const comecaEm = a.valeDe && a.valeDe > hoje ? a.valeDe : null;
      const chave = `${nomeDeDisciplinaComparavel(a.disciplina)}|${comecaEm ?? ''}`;
      const d = porDisciplina.get(chave) ?? { disciplina: a.disciplina, horarios: [], comecaEm };
      d.horarios.push({ inicioMin: a.inicioMin, fimMin: a.fimMin });
      porDisciplina.set(chave, d);
    }
    return { diaSemana, nome, hoje: diaSemana === diaDeHoje, indice: (diaSemana - diaDeHoje + 7) % 7, disciplinas: [...porDisciplina.values()] };
  }).filter((d) => d.diaSemana <= 5 || d.disciplinas.length);
}

/**
 * As faltas da disciplina no semestre atual das Notas salvas (`notas`) e nas anotadas pelo aluno: a mesma conta da
 * aba Notas. Acrescenta `restantes` (null se não der para afirmar). Null quando ninguém informou faltas ainda.
 */
export function faltasDaDisciplina(notas, anotacoes, disciplina) {
  const d = notasDaDisciplina(notas?.disciplinas, disciplina);
  if (!d) return null;
  const c = faltasCombinadas(d.faltas, anotacoesDe(anotacoes, notas.semestre, d.disciplina));
  if (!c) return null;
  const s = situacaoFaltas(String(c.consideradas), { cargaHoraria: d.cargaHoraria });
  return { ...s, restantes: disciplinaEncerrada(d.situacao) ? null : faltasQueCabem(s) };
}

/** { texto: '4 de 16 faltas', extra: 'cabem mais 12' }. */
export function textoDasFaltas(s) {
  if (s.nivel === 'limite') return { texto: `${s.faltas} faltas, passou do limite de ${s.permitidas}`, extra: s.estimado ? 'limite estimado' : '' };
  const cabem = s.restantes === 0 ? 'nenhuma sobrando' : s.restantes === 1 ? 'cabe mais 1' : `cabem mais ${s.restantes}`;
  return { texto: `${s.faltas} de ${s.permitidas} faltas`, extra: s.estimado ? 'limite estimado' : s.restantes == null ? '' : cabem };
}
