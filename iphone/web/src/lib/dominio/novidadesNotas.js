// Novidades nas Notas desde a última leitura: compara o quadro lido agora com o que já estava salvo no iPhone.
// Nada é lido a mais nem sai do celular; a primeira leitura (ou um semestre novo) nunca conta como novidade.
import { lerNumero, nomeDeDisciplinaComparavel, totalDaNota } from './academico.js';

/** Número quando der ("6,50" e "6.5" são o mesmo), senão o texto sem espaços sobrando. Vazio e "—" viram null. */
function normal(valor) {
  const n = lerNumero(valor);
  if (n != null) return n;
  const t = String(valor ?? '').replace(/\s+/g, ' ').trim();
  return t && t !== '—' && t !== '-' ? t : null;
}

/**
 * Os valores de nota de uma disciplina, por rótulo: o total de cada avaliação, cada linha do resumo
 * (Média, Exame, Média Final) e a média da lista. As faltas ficam de fora: a faixa fala de nota.
 */
export function valoresDeNota(d) {
  const v = new Map();
  for (const nota of d?.notas ?? []) v.set(`nota:${String(nota.rotulo ?? '').trim().toLowerCase()}`, normal(totalDaNota(nota)));
  for (const r of d?.resumo ?? []) v.set(`resumo:${String(r.rotulo ?? '').trim().toLowerCase()}`, normal(r.valor));
  v.set('media', normal(d?.media));
  return v;
}

/**
 * Nomes das disciplinas (como o portal escreve agora) com nota nova ou diferente. Só conta valor que apareceu
 * ou mudou: nota que sumiu (o portal às vezes devolve o quadro vazio) não é novidade. Semestre diferente,
 * leitura anterior ausente ou disciplina que não existia antes também não contam.
 */
export function disciplinasComNovidade(anterior, atual) {
  if (!anterior?.semestre || !atual?.semestre || anterior.semestre !== atual.semestre) return [];
  const antes = new Map((anterior.disciplinas ?? []).map((d) => [nomeDeDisciplinaComparavel(d.disciplina), valoresDeNota(d)]));
  const mudadas = [];
  for (const d of atual.disciplinas ?? []) {
    const velhos = antes.get(nomeDeDisciplinaComparavel(d.disciplina));
    if (!velhos) continue;
    for (const [rotulo, valor] of valoresDeNota(d)) {
      if (valor != null && valor !== (velhos.get(rotulo) ?? null)) {
        mudadas.push(d.disciplina);
        break;
      }
    }
  }
  return mudadas;
}

/** Junta as novidades ainda não vistas com as da leitura nova, sem repetir disciplina. Semestre novo recomeça. */
export function juntarNovidades(pendentes, semestre, novas) {
  const base = pendentes?.semestre === semestre ? pendentes.disciplinas ?? [] : [];
  const vistos = new Set(base.map(nomeDeDisciplinaComparavel));
  const disciplinas = [...base];
  for (const n of novas ?? []) {
    const chave = nomeDeDisciplinaComparavel(n);
    if (!vistos.has(chave)) {
      vistos.add(chave);
      disciplinas.push(n);
    }
  }
  return { semestre, disciplinas };
}

/** Título da faixa da Início. Null quando não há novidade. */
export function textoNovidades(novidades) {
  const lista = novidades?.disciplinas ?? [];
  if (!lista.length) return null;
  return lista.length === 1 ? `Nova nota em ${lista[0]}` : `Notas novas em ${lista.length} disciplinas`;
}

/** Se a disciplina está entre as novidades (o nome pode vir com detalhes diferentes). */
export const temNovidade = (novidades, disciplina) =>
  (novidades?.disciplinas ?? []).some((n) => nomeDeDisciplinaComparavel(n) === nomeDeDisciplinaComparavel(disciplina));
