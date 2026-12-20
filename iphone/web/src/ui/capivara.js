// Desenha a capivara mascote por cima da Início e liga os gestos (toque, arrastar, jogar, sacudir o celular).
// A lógica (estados e física) fica em lib/capivara.js e é testada lá.
import { agarrar, ajustarPoleiro, criarCapivara, criarDetectorSacudida, mover, passo, quadro, sacudir, soltar, tocar } from '../lib/capivara.js';
import { PALETA, SPRITES } from './capivaraSprites.js';
import { vibrarLeve } from './componentes.js';

const PX = 2; // tamanho de cada pixel do sprite, em px de tela
const LARG = 24 * PX;
const ALT = 18 * PX;
const ARRASTO_MIN = 6; // px até o toque virar arrasto

// Cache de cada sprite já pintado num canvas pequeno (pinta uma vez, carimba sempre).
const carimbos = new Map();
// Brava: as cores puxadas para o vermelho.
const avermelhar = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v, alvo) => Math.round(v * 0.55 + alvo * 0.45);
  return `rgb(${mix(n >> 16, 255)}, ${mix((n >> 8) & 255, 40)}, ${mix(n & 255, 30)})`;
};

function carimbo(nome, corZ, vermelha = false) {
  const chave = `${nome}|${corZ}|${vermelha}`;
  if (carimbos.has(chave)) return carimbos.get(chave);
  const linhas = SPRITES[nome];
  const tela = document.createElement('canvas');
  tela.width = linhas[0].length * PX;
  tela.height = linhas.length * PX;
  const g = tela.getContext('2d');
  linhas.forEach((linha, y) => [...linha].forEach((ch, x) => {
    if (ch === '.') return;
    const cor = ch === 'z' ? corZ : PALETA[ch];
    g.fillStyle = vermelha && 'ocsln'.includes(ch) ? avermelhar(cor) : cor;
    g.fillRect(x * PX, y * PX, PX, PX);
  }));
  carimbos.set(chave, tela);
  return tela;
}

/**
 * Põe a capivara sentada na borda de cima de `alvo()` (o cartão de identificação).
 * Devolve uma função que tira tudo. Para sozinha quando `raiz` sai da página.
 */
