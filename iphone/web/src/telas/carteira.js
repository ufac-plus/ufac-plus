// Carteira de estudante: escanear com a câmera, escolher foto ou arquivo (PDF). Fica só neste iPhone.
import { apagarCarteira, ErroCarteira, guardarCarteira, urlDaCarteira } from '../lib/carteira.js';
import { renderizarPdfEmPaginas } from '../lib/pdfPaginas.js';

export { urlDaCarteira };
import { avisar, botaoRedondo, cabecalho, confirmar, cru, html, ic, montar, notaRodape, remontar, vibrarLeve } from '../ui/componentes.js';
import { carteirinha } from '../ui/icones.js';

const NOME = 'Carteira de estudante';
const ALT = 'Sua carteira de estudante';

/** Folha de compartilhar do iPhone (a pessoa decide para onde vai). */
async function compartilhar(blob, pdf) {
  const arquivo = new File([blob], pdf ? 'carteira-de-estudante.pdf' : 'carteira-de-estudante.jpg', { type: blob.type });
  if (!navigator.canShare?.({ files: [arquivo] })) return avisar('O iPhone não deixou compartilhar agora.');
  try {
    await navigator.share({ files: [arquivo] });
  } catch {
    /* a pessoa fechou a folha */
  }
}

/**
 * Carteira em tela cheia, fundo branco (como no QR, para quem confere ler bem), tela sempre acesa.
 * Acessível: o resto do app fica inerte, o foco vai para "Fechar" e volta ao botão de origem.
 */
export async function mostrarCarteira() {
  const c = await urlDaCarteira();
  if (!c) return false;
  const antes = document.activeElement;
  const tela = document.createElement('div');
  tela.className = 'qr-tela pdf-tela carteira-tela';
  tela.setAttribute('role', 'dialog');
  tela.setAttribute('aria-modal', 'true');
  tela.setAttribute('aria-label', NOME);
  montar(tela, html`
    <div class="linha topo-pdf">
      <button class="botao-redondo vidro tocavel" data-c="fechar" aria-label="Fechar">${ic('fechar')}</button>
      <div class="cresce forte" style="text-align:center" aria-hidden="true">${NOME}</div>
      <button class="botao-redondo vidro tocavel" data-c="compartilhar" aria-label="Compartilhar ou salvar">${ic('compartilhar')}</button>
    </div>
    ${c.pdf
      ? html`<div class="carteira-pdf-paginas" aria-busy="true"><div class="apoio carteira-carregando">Abrindo páginas…</div></div>`
      : html`<div class="carteira-imagem"><img src="${c.url}" alt="${ALT}"></div>`}`);
  let trava;
  let fechada = false;
  const controle = new AbortController();
  // O aviso para o leitor de tela (#anuncio) continua vivo: senão "Carteira guardada" nunca é lido.
  const fundo = [...document.body.children].filter((el) => el.id !== 'anuncio');
  fundo.forEach((el) => (el.inert = true));
  const soltarTrava = () => trava?.release?.()?.catch?.(() => {});
  const fechar = () => {
    if (fechada) return;
    fechada = true;
    controle.abort();
    fundo.forEach((el) => (el.inert = false));
    soltarTrava();
    tela.classList.add('saindo');
    setTimeout(() => tela.remove(), 260);
    if (antes?.isConnected) antes.focus({ preventScroll: true });
  };
  tela.addEventListener('click', (e) => {
    const acao = e.target.closest('[data-c]')?.dataset.c;
    if (acao === 'fechar') fechar();
    if (acao === 'compartilhar') compartilhar(c.blob, c.pdf);
  });
  tela.addEventListener('keydown', (e) => e.key === 'Escape' && fechar());
  document.body.append(tela);
  if (c.pdf) {
    const area = tela.querySelector('.carteira-pdf-paginas');
    renderizarPdfEmPaginas(c.blob, area, { sinal: controle.signal })
      .then((total) => {
        if (controle.signal.aborted) return;
        area.removeAttribute('aria-busy');
        area.querySelector('.carteira-carregando')?.remove();
        if (!total) throw new Error('PDF vazio');
      })
      .catch((erro) => {
        if (controle.signal.aborted) return;
        console.warn('[carteira] pdfjs falhou, usando iframe:', erro);
        area.removeAttribute('aria-busy');
        montar(area, html`<iframe src="${c.url}" title="${ALT}"></iframe>`);
      });
  }
  tela.querySelector('[data-c="fechar"]')?.focus({ preventScroll: true });
  vibrarLeve();
  try {
    trava = await navigator.wakeLock?.request('screen');
    if (fechada) soltarTrava(); // fechou antes de a trava chegar: não deixa a tela acesa à toa
  } catch {
    /* sem trava de tela */
  }
  return true;
}

// Três jeitos de trazer a carteira. Os <input> ficam na tela o tempo todo: o Safari pode descartar um solto.
const ORIGENS = [
  { id: 'camera', rotulo: 'Escanear com a câmera', icone: 'camera', accept: 'image/*', capture: 'environment' },
  { id: 'foto', rotulo: 'Escolher foto', icone: 'imagem', accept: 'image/*' },
  { id: 'arquivo', rotulo: 'Escolher arquivo', icone: 'relatorios', accept: 'image/*,application/pdf' },
];

