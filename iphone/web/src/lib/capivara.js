// Capivara mascote da Início: estados e física, sem DOM (o desenho fica em ui/capivara.js).
// Versão 16-bit do Arthur (issue #64), feita a partir da primeira, do Matheus (#58).
//
// Coordenadas em px da tela: x é o meio da capivara e y é onde ficam as patas.
// O poleiro é a borda de cima do cartão de identificação.
const GRAVIDADE = 1800; // px/s²
const QUEDA_PARAQUEDAS = 70; // px/s
const ANDAR = 22; // px/s
const SONO = 30; // s sem ninguém mexer até dormir
const CHANCE_ANDAR = 0.12; // por segundo
const CHANCE_TRUQUE = 0.06; // por segundo: uma graça a cada ~15 s parada
const CHANCE_VIRAR = 0.15; // por segundo
const CHANCE_ACORDAR = 0.02; // por segundo, depois de dormir um tempo
const VELOCIDADE_MAX = 2500; // px/s
const PAREDE = 28; // distância mínima da beira da tela
const TETO = 40;
const ALTURA_PARAQUEDAS = 70; // abre se estiver caindo mais alto que isso
const TONTURA = 3; // s
const TOQUES_PARA_TONTA = 4; // em 1,5 s
const VIRADAS_PARA_TONTA = 4;
const VELOCIDADE_VIRADA = 300; // px/s
const IRRITACAO_BRAVA = 8;
const IRRITACAO_TOQUE = 1;
const IRRITACAO_SACUDIDA = 2.5;
const BRAVA = 4; // s
const PULO_MORTAL = 560; // px/s
const IMPULSO_MORTAL = 0.12; // s agachada antes de pular
const JETPACK_SUBIDA = 220; // px/s
export const JETPACK_IGNICAO = 0.4; // s com o motor engasgando
export const DURACAO = { feliz: 1.33, acordando: 0.9, caixa: 3.7, danca: 3.2, bocejo: 1.8, baralho: 3.75, nyan: 6, paciencia: 5 };
export const DISCO_DESCE = 1.2; // s
const DISCO_FORA = -10; // y do disco antes de aparecer

// Modos em que ela não está apoiada no cartão.
const NO_AR = new Set(['arrastada', 'voando', 'paraquedas', 'jetpack', 'abduzida']);
// As secretas que saem de cima do cartão: quem diz o que aparece na tela é a função cena().
const CENAS = new Set(['nyan', 'comecome', 'paciencia', 'setas']);
// Modos em que o toque não faz nada (o disco chegando, o mortal no meio).
const SURDA = new Set([...NO_AR, ...CENAS, 'ovni', 'mortal']);

// O que ela faz sozinha, com o peso do sorteio (as secretas são as mais raras).
export const SECRETAS = ['nyan', 'comecome', 'paciencia', 'setas'];
// OVNI e caixa também são surpresa, embora não saiam de cima do cartão.
const SURPRESAS = new Set([...SECRETAS, 'ovni', 'caixa']);
const TRUQUES = [
  ['caixa', 6], ['danca', 6], ['coracao', 6], ['bocejo', 6], ['baralho', 6], ['mortal', 4], ['ovni', 2],
  ...SECRETAS.map((nome) => [nome, 1]),
];

const limitar = (v, min, max) => Math.max(min, Math.min(max, v));

export function escolherTruque(sorte = Math.random, secretas = true) {
  const lista = secretas ? TRUQUES : TRUQUES.filter(([nome]) => !SURPRESAS.has(nome));
  let r = sorte() * lista.reduce((soma, [, peso]) => soma + peso, 0);
  for (const [nome, peso] of lista) {
    if (r < peso) return nome;
    r -= peso;
  }
  return lista[0][0];
}

// secretas: false na demonstração do site, que só avisa que elas existem.
export function criar({ poleiro, largura, altura, calma = false, secretas = true }) {
  return {
    modo: 'parada', t: 0, relogio: 0, ocioso: 0,
    x: poleiro.x, y: poleiro.y, vx: 0, vy: 0, dir: 1,
    poleiro: { ...poleiro }, largura, altura, calma, secretas,
    alvoX: null, pegada: null, viradas: 0, toques: [],
    tontura: 0, irritacao: 0, brava: 0, ovni: null, comemora: false, coracao: false,
  };
}

function mudar(c, modo) {
  c.modo = modo;
  c.t = 0;
}

const teto = (c) => Math.min(TETO, c.poleiro.y - 100); // com a página rolada, o cartão sai por cima

