// Página de teste da capivara: a Início com dados fictícios, sem login e sem falar com a Ufac.
import '../css/tokens.css';
import '../css/vidro.css';
import '../css/app.css';
import { botaoRedondo, cabecalho, html, ic, montar } from '../ui/componentes.js';
import { montarCapivara } from '../ui/capivara.js';
import { pedir } from '../lib/capivara.js';
import { formatarData } from '../lib/dominio/formatos.js';

const app = document.getElementById('app');
const tela = document.createElement('main');
tela.className = 'tela com-capivara';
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
      • <b>Toque</b> nela: coração, mortal ou dança (e, raramente, uma secreta).<br>
      • <b>Quatro toques</b> seguidos: fica tonta. Se insistir, fica brava.<br>
      • <b>Arraste para cima</b> e solte: volta de paraquedas. <b>Solte abaixo do cartão</b>: volta de jetpack.<br>
      • <b>Balance</b> enquanto segura, ou <b>sacuda o celular</b>: fica tonta.<br>
      • <b>Deixe quieta</b> por 30 segundos: dorme.
    </div>
    <div class="campo" style="margin-top:12px"><label for="nome">Nome da capivara</label><input id="nome" type="text" maxlength="16" autocomplete="off" placeholder="Sem nome"></div>
    <h3 class="rotulo" style="margin:14px 0 8px">Ver uma animação agora</h3>
    <div class="grade-truques">
      ${[['feliz', 'Feliz'], ['coracao', 'Coração'], ['tonta', 'Tonta'], ['brava', 'Brava'], ['andando', 'Andar'], ['dormindo', 'Dormir'], ['caixa', 'Caixa'], ['danca', 'Dança'], ['bocejo', 'Bocejo'], ['baralho', 'Baralho'], ['mortal', 'Mortal'], ['ovni', 'OVNI'], ['paraquedas', 'Paraquedas'], ['speedrun', 'Speedrun'], ['comecome', 'Come-come'], ['paciencia', 'Paciência'], ['setas', 'Setas']]
        .map(([id, rotulo]) => html`<button class="botao contorno tocavel" data-truque="${id}">${rotulo}</button>`)}
    </div>
    <div class="par-botoes" style="margin-top:12px">
      <button class="botao contorno tocavel" id="tema">${ic('engrenagem')} Trocar tema</button>
    </div>
  </section>
  <div class="nota-rodape">Página de teste do MaisUfac: não vai para o app publicado.</div>
</div>`);

document.getElementById('tema').addEventListener('click', () => {
  const r = document.documentElement;
  r.dataset.tema = r.dataset.tema === 'escuro' ? 'claro' : 'escuro';
});

let capivara;
const por = (nome) => {
  capivara?.();
  capivara = montarCapivara(tela, () => tela.querySelector('.cartao-identificacao'), { nome });
};
por('');
document.getElementById('nome').addEventListener('change', (e) => por(e.target.value));

tela.addEventListener('click', (e) => {
  const botao = e.target.closest('[data-truque]');
  const c = capivara.estado();
  if (!botao || !c) return;
  tela.scrollTo({ top: 0, behavior: 'smooth' });
  pedir(c, botao.dataset.truque);
});
