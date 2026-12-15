// Empréstimos da Biblioteca: com você, atrasado ou devolvido. Porte de lib/data/biblioteca.dart do Android.
// O campo dataEntrega do histórico (aqui `devolucaoEm`) é o PRAZO enquanto o livro está com a pessoa, mesmo
// vencido, e a data da devolução depois. Uma data passada, sozinha, não separa "atrasado" de "devolvido": quem
// separa é a página Renovação, que lista só o que está com a pessoa (`naRenovacao`). O app nunca calcula prazo.
import { soData } from './formatos.js';

const minuto = (iso) => Math.floor(new Date(iso).getTime() / 60000);

/** "Curso de exemplo : parte geral / Souza, Maria." e "Curso de exemplo: parte geral" viram o mesmo texto. */
export function tituloNormalizado(titulo) {
  return String(titulo ?? '')
    .split(' / ')[0]
    .replace(/\s*\/\s*$/, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([:;,.])/g, '$1')
    .replace(/\.$/, '')
    .trim()
    .toLowerCase();
}

// Mesmo título: igual depois de normalizar, ou um é o outro sem o subtítulo ("Curso" e "Curso: parte geral").
// "Direito civil" e "Direito civil II" continuam diferentes.
function mesmoTitulo(a, b) {
  const x = tituloNormalizado(a);
  const y = tituloNormalizado(b);
  return !!x && !!y && (x === y || x.startsWith(`${y}:`) || y.startsWith(`${x}:`));
}

/**
 * Marca no histórico o que está na Renovação. Casa pela retirada (até o minuto) E pelo título: dois livros
 * retirados no mesmo minuto não se confundem (no Android, só o minuto bastava). `ativos` null (Renovação não
 * lida): mantém o que a leitura `anterior` disse de cada livro.
 */
export function cruzarComRenovacao(historico, ativos, anterior) {
  return (historico ?? []).map((e) => {
    let naRenovacao;
    if (ativos) naRenovacao = ativos.some((a) => minuto(a.retiradaEm) === minuto(e.retiradaEm) && mesmoTitulo(a.titulo, e.titulo));
    else naRenovacao = (anterior ?? []).find((x) => x.titulo === e.titulo && minuto(x.retiradaEm) === minuto(e.retiradaEm))?.naRenovacao;
    const { naRenovacao: _velho, ...resto } = e;
    return naRenovacao == null ? resto : { ...resto, naRenovacao };
  });
}

const venceu = (e, agora) => !!e.devolucaoEm && soData(new Date(e.devolucaoEm)) < soData(new Date(agora));

/**
 * Ainda está com a pessoa. Data de hoje em diante é o prazo: está com ela. Data passada: só se a Renovação lista
 * o livro (atrasado). Sem data: com ela, a menos que a Renovação, já lida, não o liste.
 */
export function comVoce(e, agora = new Date()) {
  if (!e.devolucaoEm) return e.naRenovacao ?? true;
  if (!venceu(e, agora)) return true;
  return e.naRenovacao === true;
}

/** Está com a pessoa e o prazo do site já passou. */
export const atrasado = (e, agora = new Date()) => venceu(e, agora) && e.naRenovacao === true;

/** Prazo informado pelo site enquanto o livro está com a pessoa (mesmo vencido); senão null. */
export const prazo = (e, agora = new Date()) => (comVoce(e, agora) && e.devolucaoEm ? new Date(e.devolucaoEm) : null);