// Volta para cima do cartão antes de começar uma animação de chão.
function apoiar(c) {
  c.x = limitar(c.x, c.poleiro.min, c.poleiro.max);
  c.y = c.poleiro.y;
  c.vx = 0;
  c.vy = 0;
  c.ovni = null;
  c.comemora = false;
}

// Pulo no próprio lugar. Devolve true quando está no chão.
function pular(c, dt) {
  if (c.y >= c.poleiro.y && c.vy >= 0) return true;
  c.vy += GRAVIDADE * dt;
  c.y += c.vy * dt;
  if (c.y < c.poleiro.y) return false;
  c.y = c.poleiro.y;
  c.vy = 0;
  return true;
}

function pousar(c, comemora = false) {
  apoiar(c);
  c.comemora = comemora;
  mudar(c, 'pousando');
}

// Começa uma animação agora (no sorteio, no toque ou pelos botões da página).
function fazer(c, nome) {
  apoiar(c);
  c.tontura = 0;
  switch (nome) {
    case 'feliz':
    case 'coracao':
      c.coracao = nome === 'coracao';
      c.vy = -220;
      mudar(c, 'feliz');
      break;
    case 'tonta':
      c.tontura = TONTURA;
      mudar(c, 'tonta');
      break;
    case 'brava':
      c.brava = BRAVA;
      mudar(c, 'brava');
      break;
    case 'andando':
      // Para o lado onde há mais espaço.
      c.alvoX = c.x - c.poleiro.min > c.poleiro.max - c.x ? c.poleiro.min + 4 : c.poleiro.max - 4;
      mudar(c, 'andando');
      break;
    case 'ovni':
      c.ovni = { x: c.x, y: DISCO_FORA, vx: 0, sumiu: false };
      mudar(c, 'ovni');
      break;
    case 'paraquedas':
      // Um salto alto: na descida o paraquedas abre sozinho.
      c.vy = -Math.sqrt(2 * GRAVIDADE * limitar(c.poleiro.y - TETO, 120, 220));
      mudar(c, 'voando');
      break;
    default: // caixa, danca, bocejo, mortal, dormindo, parada
      mudar(c, nome);
  }
  return c;
}

// Pedido de fora: conta como interação.
export function pedir(c, nome) {
  c.ocioso = 0;
  return fazer(c, nome);
}

// Devolve true se ela ficou (ou já estava) brava.
function irritar(c, quanto) {
  if (c.modo === 'brava') { c.brava = Math.min(BRAVA + 2, c.brava + 0.5); return true; }
  c.irritacao += quanto;
  if (c.irritacao < IRRITACAO_BRAVA || SURDA.has(c.modo)) return false;
  fazer(c, 'brava');
  return true;
}

// ---------- Cenas secretas ----------
// Cada item: { anim, t, x, y, dir, alfa }, com x no meio do quadro e y nas patas, na ordem de desenhar.
const FORA = 45; // px além da beira da tela em que ela já não aparece

// Anda [s] px a partir do lugar dela; quem sai por um lado da tela entra pelo outro.
function emVolta(c, s) {
  const volta = c.largura + FORA * 2;
  return ((((c.x + s + FORA) % volta) + volta) % volta) - FORA;
}

const VOO = 4.7; // s voando, entre o impulso e a descida
const LADRILHO = 8; // px entre os pedaços do arco-íris
const ESTRELAS = 14;

