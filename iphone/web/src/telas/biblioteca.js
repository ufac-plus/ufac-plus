// Biblioteca: pesquisa no acervo (pública) e exemplares de cada título. A busca só sai ao tocar em Buscar
// (ou Enter), nunca a cada letra, e as últimas buscas ficam guardadas por algumas horas.
import { gravar, ler } from '../lib/armazenamento.js';
import { buscarNoAcervo, doCache, ErroBibliotecaNoSite, exemplaresDoTitulo, historicoGuardado, lerHistoricoEmprestimos, normalizarTermo, VALIDADE_BUSCA_MS } from '../lib/biblioteca.js';
import { oficial } from '../lib/config.js';
import { atrasado, comVoce, prazo } from '../lib/dominio/biblioteca.js';
import { chaveEmprestimo, DIAS_ANTES_DEVOLUCAO, HORA_AVISO_DEVOLUCAO, lembreteDe, sincronizarDevolucoes } from '../lib/dominio/devolucao.js';
import { ativarPush, sincronizarAgenda } from '../lib/push.js';
import { formatarDataCurta, rotuloAtualizado } from '../lib/dominio/formatos.js';
import { tituloCompleto } from '../lib/extratores/biblioteca.js';
import { abrirFolha, anunciar, avisar, botaoRedondo, cabecalho, cabecalhoSecao, esqueleto, faixa, html, ic, item, montar, notaRodape, vazio } from '../ui/componentes.js';
import { faixaFalha, fraseDeFalha } from './comum.js';

const POR_PAGINA = 30; // a Ufac devolve até 500 linhas de uma vez: mostra aos poucos

/** Situação do livro, com o prazo que o site informa (o app nunca calcula prazo). */
function linhaEmprestimo(e, agora) {
  const retirada = `retirado em ${formatarDataCurta(new Date(e.retiradaEm))}`;
  const ate = prazo(e, agora);
  if (atrasado(e, agora)) return `Prazo venceu em ${formatarDataCurta(ate)} · ${retirada}`;
  if (comVoce(e, agora)) return ate ? `Com você · devolver até ${formatarDataCurta(ate)}` : `Com você · ${retirada}`;
  return e.devolucaoEm ? `Devolvido em ${formatarDataCurta(new Date(e.devolucaoEm))} · ${retirada}` : `Devolvido · ${retirada}`;
}

const contagem = (n) => (n === 1 ? '1 título' : `${n} títulos`);
const linhaApoio = (t) => [t.autor, t.ano].filter(Boolean).join(' · ');

const cartaoTitulo = (t, i) => html`
  <button class="item tocavel titulo-acervo" data-acao="exemplares" data-indice="${i}">
    <span class="icone">${ic('livro')}</span>
    <span class="cresce">
      <span class="titulo">${tituloCompleto(t)}</span>
      ${linhaApoio(t) ? html`<span class="apoio sub">${linhaApoio(t)}</span>` : ''}
      ${t.biblioteca ? html`<span class="selo neutro">${t.biblioteca}</span>` : ''}
    </span>
    <span class="seta">${ic('seta')}</span>
  </button>`;

function resumoExemplares(lista) {
  if (!lista.length) return '';
  const livres = lista.filter((e) => e.disponivel).length;
  const total = lista.length === 1 ? '1 no total' : `${lista.length} no total`;
  return livres
    ? html`<span class="selo verde">${livres === 1 ? '1 disponível' : `${livres} disponíveis`} · ${total}</span>`
    : html`<span class="selo">Nenhum disponível agora · ${total}</span>`;
}

const linhaExemplar = (e) => html`
  <div class="item exemplar">
    <span class="cresce">
      <span class="titulo">${e.localizacao}</span>
      <span class="apoio sub">${[e.biblioteca, e.colecao && e.colecao !== e.biblioteca ? e.colecao : null, e.regulamento].filter(Boolean).join(' · ')}</span>
    </span>
    ${e.disponivel ? html`<span class="selo verde">Disponível</span>` : html`<span class="selo">${e.situacao}</span>`}
  </div>`;

