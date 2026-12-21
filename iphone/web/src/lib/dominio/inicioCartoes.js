// Início personalizável: quais cartões aparecem e em que ordem. O de identificação (com a capivara) fica
// sempre no topo e não entra nesta lista, então não dá para tirá-lo nem movê-lo.

/** Catálogo, na ordem em que os não usados são oferecidos. */
export const CARTOES = {
  saldo: { nome: 'Saldo do RU', apoio: 'Saldo, QR de entrada e recarga', icone: 'ru' },
  aula: { nome: 'Próxima aula', apoio: 'Disciplina e horário', icone: 'horarios' },
  refeicao: { nome: 'Próxima refeição', apoio: 'Horário e cardápio', icone: 'ru' },
  classroom: { nome: 'Classroom', apoio: 'Atividades da semana', icone: 'quadro' },
  carteira: { nome: 'Carteira de estudante', apoio: 'Sua carteira guardada no iPhone', icone: 'carteira' },
  biblioteca: { nome: 'Biblioteca', apoio: 'Acervo e meus empréstimos', icone: 'livro' },
  editais: { nome: 'Editais', apoio: 'Proaes, Prograd e Proex', icone: 'megafone' },
  mapa: { nome: 'Mapa do campus', apoio: 'Blocos e setores · site da Ufac', icone: 'globo' },
  calendario: { nome: 'Calendário acadêmico', apoio: 'Matrícula, aulas e exames', icone: 'calendario' },
};

/** Os cartões de antes, na mesma ordem, mais a carteira de estudante. */
export const PADRAO = Object.freeze(['saldo', 'aula', 'refeicao', 'classroom', 'carteira']);

const existe = (id) => Object.hasOwn(CARTOES, id);

/** Lista salva → lista válida. Nada salvo (ou lixo) vale o padrão; lista vazia é uma escolha. */
export function normalizarCartoes(salvo) {
  if (!Array.isArray(salvo)) return [...PADRAO];
  return [...new Set(salvo.filter(existe))];
}

/** O Classroom só existe no app quando o build tem o cliente do Google. */
const cabe = (id, { classroom }) => id !== 'classroom' || classroom;

export const adicionarCartao = (lista, id) => (existe(id) && !lista.includes(id) ? [...lista, id] : [...lista]);

export const removerCartao = (lista, id) => lista.filter((x) => x !== id);

/**
 * Sobe (-1) ou desce (+1) uma posição entre os cartões que aparecem; nas pontas, fica onde está.
 * Com `recursos`, pula o cartão escondido (Classroom sem cliente do Google), senão o toque não mudaria a tela.
 */
export function moverCartao(lista, id, passo, recursos = { classroom: true }) {
  const i = lista.indexOf(id);
  if (i < 0) return [...lista];
  let j = i + passo;
  while (j >= 0 && j < lista.length && !cabe(lista[j], recursos)) j += passo;
  if (j < 0 || j >= lista.length) return [...lista];
  const nova = [...lista];
  [nova[i], nova[j]] = [nova[j], nova[i]];
  return nova;
}

/**
 * Move `id` para a posição de `alvoId` (arrastar e soltar na Início).
 */
export function reordenarCartao(lista, id, alvoId) {
  if (!id || !alvoId || id === alvoId) return [...lista];
  const de = lista.indexOf(id);
  const para = lista.indexOf(alvoId);
  if (de < 0 || para < 0) return [...lista];
  const nova = [...lista];
  nova.splice(de, 1);
  nova.splice(para, 0, id);
  return nova;
}

export const cartoesVisiveis = (lista, recursos) => lista.filter((id) => cabe(id, recursos));

export const cartoesDisponiveis = (lista, recursos) => Object.keys(CARTOES).filter((id) => !lista.includes(id) && cabe(id, recursos));