// Homenagem ao Nyan Cat: decola e dá a volta na tela balançando, com o arco-íris saindo dela e estrelas estourando.
function cenaNyan(c) {
  const volta = c.largura + FORA * 2;
  const fim = DURACAO.nyan;
  // Velocidade constante, só com um embalo na saída e um freio na chegada (15% do voo cada).
  const f = limitar((c.t - 0.5) / VOO, 0, 1);
  const k = 0.15;
  const feito = (f < k ? (f * f) / (2 * k) : f > 1 - k ? 1 - k - (1 - f) ** 2 / (2 * k) : f - k / 2) / (1 - k);
  const s = feito * volta * Math.round(limitar(1000 / volta, 1, 3));
  const alto = limitar(Math.min((c.t - 0.5) / 0.5, (fim - c.t) / 0.5), 0, 1);
  const passo = Math.floor(c.t * 8);
  const y = c.y - 26 * alto * alto * (3 - 2 * alto) - (alto > 0 ? (passo % 2) * 2 : 0);
  const itens = [];
  if (c.t > 0.5 && c.t < fim - 0.3) {
    for (let i = 0; i < ESTRELAS; i++) {
      const fase = c.t * 1.1 + acaso(i, 3);
      const n = i * 17 + Math.floor(fase);
      const t = fase % 1;
      itens.push({ anim: 'estrelaNyan', t, x: acaso(n, 1) * c.largura - c.dir * t * 40, y: c.y - 14 + (acaso(n, 2) - 0.5) * 150, dir: c.dir, alfa: 1 });
    }
  }
  // O arco-íris sai fino, abre atrás dela e se recolhe na chegada.
  const rastro = 0.8 * volta * limitar((fim - c.t) / 0.8, 0, 1);
  for (let i = Math.ceil(Math.max(0, s - rastro) / LADRILHO); i * LADRILHO < s - 26; i++) {
    const longe = s - i * LADRILHO;
    const anim = longe < 44 ? 'arco1' : longe < 64 ? 'arco2' : 'arco3';
    itens.push({ anim, t: 0, x: emVolta(c, c.dir * i * LADRILHO), y: y - 4 + ((Math.floor(i / 2) + passo) % 2) * 2, dir: c.dir, alfa: 1 });
  }
  itens.push({ anim: c.t < 0.5 ? 'agachada' : 'nyan', t: c.t, x: emVolta(c, c.dir * s), y, dir: c.dir, alfa: 1 });
  return itens;
}

// Dá uma volta na tela comendo as bolinhas; a grande fica por último.
const velocidadeComeCome = (c) => Math.max(130, c.largura / 4);
function cenaComeCome(c) {
  const volta = c.largura + FORA * 2;
  const s = c.t * velocidadeComeCome(c);
  const itens = [];
  const bolinha = (longe, anim) => {
    if (longe > s + 20) itens.push({ anim, t: 0, x: emVolta(c, c.dir * longe), y: c.y + 6, dir: 1, alfa: 1 });
  };
  for (let longe = 44; longe < volta - 34; longe += 24) bolinha(longe, 'bolinha');
  if (s > 70) bolinha(volta - 12, 'bolinhaGrande');
  itens.push({ anim: 'comecome', t: c.t, x: emVolta(c, c.dir * Math.min(s, volta)), y: c.y + 8, dir: c.dir, alfa: 1 });
  return itens;
}

// Figurinhas dela quicando e deixando rastro, como as cartas no fim da paciência.
function cenaPaciencia(c) {
  const lado = c.x > c.largura / 2 ? -1 : 1; // a maioria vai para o lado mais longo
  const alto = limitar(c.poleiro.y - 40, 50, 130);
  const alfa = limitar((DURACAO.paciencia - c.t) / 0.5, 0, 1);
  const itens = [];
  [[1, 1], [1.45, 0.75], [-0.9, 0.9], [0.8, 1.05]].forEach(([rapidez, forca], k) => {
    const vx = lado * rapidez * Math.max(95, c.largura / 4);
    let x = c.x;
    let y = c.poleiro.y;
    let vy = -Math.sqrt(2 * 1100 * alto * forca);
    let falta = c.t - k * 0.55;
    while (falta > 0 && x > -FORA && x < c.largura + FORA) {
      const dt = Math.min(0.045, falta);
      falta -= dt;
      vy += 1100 * dt;
      x += vx * dt;
      y += vy * dt;
      if (y > c.poleiro.y) { y = c.poleiro.y; vy = -Math.abs(vy) * 0.85; }
      itens.push({ anim: 'paciencia', t: 0, x, y, dir: Math.sign(vx), alfa });
    }
  });
  return itens;
}

