// Página de teste da capivara: a Início com dados fictícios, sem login e sem falar com a Ufac.
import '../css/tokens.css';
import '../css/vidro.css';
import '../css/app.css';
import { botaoRedondo, cabecalho, html, ic, montar } from '../ui/componentes.js';
import { montarCapivara } from '../ui/capivara.js';
import { fazerTruque, tocar } from '../lib/capivara.js';
import { formatarData } from '../lib/dominio/formatos.js';

const app = document.getElementById('app');
const tela = document.createElement('main');
tela.className = 'tela';
app.append(tela);

montar(tela, html`<div class="pilha">
  ${cabecalho({
    sobre: formatarData(new Date()),
    titulo: 'Olá, Ana',
    compartilhar: false,
    acoes: html`${botaoRedondo('sino', 'Avisos', 'nada')}${botaoRedondo('menu', 'Menu', 'nada')}`,
  })}
  <section class="cartao cartao-identificacao" aria-label="Identificação">
    <div class="linha">
      <span class="avatar">AE</span>
      <div class="cresce"><div class="titulo-item">Ana Exemplo da Silva</div><div class="apoio">Bacharelado em Direito · Ufac</div></div>
    </div>
    <div class="grade3">
      <div><div class="rotulo">Matrícula</div><div class="valor">20250000000</div></div>
      <div><div class="rotulo">Período</div><div class="valor">3º</div></div>
      <div><div class="rotulo">Semestre</div><div class="valor">2º / 2026</div></div>
    </div>
  </section>
  <section class="cartao tingido" aria-label="Saldo no RU">
    <h2 class="rotulo">Saldo no RU</h2>
    <div class="saldo"><span class="moeda">R$</span> 12,00</div>
    <div class="apoio">Dados fictícios, só para testar a capivara</div>
    <div class="par-botoes"><button class="botao acento tocavel">${ic('qr')} Mostrar QR</button><button class="botao contorno tocavel">${ic('mais')} Recarregar</button></div>
  </section>
  <section class="cartao">
    <h2 class="titulo-cartao" style="margin-top:0">Teste da capivara</h2>
    <div class="apoio" style="line-height:1.55">
      • <b>Toque</b> nela: fica feliz (ou acorda, se estiver dormindo).<br>
      • <b>Vários toques</b> seguidos: fica tonta.<br>
      • <b>Arraste</b> e solte com força para cima: ela voa e volta de paraquedas.<br>
      • <b>Balance</b> de um lado para o outro enquanto segura: fica tonta.<br>
      • <b>Sacuda o celular</b> (o iPhone pede licença no primeiro toque nela).<br>
      • <b>Deixe quieta</b> uns 30 segundos: ela cochila. Às vezes sai andando pela borda.
    </div>
    <div class="apoio" style="line-height:1.55;margin-top:8px">
      Parada, ela também faz sozinha, em sorteio: se esconde na caixa, é abduzida por um OVNI, dança em dois pés, solta um coração, boceja ou dá um mortal. Se você encher o saco (muitos toques ou sacudidas), ela fica brava.
    </div>
    <h3 class="rotulo" style="margin:14px 0 8px">Ver uma animação agora</h3>
    <div class="grade-truques">
      ${[['caixa', 'Caixa'], ['ovni', 'OVNI'], ['danca', 'Dança'], ['coracao', 'Coração'], ['bocejo', 'Bocejo'], ['mortal', 'Mortal'], ['brava', 'Brava'], ['dormir', 'Dormir']]
        .map(([id, rotulo]) => html`<button class="botao contorno tocavel" data-truque="${id}">${rotulo}</button>`)}
    </div>
    <div class="par-botoes" style="margin-top:12px">
      <button class="botao contorno tocavel" id="tema">${ic('engrenagem')} Trocar tema</button>
    </div>
  </section>
  <div class="nota-rodape">Protótipo do MaisUfac para decidir se a capivara entra no app.</div>
</div>`);

document.getElementById('tema').addEventListener('click', () => {
  const r = document.documentElement;
  r.dataset.tema = r.dataset.tema === 'escuro' ? 'claro' : 'escuro';
});

const capivara = montarCapivara(tela, () => tela.querySelector('.cartao-identificacao'));

tela.addEventListener('click', (e) => {
  const botao = e.target.closest('[data-truque]');
  const c = capivara.estado();
  if (!botao || !c) return;
  const truque = botao.dataset.truque;
  tela.scrollTo({ top: 0, behavior: 'smooth' });
  if (truque === 'brava') for (let i = 0; i < 10; i++) tocar(c, () => 0);
  else if (truque === 'dormir') c.ocioso = 999;
  else fazerTruque(c, truque);
});