export function montarCapivara(raiz, alvo, { calma = matchMedia('(prefers-reduced-motion: reduce)').matches } = {}) {
  const palco = document.createElement('canvas');
  palco.className = 'capivara-palco';
  palco.setAttribute('aria-hidden', 'true');
  const alca = document.createElement('button');
  alca.className = 'capivara-alca';
  alca.type = 'button';
  alca.setAttribute('aria-label', 'Capivara do MaisUfac. Toque para brincar; arraste para jogar longe');
  document.body.append(palco, alca);

  const g = palco.getContext('2d');
  let largura = 0;
  let altura = 0;
  function medir() {
    const dpr = Math.min(3, devicePixelRatio || 1);
    largura = innerWidth;
    altura = innerHeight;
    palco.width = Math.round(largura * dpr);
    palco.height = Math.round(altura * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = false;
  }
  medir();

  function poleiroAgora() {
    const r = alvo()?.getBoundingClientRect();
    if (!r || !r.width) return null;
    return { x: r.right - 52, y: Math.round(r.top) + 1, min: r.left + 30, max: r.right - 30 };
  }

  let c = null;
  let parada = false;
  let ultimo = performance.now();
  let tempo = 0;
  let corZ = '#9AA6BA';
  let fumaca = []; // rastro do jetpack: { x, y, vida }

  // --- Gestos ---
  let toque = null; // { id, x0, y0, t, arrastando }
  alca.addEventListener('pointerdown', (e) => {
    if (!c) return;
    pedirSensorDeMovimento();
    try { alca.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
    toque = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t: performance.now(), arrastando: false };
    e.preventDefault();
  });
  alca.addEventListener('pointermove', (e) => {
    if (!toque || e.pointerId !== toque.id) return;
    const agora = performance.now();
    if (!toque.arrastando && Math.hypot(e.clientX - toque.x0, e.clientY - toque.y0) > ARRASTO_MIN) {
      toque.arrastando = true;
      agarrar(c, toque.x0, toque.y0);
      vibrarLeve();
    }
    if (toque.arrastando) mover(c, e.clientX, e.clientY, Math.max(1, agora - toque.t) / 1000);
    toque.t = agora;
  });
  const fim = (e) => {
    if (!toque || e.pointerId !== toque.id) return;
    if (toque.arrastando) soltar(c);
    else if (e.type === 'pointerup') { tocar(c); vibrarLeve(); }
    toque = null;
  };
  alca.addEventListener('pointerup', fim);
  alca.addEventListener('pointercancel', fim);
  // Teclado / leitor de tela: Enter ou espaço é um toque.
  alca.addEventListener('keydown', (e) => {
    if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tocar(c); }
  });

  // Sacudir o celular. No iPhone o Safari pede licença, e só dentro de um toque: pede no primeiro toque nela.
  const sacudiu = criarDetectorSacudida();
  let sensorPedido = false;
  const aoMexer = (e) => {
    const a = e.accelerationIncludingGravity;
    if (c && a && sacudiu(a, e.timeStamp / 1000)) { sacudir(c); vibrarLeve(); }
  };
  function pedirSensorDeMovimento() {
    if (sensorPedido || typeof DeviceMotionEvent === 'undefined') return;
    sensorPedido = true;
    const pedir = DeviceMotionEvent.requestPermission;
    if (typeof pedir === 'function') {
      pedir.call(DeviceMotionEvent).then((r) => r === 'granted' && addEventListener('devicemotion', aoMexer)).catch(() => {});
    } else {
      addEventListener('devicemotion', aoMexer);
    }
  }

  // --- Desenho ---
  function desenharSprite(nome, x, y, { dir = 1, giro = 0, escalaY = 1, pivoY = y, vermelha = false } = {}) {
    const img = carimbo(nome, corZ, vermelha);
    g.save();
    g.translate(Math.round(x), Math.round(pivoY));
    if (giro) g.rotate(giro);
    g.scale(dir, escalaY);
    g.drawImage(img, -img.width / 2, Math.round(y - pivoY) / escalaY - img.height);
    g.restore();
  }

  function desenharFumaca(q) {
    if (q.jetpack && q.ligado) {
      fumaca.push({ x: c.x - q.dir * 24 + (Math.random() - 0.5) * 6, y: c.y, vida: 1 });
    }
    g.fillStyle = corZ;
    fumaca = fumaca.filter((p) => (p.vida -= 0.03) > 0);
    for (const p of fumaca) {
      p.y += p.sobe ? -0.8 : 1.2; // vapor da raiva sobe; fumaça do jetpack desce
      p.x += (Math.random() - 0.5) * 0.8;
      g.globalAlpha = p.vida * 0.8;
      g.fillRect(Math.round(p.x), Math.round(p.y), PX, PX);
    }
    g.globalAlpha = 1;
  }

  function desenharOvni(q) {
    const { x, y } = q.ovni;
    const yy = y + Math.sin(tempo * 3) * 2;
    if (q.raio) {
      // Raio em degraus (pixelado), mais largo embaixo, piscando de leve.
      g.fillStyle = '#FFF3B0';
      g.globalAlpha = 0.4 + Math.sin(tempo * 20) * 0.06;
      const de = yy + 18;
      const ate = c.y + 2;
      for (let ly = de; ly < ate; ly += PX * 2) {
        const f = (ly - de) / Math.max(1, ate - de);
        const meia = Math.round((10 + f * 16) / PX) * PX;
        g.fillRect(Math.round(x - meia), Math.round(ly), meia * 2, PX * 2);
      }
      g.globalAlpha = 1;
    }
    desenharSprite('ovni', x, yy + 18);
  }

  function desenhar() {
    g.clearRect(0, 0, largura, altura);
    if (!c) return;
    const q = quadro(c, tempo);
    const segura = c.modo === 'arrastada';
    // Arrastada, gira pelo cangote (ela fica pendurada); nos outros, pelas patas.
    // No mortal, gira pelo meio do corpo.
    const y = c.y + q.deslocY;
    const pivoY = segura ? y - ALT + 6 : c.modo === 'mortal' ? y - ALT / 2 : y;
    if (q.ovni) desenharOvni(q);
    if (q.paraquedas) desenharSprite('paraquedas', c.x, c.y - ALT - 2, { giro: q.inclinacao, pivoY: c.y });
    desenharFumaca(q);
    if (!q.oculta) desenharSprite(q.sprite, c.x, y, { dir: q.dir, giro: q.inclinacao, escalaY: q.escalaY, pivoY, vermelha: q.vermelha });
    if (q.caixa) desenharSprite('caixa', c.x, c.y + q.caixaY + 2);
    if (q.jetpack) {
      // Preso na traseira (o lado oposto ao focinho), por cima do corpo. Motor pegando: a chama engasga.
      const chama = q.ligado ? (Math.floor(tempo * 14) % 2 ? 'jetpack2' : 'jetpack1') : (Math.floor(tempo * 9) % 3 ? 'jetpack1' : 'jetpack2');
      desenharSprite(chama, c.x - q.dir * 24, c.y - 2, { dir: q.dir, giro: q.inclinacao, pivoY });
    }

    const cabecaX = c.x + q.dir * 10;
    const topo = c.y - ALT;
    if (q.zzz) {
      for (let i = 0; i < 3; i++) {
        const f = (tempo * 0.5 + i / 3) % 1;
        g.globalAlpha = 1 - f;
        desenharSprite('z', cabecaX + q.dir * (8 + f * 14) + Math.sin((f + i) * 6) * 3, topo + 10 - f * 26);
      }
      g.globalAlpha = 1;
    }
    if (q.coracao) {
      const f = Math.min(1, c.t / 0.7);
      g.globalAlpha = 1 - f * 0.8;
      desenharSprite('coracao', cabecaX, topo - 2 - f * 14);
      g.globalAlpha = 1;
    }
    // O "!" da caixa fica bem em cima dela, como em Metal Gear.
    if (q.exclamacao) {
      if (q.caixa) desenharSprite('exclamacao', c.x, c.y - 36 - Math.min(4, (c.t - 2.2) * 40));
      else desenharSprite('exclamacao', cabecaX + q.dir * 14, topo + 2);
    }
    if (q.notas) {
      for (let i = 0; i < 2; i++) {
        const f = (tempo * 0.7 + i / 2) % 1;
        g.globalAlpha = 1 - f;
        desenharSprite('nota', c.x + (i ? 1 : -1) * (14 + f * 8) + Math.sin(f * 9) * 3, c.y - 44 - f * 18);
      }
      g.globalAlpha = 1;
    }
    if (q.veia) {
      // Veia saltando: pulsa, aumentando e diminuindo.
      const pulso = Math.floor(tempo * 5) % 2;
      desenharSprite('veia', cabecaX - q.dir * 6, topo + 6 + pulso, { escalaY: pulso ? 1.15 : 0.9 });
      if (Math.random() < 0.15) fumaca.push({ x: cabecaX + (Math.random() - 0.5) * 16, y: topo, vida: 0.7, sobe: true });
    }
    if (q.estrelas) {
      for (let i = 0; i < 3; i++) {
        const a = tempo * 4 + (i * Math.PI * 2) / 3;
        desenharSprite('estrela', cabecaX + Math.cos(a) * 14, topo + 4 + Math.sin(a) * 4);
      }
    }
    if (q.poeira > 0) {
      g.fillStyle = corZ;
      g.globalAlpha = q.poeira;
      const abre = (1 - q.poeira) * 22;
      for (let i = 0; i < 4; i++) {
        g.fillRect(Math.round(c.x - 12 - abre - i * 4), Math.round(c.y - 2 - i * 2 * (1 - q.poeira)), PX, PX);
        g.fillRect(Math.round(c.x + 12 + abre + i * 4), Math.round(c.y - 2 - i * 2 * (1 - q.poeira)), PX, PX);
      }
      g.globalAlpha = 1;
    }

    // A área de toque acompanha a capivara (no mínimo 44 px, como pede o iOS).
    const deitada = c.modo === 'dormindo';
    alca.style.transform = `translate(${Math.round(c.x - LARG / 2 - 4)}px, ${Math.round(c.y - ALT - (deitada ? 0 : 6))}px)`;
  }

  function quadroDeAnimacao(agora) {
    if (parada) return;
    if (!raiz.isConnected) { desmontar(); return; }
    const dt = Math.min(0.05, (agora - ultimo) / 1000);
    ultimo = agora;
    tempo += dt;
    const p = poleiroAgora();
    const visivel = !raiz.hidden && !!p;
    palco.hidden = alca.hidden = !visivel;
    if (p) {
      if (!c) c = criarCapivara({ poleiro: p, largura, calma });
      else ajustarPoleiro(c, p, largura);
      passo(c, dt);
      desenhar();
    }
    requestAnimationFrame(quadroDeAnimacao);
  }

  function lerCores() {
    corZ = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim() || corZ;
  }
  lerCores();
  const temaMudou = new MutationObserver(lerCores);
  temaMudou.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
  addEventListener('resize', medir);
  requestAnimationFrame(quadroDeAnimacao);

  function desmontar() {
    parada = true;
    temaMudou.disconnect();
    removeEventListener('resize', medir);
    removeEventListener('devicemotion', aoMexer);
    palco.remove();
    alca.remove();
  }
  // estado(): a capivara de agora (a página de teste usa para disparar as animações na hora).
  return Object.assign(desmontar, { estado: () => c });
}
