// "Lembrar devolução", como no app Android (issue #8): aviso 2 dias antes do prazo, às 9h, de um livro que está
// com a pessoa. O prazo vem do próprio site (o app nunca calcula prazo). O título do livro fica neste iPhone:
// o Worker recebe só a data e o tipo, e o service worker monta o texto com o que está guardado aqui.
import { comVoce, prazo } from './biblioteca.js';
import { dataISO } from './formatos.js';

export const DIAS_ANTES_DEVOLUCAO = 2;
export const HORA_AVISO_DEVOLUCAO = 9;
const MAXIMO = 20;

/** Identifica o empréstimo (o mesmo livro pode ser pego mais de uma vez). */
export const chaveEmprestimo = (e) => `${e.titulo}|${e.retiradaEm}`;

/** Lembrete de um empréstimo, no formato guardado: { titulo, retiradaEm, prazo (ISO) }. */
export const lembreteDe = (e, agora = new Date()) => {
  const p = prazo(e, agora);
  return p ? { titulo: e.titulo, retiradaEm: e.retiradaEm, prazo: dataISO(p) } : null;
};

const prazoComoData = (iso) => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d);
};

/** Quando avisar: às 9h, 2 dias antes do prazo. O que já passou não entra. */
export function planejarDevolucoes(lista, agora = new Date()) {
  return (lista ?? [])
    .slice(0, MAXIMO)
    .map((l) => {
      const p = prazoComoData(l.prazo);
      return { ...l, quando: new Date(p.getFullYear(), p.getMonth(), p.getDate() - DIAS_ANTES_DEVOLUCAO, HORA_AVISO_DEVOLUCAO) };
    })
    .filter((l) => l.quando > agora);
}

/**
 * Depois de ler o histórico: segue o prazo novo do site (renovação) e larga o livro devolvido. Livro que não
 * aparece na leitura fica como está.
 */
export function sincronizarDevolucoes(lista, historico, agora = new Date()) {
  const porChave = new Map((historico ?? []).map((e) => [chaveEmprestimo(e), e]));
  return (lista ?? []).flatMap((l) => {
    const e = porChave.get(chaveEmprestimo(l));
    if (!e) return [l];
    if (!comVoce(e, agora)) return [];
    return [lembreteDe(e, agora) ?? l];
  });
}

