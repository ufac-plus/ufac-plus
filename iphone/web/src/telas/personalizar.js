// Personalizar a Início: tirar, pôr e reordenar cartões. O de identificação (com a capivara) é fixo.
import { classroomDisponivel } from '../lib/classroom.js';
import { gravarCartoes, lerCartoes } from '../lib/cartoesInicio.js';
import { adicionarCartao, CARTOES, cartoesDisponiveis, cartoesVisiveis, moverCartao, PADRAO, removerCartao } from '../lib/dominio/inicioCartoes.js';
import { anunciar, avisar, botaoRedondo, cabecalho, html, ic, montar, notaRodape, remontar, vibrarLeve } from '../ui/componentes.js';

const linha = (id, { primeiro, ultimo }) => {
  const c = CARTOES[id];
  return html`
    <div class="item linha-cartao" data-id="${id}">
      <span class="icone">${ic(c.icone)}</span>
      <span class="cresce"><span class="titulo">${c.nome}</span><span class="apoio sub">${c.apoio}</span></span>
      <span class="botoes-cartao">
        <button class="botao-mini tocavel" data-acao="subir" data-id="${id}" aria-label="Subir ${c.nome}" ${primeiro ? 'disabled' : ''}>${ic('subir')}</button>
        <button class="botao-mini tocavel" data-acao="descer" data-id="${id}" aria-label="Descer ${c.nome}" ${ultimo ? 'disabled' : ''}>${ic('descer')}</button>
        <button class="botao-mini perigo tocavel" data-acao="tirar" data-id="${id}" aria-label="Tirar ${c.nome} da Início">${ic('menos')}</button>
      </span>
    </div>`;
};

export default async function personalizar(tela, { voltar, acoes }) {
  const recursos = { classroom: classroomDisponivel() };
  let lista = await lerCartoes();

  function desenhar() {
    const ativos = cartoesVisiveis(lista, recursos);
    const outros = cartoesDisponiveis(lista, recursos);
    const igualAoPadrao = JSON.stringify(cartoesVisiveis(lista, recursos)) === JSON.stringify(cartoesVisiveis([...PADRAO], recursos));
    return html`
      ${cabecalho({ titulo: 'Personalizar Início', sub: 'Escolha o que aparece e em que ordem', acoes: botaoRedondo('voltar', 'Voltar', 'voltar') })}
      <section class="cartao lista" aria-labelledby="rotulo-na-inicio">
        <h2 class="rotulo cabecalho-lista" id="rotulo-na-inicio">Na Início</h2>
        <div class="item linha-cartao fixo">
          <span class="icone">${ic('pessoa')}</span>
          <span class="cresce"><span class="titulo">Identificação</span><span class="apoio sub">Sempre no topo, com a capivara</span></span>
          <span class="selo">${ic('cadeado')} Fixo</span>
        </div>
        ${ativos.map((id, i) => linha(id, { primeiro: i === 0, ultimo: i === ativos.length - 1 }))}
      </section>
      ${outros.length
        ? html`<section class="cartao lista" aria-labelledby="rotulo-mais">
            <h2 class="rotulo cabecalho-lista" id="rotulo-mais">Mais cartões</h2>
            ${outros.map((id) => html`
              <button class="item tocavel linha-cartao" data-acao="por" data-id="${id}" aria-label="Pôr ${CARTOES[id].nome} na Início">
                <span class="icone">${ic(CARTOES[id].icone)}</span>
                <span class="cresce"><span class="titulo">${CARTOES[id].nome}</span><span class="apoio sub">${CARTOES[id].apoio}</span></span>
                <span class="botao-mini verde" aria-hidden="true">${ic('mais')}</span>
              </button>`)}
          </section>`
        : ''}
      <button class="botao largo claro tocavel" data-acao="restaurar" ${igualAoPadrao ? 'disabled' : ''}>${ic('atualizar')} Restaurar o padrão</button>
      ${notaRodape('Fica só neste celular. O que sair da Início continua no Menu.')}`;
  }

  montar(tela, html`<div class="pilha entra">${desenhar()}</div>`);
  const pilha = tela.querySelector('.pilha');

  /** Grava, redesenha e devolve o foco a um botão do mesmo cartão (o leitor de tela não se perde). */
  async function mudar(nova, aviso, focoEm) {
    // Grava antes de trocar a lista: se o banco recusar, tela, memória e banco continuam iguais.
    try {
      await gravarCartoes(nova);
    } catch {
      avisar('Não consegui salvar agora. Tente de novo.');
      return;
    }
    lista = nova;
    remontar(pilha, desenhar());
    vibrarLeve();
    anunciar(aviso);
    const alvo = focoEm?.map((s) => pilha.querySelector(s)).find((el) => el && !el.disabled);
    (alvo ?? pilha.querySelector('[data-acao="voltar"]'))?.focus({ preventScroll: true });
  }

  const nome = (el) => CARTOES[el.dataset.id]?.nome ?? '';
  acoes.voltar = voltar;
  acoes.subir = (el) => mudar(moverCartao(lista, el.dataset.id, -1, recursos), `${nome(el)} subiu`, [`[data-acao="subir"][data-id="${el.dataset.id}"]`, `[data-acao="descer"][data-id="${el.dataset.id}"]`]);
  acoes.descer = (el) => mudar(moverCartao(lista, el.dataset.id, 1, recursos), `${nome(el)} desceu`, [`[data-acao="descer"][data-id="${el.dataset.id}"]`, `[data-acao="subir"][data-id="${el.dataset.id}"]`]);
  acoes.tirar = (el) => mudar(removerCartao(lista, el.dataset.id), `${nome(el)} saiu da Início`, [`[data-acao="por"][data-id="${el.dataset.id}"]`]);
  acoes.por = (el) => mudar(adicionarCartao(lista, el.dataset.id), `${nome(el)} entrou na Início`, [`[data-acao="tirar"][data-id="${el.dataset.id}"]`]);
  acoes.restaurar = () => mudar([...PADRAO], 'Início no padrão', ['[data-acao="restaurar"]', '[data-acao="voltar"]']);
}
