// Biblioteca da Ufac (pesquisa pública no acervo). Porte de lib/extractors/biblioteca.dart do Android.
import { filhos, limpo, parse } from './comum.js';

const ouNulo = (t) => limpo(t) || null;
const semPontoFinal = (t) => t.replace(/\.$/, '');

/**
 * Resultado de "Pesquisar Acervo" (resultado.action?keyword=). Null se a página não for o resultado;
 * lista vazia se nada foi achado. Cada título: { idRegistro, titulo, subtitulo, autor, ano, biblioteca }.
 */
export function lerResultadoAcervo(pagina) {
  const tabela = parse(pagina).querySelector('table.resultado-pesquisa-geral');
  if (!tabela) return null;
  const lista = [];
  for (const tr of tabela.querySelectorAll('tbody tr')) {
    const id = tr.getAttribute('idregistro');
    const titulo = ouNulo(tr.querySelector('[idd="titulo"]')?.textContent);
    const cels = filhos(tr, 'td');
    if (!id || !titulo || cels.length < 5) continue;
    const ano = ouNulo(cels[3].textContent);
    lista.push({
      idRegistro: id,
      titulo: semPontoFinal(titulo),
      subtitulo: ouNulo(tr.querySelector('[idd="subtitulo"]')?.textContent),
      autor: ouNulo(tr.querySelector('[idd="autor"]')?.textContent),
      ano: ano ? semPontoFinal(ano) : null, // "2019." vira "2019"
      biblioteca: ouNulo(cels[4].textContent),
    });
  }
  return lista;
}

/** "Título: subtítulo", como no Android. */
export const tituloCompleto = (t) => (t.subtitulo ? `${t.titulo}: ${t.subtitulo}` : t.titulo);

/**
 * "03/10/2026 14:05:11" (histórico), "03/10/2026 às 14:05" (Renovação) ou ISO "2026-10-03..." vira texto ISO
 * (hora local). Null se vier vazio ou em outro formato.
 */
function dataHora(texto) {
  const s = limpo(String(texto ?? ''));
  const m = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(?:às\s+)?(\d{2}):(\d{2}))?/.exec(s);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] ?? 0), Number(m[5] ?? 0)).toISOString();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/.exec(s);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), Number(iso[4] ?? 0), Number(iso[5] ?? 0)).toISOString();
  return null;
}

/** O próprio Portal da Biblioteca responde /biblioteca/500.action ("Requisição Incompleta") para algumas contas/sessões. */
export function ehRequisicaoIncompleta(pagina, urlFinal = '') {
  if (/\/biblioteca\/\d{3}\.action/i.test(String(urlFinal ?? ''))) return true;
  return /Requisi[çc][ãa]o Incompleta/i.test(String(pagina ?? ''));
}

/**
 * Histórico de empréstimos (usuario/emprestimo/gridhistorico.action). O site responde JSON; pelo navegador ele
 * pode chegar dentro de um <pre>. Cada item: { titulo, retiradaEm, devolucaoEm }. devolucaoEm é o dataEntrega do
 * site: o PRAZO enquanto o livro está com a pessoa (mesmo vencido) e a devolução depois. Quem separa os dois é a
 * Renovação (ver lib/dominio/biblioteca.js).
 * Null se não der para ler.
 */
export function lerHistoricoBiblioteca(resposta) {
  let texto = String(resposta ?? '').trim();
  if (!texto.startsWith('{')) texto = limpo(parse(texto).body?.textContent);
  let j;
  try {
    j = JSON.parse(texto);
  } catch {
    return null;
  }
  if (!j || typeof j !== 'object') return null;
  const linhas = Array.isArray(j.rows)
    ? j.rows
    : j.rows == null && ('totalRows' in j || 'totalPages' in j || 'firstResult' in j)
      ? []
      : null;
  if (!linhas) return null;
  const lista = [];
  for (const r of linhas) {
    const nome = limpo(r?.nome);
    const retiradaEm = dataHora(r?.dataRetirada);
    if (!nome || !retiradaEm) continue;
    // "Título /" fica sem a barra solta do fim.
    lista.push({ titulo: nome.replace(/\s*\/\s*$/, ''), retiradaEm, devolucaoEm: dataHora(r?.dataEntrega) });
  }
  return lista;
}