// O código das setas (cima, cima, baixo, baixo, esquerda, direita, esquerda, direita) chama uma manada.
const SETAS = ['cima', 'cima', 'baixo', 'baixo', 'esquerda', 'direita', 'esquerda', 'direita'];
const MANADA = 26;
const FIM_SETAS = 6.5; // s
const acaso = (i, n) => { const v = Math.sin(i * 12.9 + n * 78.2) * 43758.5; return v - Math.floor(v); };
function cenaSetas(c) {
  const itens = [];
  for (let i = 0; i < MANADA; i++) {
    const s = (c.t - 2 - (i / MANADA) * 1.6) * ((c.largura + FORA * 2) / 2.4) * (0.87 + 0.3 * acaso(i, 1));
    if (s <= 0 || s >= c.largura + FORA * 2) continue;
    const anim = i % 3 === 0 ? 'andando' : 'clone' + (1 + (i % 5));
    const fundo = acaso(i, 2) * 16;
    itens.push({ anim, t: c.t * 1.6 + i, x: c.dir > 0 ? s - FORA : c.largura + FORA - s, y: c.y - fundo, dir: c.dir, alfa: 1 });
  }
  itens.sort((a, b) => a.y - b.y); // as de trás primeiro
  itens.push({ anim: 'parada', t: c.t, x: c.x, y: c.y, dir: c.dir, alfa: 1 });
  const alfa = limitar((2.3 - c.t) / 0.3, 0, 1);
  const meio = limitar(c.x, 96, c.largura - 96);
  SETAS.forEach((anim, i) => {
    if (alfa > 0 && c.t > 0.2 + i * 0.18) itens.push({ anim, t: 0, x: meio + (i - 3.5) * 22, y: c.y - 44, dir: 1, alfa });
  });
  return itens;
}

// O que desenhar agora numa cena secreta; null fora delas.
export function cena(c) {
  switch (c.modo) {
    case 'nyan': return cenaNyan(c);
    case 'comecome': return cenaComeCome(c);
    case 'paciencia': return cenaPaciencia(c);
    case 'setas': return cenaSetas(c);
    default: return null;
  }
}

// Volta do alto, já de paraquedas, em cima do cartão.
function voltarDoAlto(c) {
  c.ovni = null;
  c.x = limitar(c.x, c.poleiro.min, c.poleiro.max);
  c.y = Math.min(-10, c.poleiro.y - 150);
  c.vx = 0;
  c.vy = QUEDA_PARAQUEDAS;
  mudar(c, 'paraquedas');
}

const discoAlto = (c) => Math.max(34, c.poleiro.y - 90);