export default async function carteira(tela, { voltar, acoes }) {
  let salvando = false;

  async function desenhar() {
    const c = await urlDaCarteira();
    return html`
      ${cabecalho({ titulo: NOME, sub: 'Fica só neste iPhone', acoes: botaoRedondo('voltar', 'Voltar', 'voltar') })}
      ${c
        ? html`<section class="cartao" aria-label="Carteira guardada">
            <div class="linha" style="margin-bottom:12px"><span class="selo verde">${ic('check')} ${c.pdf ? 'PDF guardado' : 'Carteira guardada'}</span></div>
            ${c.pdf
              ? html`<div class="carteira-pdf"><span class="carteira-mini desenhada" aria-hidden="true">${cru(carteirinha())}</span><span>PDF da carteira</span></div>
                <div class="apoio" style="margin-top:8px">Toque em “Mostrar em tela cheia” para ver todas as páginas (frente e verso).</div>`
              : html`<button class="carteira-miniatura tocavel" data-acao="mostrar" aria-label="Mostrar em tela cheia"><img src="${c.url}" alt="${ALT}"></button>`}
            <div class="pilha" style="gap:10px;margin-top:14px">
              <button class="botao largo tocavel" data-acao="mostrar">${ic('olho')} Mostrar em tela cheia</button>
              <button class="botao largo perigo tocavel" data-acao="apagar">${ic('sair')} Apagar carteira</button>
            </div>
          </section>
          <h2 class="rotulo" style="margin:4px 4px -4px">Trocar por outra</h2>`
        : html`<section class="cartao" aria-label="Como guardar">
            <div class="item" style="padding:0"><span class="icone">${ic('carteira')}</span><span class="cresce"><span class="titulo">Guarde sua carteira aqui</span><span class="apoio sub">Escaneie agora, ou escolha uma foto ou PDF que você já tem.</span></span></div>
          </section>`}
      <section class="cartao lista" aria-label="Escolher a carteira">
        ${ORIGENS.map((o) => html`
          <button class="item tocavel" data-acao="escolher" data-origem="${o.id}" ${salvando ? 'disabled' : ''}>
            <span class="icone">${ic(o.icone)}</span><span class="cresce titulo">${o.rotulo}</span><span class="seta">${ic('seta')}</span>
          </button>`)}
      </section>
      ${notaRodape('Para o scanner do iPhone, que recorta e endireita sozinho: no app Arquivos, toque em ⋯ › Digitalizar Documentos, salve e use “Escolher arquivo”.')}
      ${notaRodape('A carteira não sai do iPhone: o app não envia para a Ufac, para o Worker nem para ninguém. “Sair da conta” apaga.')}`;
  }

  montar(tela, html`<div class="pilha entra">${await desenhar()}</div>
    <div class="entradas-carteira" aria-hidden="true">${ORIGENS.map((o) => html`<input type="file" tabindex="-1" data-origem="${o.id}" accept="${o.accept}" ${o.capture ? html`capture="${o.capture}"` : ''}>`)}</div>`);
  const pilha = tela.querySelector('.pilha');
  const redesenhar = async () => remontar(pilha, await desenhar());

  for (const entrada of tela.querySelectorAll('.entradas-carteira input')) {
    entrada.addEventListener('change', async () => {
      const arquivo = entrada.files?.[0];
      entrada.value = ''; // a mesma escolha de novo volta a disparar o change
      if (!arquivo) return;
      const origem = entrada.dataset.origem;
      salvando = true;
      await redesenhar();
      try {
        await guardarCarteira(arquivo);
        vibrarLeve();
        avisar('Carteira guardada neste iPhone', { ok: true });
      } catch (e) {
        avisar(e instanceof ErroCarteira ? e.message : 'Não consegui guardar a carteira agora. Tente de novo.');
      } finally {
        salvando = false;
        await redesenhar();
        // O botão desabilitado durante a gravação perdeu o foco: devolve ao mesmo lugar.
        tela.querySelector(`[data-acao="escolher"][data-origem="${origem}"]`)?.focus({ preventScroll: true });
      }
    });
  }

  acoes.voltar = voltar;
  // Dentro do toque: o Safari só abre a câmera ou o seletor a partir de um toque da pessoa.
  acoes.escolher = (el) => tela.querySelector(`.entradas-carteira input[data-origem="${el.dataset.origem}"]`)?.click();
  acoes.mostrar = () => mostrarCarteira();
  acoes.apagar = async () => {
    const ok = await confirmar({ titulo: 'Apagar a carteira?', texto: 'Ela sai deste iPhone. Dá para guardar de novo quando quiser.', sim: 'Apagar', perigo: true });
    if (!ok) return;
    await apagarCarteira();
    avisar('Carteira apagada', { ok: true });
    await redesenhar();
  };
}