/**
 * Página Renovação (usuario/renovacao/emprestimos.action): os livros que estão com a pessoa, inclusive os
 * atrasados. Cada um: { titulo, retiradaEm, prazoEm, atrasado }. Sem empréstimo ativo o site volta para o Meu
 * Espaço, e isso é lista vazia. Null se for outra página (login, erro).
 */
export function lerRenovacao(pagina) {
  const doc = parse(pagina);
  if (doc.querySelector('input[type="password"]')) return null;
  const tabela = doc.querySelector('table.renovacao');
  if (!tabela) {
    const meuEspaco = [...doc.querySelectorAll('[onclick]')].some((e) =>
      (e.getAttribute('onclick') ?? '').includes('/biblioteca/usuario/renovacao/emprestimos.action'),
    );
    return meuEspaco ? [] : null;
  }
  const titulos = [...tabela.querySelectorAll('thead th')].map((th) => limpo(th.textContent).toLowerCase());
  const coluna = (trecho) => titulos.findIndex((t) => t.includes(trecho));
  const iTitulo = coluna('título');
  const iRetirada = coluna('retirada');
  const iDevolucao = coluna('devolu');
  if (iTitulo < 0 || iRetirada < 0) return null;
  const celula = (cels, i) => (i < 0 || i >= cels.length ? null : ouNulo(cels[i].textContent));
  const lista = [];
  for (const tr of tabela.querySelectorAll('tbody tr')) {
    const cels = filhos(tr, 'td');
    const titulo = celula(cels, iTitulo);
    const retiradaEm = dataHora(celula(cels, iRetirada));
    if (!titulo || !retiradaEm) continue;
    lista.push({
      titulo,
      retiradaEm,
      prazoEm: dataHora(celula(cels, iDevolucao)),
      atrasado: !!tr.querySelector('.atrasado-devolucao') || (tr.getAttribute('title') ?? '').toLowerCase().includes('atrasad'),
    });
  }
  return lista;
}

/**
 * Exemplares de um título (ajax/exemplar/itens.action). Null se a resposta não for a tabela de exemplares.
 * As colunas são achadas pelo nome do cabeçalho, não pela posição.
 */
export function lerExemplares(pagina) {
  const tabela = parse(pagina).querySelector('table.itens');
  if (!tabela) return null;
  const titulos = [...tabela.querySelectorAll('thead th')].map((th) => limpo(th.textContent).toLowerCase());
  const coluna = (inicio) => titulos.findIndex((t) => t.startsWith(inicio));
  const iLocal = coluna('locali');
  const iBib = coluna('biblio');
  const iCol = coluna('cole');
  const iTipo = coluna('tipo');
  const iReg = coluna('regul');
  const iSit = coluna('situa');
  if (iLocal < 0 || iSit < 0) return null;
  const celula = (cels, i) => (i < 0 || i >= cels.length ? null : ouNulo(cels[i].textContent));
  const lista = [];
  for (const tr of tabela.querySelectorAll('tbody tr')) {
    const cels = filhos(tr, 'td');
    const localizacao = celula(cels, iLocal);
    const situacao = celula(cels, iSit);
    if (!localizacao || !situacao) continue;
    lista.push({
      localizacao,
      biblioteca: celula(cels, iBib) ?? '',
      situacao,
      colecao: celula(cels, iCol),
      tipo: celula(cels, iTipo),
      regulamento: celula(cels, iReg),
      disponivel: situacao.toLowerCase().startsWith('dispon'),
    });
  }
  return lista;
}