export function passo(c, dt, sorte = Math.random) {
  c.t += dt;
  c.relogio += dt;
  if (c.modo !== 'arrastada' && c.modo !== 'dormindo') c.ocioso += dt;
  if (c.modo !== 'brava') c.irritacao = Math.max(0, c.irritacao - 0.5 * dt);

  switch (c.modo) {
    case 'parada': {
      if (c.calma) break; // movimento reduzido: nada acontece sozinho
      if (c.ocioso >= SONO) { mudar(c, 'dormindo'); break; }
      // Um sorteio só por quadro: andar, fazer uma graça ou olhar para o outro lado.
      const r = sorte() / dt;
      if (r < CHANCE_ANDAR) {
        c.alvoX = c.poleiro.min + sorte() * (c.poleiro.max - c.poleiro.min);
        mudar(c, 'andando');
      } else if (r < CHANCE_ANDAR + CHANCE_TRUQUE) fazer(c, escolherTruque(sorte, c.secretas));
      else if (r < CHANCE_ANDAR + CHANCE_TRUQUE + CHANCE_VIRAR) c.dir = -c.dir;
      break;
    }

    case 'andando': {
      const falta = c.alvoX - c.x;
      if (Math.abs(falta) < 0.5) { mudar(c, 'parada'); break; }
      c.dir = Math.sign(falta);
      c.x += c.dir * Math.min(Math.abs(falta), ANDAR * dt);
      break;
    }

    case 'caixa':
    case 'danca':
    case 'bocejo':
    case 'baralho':
      if (c.t >= DURACAO[c.modo]) mudar(c, 'parada');
      break;

    case 'mortal':
      if (c.t < IMPULSO_MORTAL) break;
      if (c.t - dt < IMPULSO_MORTAL) c.vy = -PULO_MORTAL;
      if (pular(c, dt)) pousar(c, true);
      break;

    case 'brava':
      c.brava -= dt;
      if (c.brava <= 0) { c.brava = 0; c.irritacao = 0; mudar(c, 'parada'); }
      break;

    case 'dormindo':
      if (c.t > 45 && !c.calma && sorte() < CHANCE_ACORDAR * dt) { c.ocioso = 0; mudar(c, 'parada'); }
      break;

    case 'acordando':
    case 'feliz':
      if (pular(c, dt) && c.t >= DURACAO[c.modo]) mudar(c, 'parada');
      break;

    case 'tonta':
      c.tontura -= dt;
      if (c.tontura <= 0) { c.tontura = 0; mudar(c, 'parada'); }
      break;

    case 'ovni': {
      // O disco desce até em cima dela, acende o feixe e um instante depois ela começa a subir.
      const f = Math.min(1, c.t / DISCO_DESCE);
      c.ovni.y = DISCO_FORA + (discoAlto(c) - DISCO_FORA) * (1 - (1 - f) ** 2);
      if (c.t >= DISCO_DESCE + 0.5) mudar(c, 'abduzida');
      break;
    }

    case 'abduzida': {
      const o = c.ovni;
      if (!o.sumiu) {
        c.y -= 70 * dt;
        c.x = o.x + Math.sin(c.t * 4) * 4;
        if (c.y <= o.y - 8) { o.sumiu = true; o.vx = (o.x < c.largura / 2 ? 1 : -1) * 260; c.t = 0; }
        break;
      }
      o.x += o.vx * dt;
      o.y -= 60 * dt;
      if (c.t >= 1.4) voltarDoAlto(c);
      break;
    }

    case 'nyan':
      if (c.t >= DURACAO.nyan) pousar(c);
      break;

    case 'comecome':
      if (c.t * velocidadeComeCome(c) >= c.largura + FORA * 2) fazer(c, 'feliz');
      break;

    case 'paciencia':
      if (c.t >= DURACAO.paciencia) voltarDoAlto(c);
      break;

    case 'setas':
      if (c.t >= FIM_SETAS) fazer(c, 'feliz');
      break;

    case 'voando':
    case 'paraquedas': {
      const antes = c.y;
      if (c.modo === 'voando') {
        c.vy += GRAVIDADE * dt;
      } else {
        c.vy += (QUEDA_PARAQUEDAS - c.vy) * Math.min(1, 8 * dt);
        // Plana até ficar em cima do cartão, a tempo de pousar nele.
        const resta = Math.max(0.4, (c.poleiro.y - c.y) / QUEDA_PARAQUEDAS);
        const alvo = limitar(c.x, c.poleiro.min, c.poleiro.max);
        c.vx = limitar(((alvo - c.x) / resta) * 2, -320, 320) + Math.sin(c.t * 3) * 12;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < PAREDE) { c.x = PAREDE; c.vx = Math.abs(c.vx) * 0.6; }
      if (c.x > c.largura - PAREDE) { c.x = c.largura - PAREDE; c.vx = -Math.abs(c.vx) * 0.6; }
      if (c.vy < 0 && c.y < teto(c)) { c.y = teto(c); c.vy = -c.vy * 0.5; }
      if (c.modo === 'voando' && c.vy > 0 && c.y < c.poleiro.y - ALTURA_PARAQUEDAS) {
        c.vy *= 0.3; // o tranco de abrir
        mudar(c, 'paraquedas');
      }
      const sobreOCartao = c.x > c.poleiro.min - 24 && c.x < c.poleiro.max + 24;
      if (c.vy > 0 && antes <= c.poleiro.y && c.y >= c.poleiro.y && sobreOCartao) pousar(c);
      // Errou o cartão (caiu ao lado dele, ou a página rolou): volta de jetpack.
      else if (c.y > c.poleiro.y + 60) ligarJetpack(c);
      break;
    }

    case 'jetpack': {
      if (c.t < JETPACK_IGNICAO) break;
      const falta = c.alvoX - c.x;
      // Sobe até passar um pouco do cartão e espera ali até ficar em cima dele.
      const alto = c.y <= c.poleiro.y - 35;
      c.vy += ((alto ? 0 : -JETPACK_SUBIDA) - c.vy) * Math.min(1, (alto ? 12 : 5) * dt);
      c.vx = limitar(falta * 2.5, -160, 160);
      if (Math.abs(c.vx) > 20) c.dir = Math.sign(c.vx);
      c.x = limitar(c.x + c.vx * dt, PAREDE, c.largura - PAREDE);
      c.y += c.vy * dt;
      if (alto && Math.abs(falta) < 20) mudar(c, 'voando');
      break;
    }

    case 'pousando':
      if (c.t < (c.comemora && !c.tontura ? 0.75 : 0.35)) break;
      c.comemora = false;
      mudar(c, c.tontura > 0 ? 'tonta' : 'parada');
      break;
  }
  return c;
}

function ligarJetpack(c) {
  c.alvoX = limitar(c.x, c.poleiro.min, c.poleiro.max);
  c.vx = 0;
  c.vy = 0;
  mudar(c, 'jetpack');
}