/** Folha com os exemplares do título: localização na estante e situação de cada um. */
function mostrarExemplares(titulo) {
  const { folha, fechar } = abrirFolha(html`
    <h2>${tituloCompleto(titulo)}</h2>
    ${titulo.autor ? html`<div class="texto-folha">${titulo.autor}</div>` : ''}
    <div class="exemplares-acervo" aria-live="polite"></div>
    <button class="botao largo claro tocavel" data-fechar style="margin-top:14px">Fechar</button>`);
  const area = folha.querySelector('.exemplares-acervo');
  folha.querySelector('[data-fechar]').addEventListener('click', fechar);
  async function carregar() {
    montar(area, html`<div style="padding:14px 0">${esqueleto(4)}</div>`);
    try {
      const { lista } = await exemplaresDoTitulo(titulo);
      if (!folha.isConnected) return;
      montar(area, lista.length
        ? html`<div class="resumo-exemplares">${resumoExemplares(lista)}</div>
          <div class="lista">${lista.map(linhaExemplar)}</div>
          <div class="texto-folha">Para pegar o livro, anote a localização e procure na estante, ou peça no balcão da biblioteca.</div>`
        : vazio('livro', 'Nenhum exemplar cadastrado', 'A Biblioteca não lista exemplares deste título.'));
    } catch (e) {
      if (!folha.isConnected) return;
      montar(area, html`${vazio('semConexao', 'Não consegui ver os exemplares agora', fraseDeFalha(e, 'a Biblioteca'))}
        <button class="botao largo tocavel" data-tentar>Tentar de novo</button>`);
      area.querySelector('[data-tentar]').addEventListener('click', carregar);
    }
  }
  carregar();
}