export function tocar(c, sorte = Math.random) {
  c.ocioso = 0;
  if (SURDA.has(c.modo)) return c;
  c.toques = [...c.toques.filter((t) => c.relogio - t < 1.5), c.relogio];
  if (irritar(c, IRRITACAO_TOQUE) || c.modo === 'tonta') return c;
  if (c.modo === 'dormindo' || c.modo === 'caixa') {
    apoiar(c);
    c.vy = -160;
    mudar(c, 'acordando');
  } else if (c.toques.length >= TOQUES_PARA_TONTA) {
    c.toques = [];
    fazer(c, 'tonta');
  } else {
    // Quase sempre o coração; de vez em quando, uma das secretas.
    const r = sorte();
    if (r < 0.95 || c.calma || !c.secretas) fazer(c, r < 0.6 ? 'coracao' : r < 0.8 ? 'mortal' : 'danca');
    else fazer(c, SECRETAS[Math.min(3, Math.floor((r - 0.95) * 80))]);
  }
  return c;
}

export function agarrar(c, px, py) {
  c.pegada = { dx: c.x - px, dy: c.y - py, t: 0, x: c.x, y: c.y };
  c.ovni = null;
  c.vx = 0;
  c.vy = 0;
  c.viradas = 0;
  c.sentido = 0;
  c.ocioso = 0;
  mudar(c, 'arrastada');
  return c;
}

// dt: segundos desde o último movimento do dedo.
export function mover(c, px, py, dt) {
  if (c.modo !== 'arrastada') return c;
  const p = c.pegada;
  c.x = px + p.dx;
  c.y = py + p.dy;
  p.t += dt;
  if (p.t < 0.008) return c; // movimentos colados demais dariam velocidade falsa
  const vx = (c.x - p.x) / p.t;
  const vy = (c.y - p.y) / p.t;
  Object.assign(p, { t: 0, x: c.x, y: c.y });
  if (Math.abs(vx) > VELOCIDADE_VIRADA) {
    const sentido = Math.sign(vx);
    if (c.sentido && sentido !== c.sentido) { c.viradas += 1; c.vx = vx; }
    c.sentido = sentido;
    c.dir = sentido;
  }
  c.vx = (c.vx + vx) / 2;
  c.vy = (c.vy + vy) / 2;
  return c;
}

// parado: o dedo ficou quieto antes de soltar, então ela só cai.
export function soltar(c, parado = false) {
  if (c.modo !== 'arrastada') return c;
  if (c.viradas >= VIRADAS_PARA_TONTA) c.tontura = TONTURA;
  c.pegada = null;
  c.ocioso = 0;
  const v = parado ? 0 : Math.hypot(c.vx, c.vy);
  const corte = v > VELOCIDADE_MAX ? VELOCIDADE_MAX / v : v ? 1 : 0;
  c.vx *= corte;
  c.vy *= corte;
  if (c.y > c.poleiro.y + 4) ligarJetpack(c);
  else mudar(c, 'voando');
  return c;
}

export function sacudir(c) {
  c.ocioso = 0;
  if (irritar(c, IRRITACAO_SACUDIDA)) return c;
  if (SURDA.has(c.modo)) c.tontura = TONTURA; // fica tonta quando pousar
  else fazer(c, 'tonta');
  return c;
}

// O cartão mudou de lugar (rolagem, giro da tela): leva junto quem está em cima dele.
export function ajustar(c, poleiro, largura, altura) {
  const dy = poleiro.y - c.poleiro.y;
  c.poleiro = { ...poleiro };
  c.largura = largura;
  c.altura = altura;
  if (c.alvoX != null) c.alvoX = limitar(c.alvoX, poleiro.min, poleiro.max);
  if (NO_AR.has(c.modo)) return c;
  c.y += dy;
  c.x = limitar(c.x, poleiro.min, poleiro.max);
  if (c.ovni) c.ovni.x = c.x;
  return c;
}

// Sacudida do celular: três trancos fortes (mudança brusca da aceleração, em m/s²) em menos de 0,8 s.
export function criarDetectorSacudida({ tranco = 20, vezes = 3, janela = 0.8 } = {}) {
  let anterior = null;
  let trancos = [];
  return (a, tempo) => {
    const atual = { x: a.x ?? 0, y: a.y ?? 0, z: a.z ?? 0 };
    const salto = anterior ? Math.hypot(atual.x - anterior.x, atual.y - anterior.y, atual.z - anterior.z) : 0;
    anterior = atual;
    if (salto > tranco) trancos.push(tempo);
    trancos = trancos.filter((t) => tempo - t < janela);
    if (trancos.length < vezes) return false;
    trancos = [];
    return true;
  };
}