export default async function biblioteca(tela, { voltar, ir, acoes }) {
  const id = await ler('idInterno');
  // Abre com a última busca, se ainda vale (sem pedir nada à Ufac).
  const buscas = await ler('bibliotecaBuscas');
  const ultima = buscas?.[0] ? doCache(buscas, buscas[0].chave, VALIDADE_BUSCA_MS) : null;
  let termo = ultima?.termo ?? ultima?.chave ?? '';
  let estado = ultima ? { tipo: 'lista', ...ultima } : { tipo: 'inicio' };
  let visiveis = POR_PAGINA;
  let geracao = 0;

  montar(tela, html`<div class="pilha entra">
    ${cabecalho({ titulo: 'Biblioteca', sub: 'Pesquisa no acervo da Ufac', acoes: botaoRedondo('voltar', 'Voltar', 'voltar') })}
    <form class="cartao busca-acervo" role="search" novalidate>
      <div class="campo">
        <label for="termo-acervo">Título, autor ou assunto</label>
        <div class="linha-busca">
          <input id="termo-acervo" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Ex.: direito civil" value="${termo}">
          <button class="botao tocavel" type="submit">Buscar</button>
        </div>
      </div>
    </form>
    <div class="resultado-acervo pilha"></div>
    <div class="emprestimos pilha"></div>
    ${id ? html`<section class="cartao lista">
      ${item({ icone: 'globo', titulo: 'Meu Espaço', sub: 'Entra pelo site oficial, no Safari', href: oficial.biblioteca(id) })}
      ${item({ icone: 'atualizar', titulo: 'Renovar empréstimos', sub: 'Se der erro, entre antes por "Meu Espaço"', href: oficial.bibliotecaRenovacao })}
      ${item({ icone: 'livro', titulo: 'Reservas', sub: 'Se der erro, entre antes por "Meu Espaço"', href: oficial.bibliotecaReservas })}
    </section>` : ''}
    ${notaRodape('A pesquisa no acervo é pública: não usa seu login. Renovar e reservar é no site oficial.')}
  </div>`);

  const area = tela.querySelector('.resultado-acervo');
  const entrada = tela.querySelector('#termo-acervo');
  const areaEmprestimos = tela.querySelector('.emprestimos');

  // Meus empréstimos: o que está salvo aparece na hora; a leitura nova (no máximo a cada 6 h) vem por cima.
  let historico = await historicoGuardado();
  // Lembrar devolução (como no Android): ligado livro a livro, só para quem está com a pessoa e tem prazo no site.
  let lembretes = (await ler('lembretesDevolucao')) ?? [];
  let ordenados = [];
  let falhaHistorico = '';
  let avisoNoSite = '';
  let semSessao = false;
  function desenharEmprestimos() {
    if (!id) return montar(areaEmprestimos, '');
    const lista = historico?.lista ?? [];
    const agora = new Date();
    const comigo = lista.filter((e) => comVoce(e, agora));
    const resumo = comigo.length ? (comigo.length === 1 ? '1 livro com você' : `${comigo.length} livros com você`) : 'Nenhum livro com você agora';
    const cabeca = html`${cabecalhoSecao('Meus empréstimos', historico ? `${resumo} · ${rotuloAtualizado(historico.lidoEm)}` : 'Do site oficial da Biblioteca')}`;
    // Os que estão com a pessoa primeiro (atrasados no topo); depois os devolvidos, na ordem do site.
    const ordem = (e) => (atrasado(e, agora) ? 0 : comVoce(e, agora) ? 1 : 2);
    ordenados = lista.map((e, i) => [e, i]).sort((a, b) => ordem(a[0]) - ordem(b[0]) || a[1] - b[1]).map(([e]) => e);
    const linhas = ordenados.slice(0, 10).map((e, i) => item({
      icone: 'livro',
      titulo: e.titulo,
      sub: linhaEmprestimo(e, agora),
      direita: atrasado(e, agora)
        ? html`<span class="selo perigo">Atrasado</span>`
        : comVoce(e, agora)
          ? html`<span class="selo">Com você</span>${prazo(e, agora) ? botaoLembrete(e, i) : ''}`
          : html`<span class="selo verde">Devolvido</span>`,
    }));
    montar(areaEmprestimos, html`
      ${semSessao ? faixa({ icone: 'cadeado', titulo: 'Entre no Portal para ver seus empréstimos', texto: historico ? 'Os últimos empréstimos lidos continuam aqui.' : '', acao: 'entrar-portal', rotuloAcao: 'Entrar de novo' }) : ''}
      ${avisoNoSite ? faixa({ icone: 'alerta', titulo: 'A Biblioteca da Ufac não abriu seu histórico', texto: avisoNoSite, acao: 'tentar-de-novo', rotuloAcao: 'Tentar de novo' }) : ''}
      ${falhaHistorico && estado.tipo !== 'falha' ? faixaFalha(falhaHistorico) : '' /* a busca já mostra a mesma faixa (e o Tentar de novo refaz as duas) */}
      ${historico || (!semSessao && !falhaHistorico && !avisoNoSite) ? html`<section class="cartao lista">${cabeca}${historico
        ? (lista.length ? linhas : vazio('livro', 'Nenhum empréstimo ainda', 'Quando você pegar um livro, ele aparece aqui.'))
        : html`<div style="padding:12px 16px">${esqueleto(3)}</div>`}</section>` : ''}`);
  }
  function botaoLembrete(e, i) {
    const ligado = lembretes.some((l) => chaveEmprestimo(l) === chaveEmprestimo(e));
    const rotulo = ligado ? `Lembrete de devolução ligado para ${e.titulo}. Toque para desligar` : `Lembrar a devolução de ${e.titulo}`;
    return html`<button class="botao-mini tocavel ${ligado ? 'ligado' : ''}" data-acao="lembrar-devolucao" data-indice="${i}" aria-pressed="${ligado}" aria-label="${rotulo}">${ic('sino')}</button>`;
  }
  acoes['lembrar-devolucao'] = async (el) => {
    const e = ordenados[Number(el.dataset.indice)];
    if (!e) return;
    const chave = chaveEmprestimo(e);
    const sem = lembretes.filter((l) => chaveEmprestimo(l) !== chave);
    if (sem.length !== lembretes.length) {
      lembretes = sem;
      await gravar('lembretesDevolucao', lembretes);
      sincronizarAgenda().catch(() => {});
      avisar('Lembrete de devolução desligado.');
    } else {
      const novo = lembreteDe(e);
      if (!novo) return;
      lembretes = [...lembretes, novo];
      await gravar('lembretesDevolucao', lembretes);
      try {
        await ativarPush(); // pede a permissão de notificação (precisa deste toque) e manda a agenda
        const [, m, d] = novo.prazo.split('-');
        avisar(`Vou avisar ${DIAS_ANTES_DEVOLUCAO} dias antes do prazo (${d}/${m}), às ${HORA_AVISO_DEVOLUCAO}h.`);
      } catch (erro) {
        lembretes = sem;
        await gravar('lembretesDevolucao', lembretes);
        avisar(erro.message);
      }
    }
    desenharEmprestimos();
  };
  async function atualizarEmprestimos(forcar = false) {
    if (!id) return;
    falhaHistorico = '';
    avisoNoSite = '';
    semSessao = false;
    try {
      const novo = await lerHistoricoEmprestimos({ forcar });
      if (novo === null) semSessao = (await ler('idInterno')) != null;
      else {
        historico = novo;
        // Renovou ou devolveu no site: o lembrete segue o prazo novo ou sai.
        const seguidos = sincronizarDevolucoes(lembretes, novo.lista);
        if (JSON.stringify(seguidos) !== JSON.stringify(lembretes)) {
          lembretes = seguidos;
          await gravar('lembretesDevolucao', lembretes);
          sincronizarAgenda().catch(() => {});
        }
      }
    } catch (e) {
      if (e instanceof ErroBibliotecaNoSite) avisoNoSite = e.message;
      else falhaHistorico = fraseDeFalha(e, 'a Biblioteca', historico?.lidoEm);
    }
    if (tela.isConnected) desenharEmprestimos();
  }
  desenharEmprestimos();
  atualizarEmprestimos();
  acoes['entrar-portal'] = () => ir('login/portal');

  function desenhar() {
    if (estado.tipo === 'inicio') {
      return montar(area, html`<section class="cartao">${vazio('livro', 'Pesquise no acervo', 'Digite o título, o autor ou um assunto e toque em Buscar.')}</section>`);
    }
    if (estado.tipo === 'carregando') {
      return montar(area, html`<section class="cartao">${esqueleto(4)}</section><section class="cartao">${esqueleto(3)}</section>`);
    }
    desenharEmprestimos(); // uma faixa de falha só, mesmo com a busca e os empréstimos fora do ar
    if (estado.tipo === 'falha') return montar(area, faixaFalha(estado.texto));
    const { lista, lidoEm } = estado;
    if (!lista.length) {
      return montar(area, html`<section class="cartao">${vazio('livro', 'Nada encontrado', 'Tente outra palavra, o sobrenome do autor ou um assunto mais geral.')}</section>`);
    }
    const resto = lista.length - visiveis;
    montar(area, html`
      <div class="apoio">${contagem(lista.length)} · ${rotuloAtualizado(lidoEm)}</div>
      <section class="cartao lista">${lista.slice(0, visiveis).map((t, i) => cartaoTitulo(t, i))}</section>
      ${resto > 0 ? html`<button class="botao largo claro tocavel" data-acao="ver-mais">Ver mais (${resto > POR_PAGINA ? `mais ${POR_PAGINA} de ${resto}` : resto})</button>` : ''}`);
  }

  async function buscar() {
    const minha = ++geracao;
    visiveis = POR_PAGINA;
    estado = { tipo: 'carregando' };
    desenhar();
    try {
      const r = await buscarNoAcervo(termo);
      if (minha !== geracao) return;
      estado = { tipo: 'lista', ...r };
      anunciar(r.lista.length ? `${contagem(r.lista.length)} encontrados` : 'Nada encontrado');
    } catch (e) {
      if (minha !== geracao) return;
      estado = { tipo: 'falha', texto: fraseDeFalha(e, 'a Biblioteca') };
    }
    desenhar();
  }

  tela.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const novo = entrada.value.replace(/\s+/g, ' ').trim();
    if (normalizarTermo(novo).length < 2) {
      avisar('Digite pelo menos 2 letras para buscar.');
      return entrada.focus();
    }
    termo = novo;
    entrada.blur(); // fecha o teclado para mostrar os resultados
    buscar();
  });
  acoes.voltar = voltar;
  acoes['ver-mais'] = () => {
    visiveis += POR_PAGINA;
    desenhar();
  };
  acoes.exemplares = (el) => {
    const titulo = estado.lista?.[Number(el.dataset.indice)];
    if (titulo) mostrarExemplares(titulo);
  };
  // "Tentar de novo" da faixa de falha.
  tela.addEventListener('atualizar', (e) => {
    if (termo) buscar();
    atualizarEmprestimos(!!e.detail?.forcar);
  });
  desenhar();
}
