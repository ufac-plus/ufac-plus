// Desenha a capivara 16-bit por cima da Início e liga os gestos (toque, arrastar, jogar, sacudir o celular).
// A lógica (estados e física) fica em lib/capivara.js e a tabela dos quadros, em capivaraSprites.js.
import * as C from '../lib/capivara.js';
import { desenharNome as desenharLetras, limparNome } from '../lib/capivaraNome.js';
import folha from './capivara.png';
import { ANIMACOES, BOCEJO, CELULA, DISCO_BASE, ENFEITES, LARGURA_QUADRO, LUZES, MEIO, NOME_SOBE, PALETA, PARAQUEDAS_ACIMA, PES, quadroDe } from './capivaraSprites.js';
import { vibrarLeve } from './componentes.js';

// Camadas desenhadas uma sobre a outra, com a mesma transformação. Os adereços entram aqui depois:
// uma imagem com a mesma grade acompanha a capivara em todas as poses.
const CAMADAS = [folha];

// Cada imagem é guardada no tamanho original e ampliada 4x: a original quando cada pixel dela cabe em um
// número inteiro de pixels da tela, a ampliada quando não cabe ou quando gira (senão o desenho serrilha).
function preparar(img) {
  const quatro = document.createElement('canvas');
  quatro.width = img.width * 4;
  quatro.height = img.height * 4;
  const g = quatro.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, quatro.width, quatro.height);
  return { um: img, quatro, w: img.width, h: img.height };
}

// A folha já no tamanho da tela (cada quadro com `lado` px): reduzir a ampliada a cada figura travava as cenas cheias.
function reduzir(folha, lado) {
  const tela = document.createElement('canvas');
  const colunas = folha.w / CELULA;
  const linhas = folha.h / CELULA;
  tela.width = colunas * lado;
  tela.height = linhas * lado;
  const g = tela.getContext('2d');
  g.imageSmoothingQuality = 'high';
  const q = CELULA * 4;
  for (let l = 0; l < linhas; l++) {
    for (let i = 0; i < colunas; i++) g.drawImage(folha.quatro, i * q, l * q, q, q, i * lado, l * lado, lado, lado);
  }
  return tela;
}

const guardados = new Map();
function enfeite(nome, cor) {
  const chave = nome + (cor || '');
  if (!guardados.has(chave)) {
    const linhas = ENFEITES[nome];
    const tela = document.createElement('canvas');
    tela.width = linhas[0].length;
    tela.height = linhas.length;
    const g = tela.getContext('2d');
    linhas.forEach((linha, y) => [...linha].forEach((ch, x) => {
      if (!PALETA[ch]) return;
      g.fillStyle = cor || PALETA[ch];
      g.fillRect(x, y, 1, 1);
    }));
    guardados.set(chave, preparar(tela));
  }
  return guardados.get(chave);
}

// Cada folha é aberta e ampliada uma vez só, mesmo que a capivara seja montada de novo (ao voltar para a Início).
const abertas = new Map();
function carregar(src) {
  if (!abertas.has(src)) {
    abertas.set(src, new Promise((ok, erro) => {
      const img = new Image();
      img.onload = () => ok(preparar(img));
      img.onerror = () => { abertas.delete(src); erro(new Error(`Não abriu a imagem ${src}`)); };
      img.src = src;
    }));
  }
  return abertas.get(src);
}

/**
 * Põe a capivara em pé na borda de cima de `alvo()` (o cartão de identificação).
 * Devolve uma função que tira tudo. Para sozinha quando `raiz` sai da página.
 */
export function montarCapivara(raiz, alvo, { nome = '', calma, secretas = true } = {}) {
  let camadas = null; // chega depois; até lá, nada aparece
  let parada = false;
  const palco = document.createElement('canvas');
  palco.className = 'capivara-palco';
  palco.setAttribute('aria-hidden', 'true');
  const alca = document.createElement('button');
  alca.className = 'capivara-alca';
  alca.type = 'button';
  palco.hidden = alca.hidden = true;
  document.body.append(palco, alca);
  const g = palco.getContext('2d');

  let dpr = 1;
  let escala = 1; // px de tela por pixel da folha
  let exata = true; // cada pixel da folha ocupa um número inteiro de pixels do aparelho
  let largura = 0;
  let altura = 0;
  let lado = CELULA; // px do aparelho de cada quadro, quando a escala não é exata
  let desenhada = ''; // o que está na tela enquanto ela fica parada
  function medir() {
    desenhada = '';
    dpr = Math.min(3, devicePixelRatio || 1);
    largura = document.documentElement.clientWidth;
    altura = innerHeight;
    palco.width = Math.round(largura * dpr);
    palco.height = Math.round(altura * dpr);
    palco.style.width = `${largura}px`;
    palco.style.height = `${altura}px`;
    const ideal = LARGURA_QUADRO / CELULA;
    const inteira = Math.max(1, Math.round(ideal * dpr)) / dpr;
    exata = Math.abs(inteira - ideal) < 0.2;
    lado = 2 * Math.round((LARGURA_QUADRO * dpr) / 2);
    escala = exata ? inteira : lado / CELULA / dpr;
  }
  medir();
  addEventListener('resize', medir);

  const noPixel = (v) => Math.round(v * dpr) / dpr;

  function poleiro() {
    const r = alvo()?.getBoundingClientRect();
    if (!r?.width) return null;
    return { x: r.right - 56, y: noPixel(r.top) + 1, min: r.left + 34, max: r.right - 34 };
  }

  const reduzido = matchMedia('(prefers-reduced-motion: reduce)');
  const querCalma = () => calma ?? reduzido.matches;
  const aoMudarMovimento = () => { if (c) c.calma = querCalma(); };
  reduzido.addEventListener('change', aoMudarMovimento);
  let c = null; // nasce quando o cartão e a folha de quadros existem

  // ---------- Gestos ----------
  let toque = null;
  alca.addEventListener('pointerdown', (e) => {
    if (toque || e.button > 0) return;
    try { alca.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
    toque = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t: e.timeStamp, arrastando: false };
  });
  alca.addEventListener('pointermove', (e) => {
    if (!toque || e.pointerId !== toque.id) return;
    if (!toque.arrastando && Math.hypot(e.clientX - toque.x0, e.clientY - toque.y0) > 6) {
      toque.arrastando = true;
      C.agarrar(c, toque.x0, toque.y0);
      vibrarLeve();
    }
    if (toque.arrastando) C.mover(c, e.clientX, e.clientY, (e.timeStamp - toque.t) / 1000);
    toque.t = e.timeStamp;
  });
  const fim = (e) => {
    if (!toque || e.pointerId !== toque.id) return;
    const { arrastando, t } = toque;
    toque = null;
    if (arrastando) C.soltar(c, e.timeStamp - t > 80);
    else if (e.type === 'pointerup') { C.tocar(c); vibrarLeve(); }
    if (e.type === 'pointerup') pedirSensor(); // o Safari só aceita o pedido no fim do toque
  };
  alca.addEventListener('pointerup', fim);
  alca.addEventListener('pointercancel', fim);
  alca.addEventListener('contextmenu', (e) => e.preventDefault());
  alca.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (!e.repeat) C.tocar(c);
  });

  // Sacudir o celular. No iPhone o Safari pede licença, e só dentro de um toque: pede no primeiro toque nela.
  const sacudiu = C.criarDetectorSacudida();
  let sensorPedido = false;
  const aoMexer = (e) => {
    const a = e.accelerationIncludingGravity;
    if (c && !palco.hidden && a && sacudiu(a, e.timeStamp / 1000)) { C.sacudir(c); vibrarLeve(); }
  };
  function pedirSensor() {
    if (sensorPedido || typeof DeviceMotionEvent === 'undefined') return;
    sensorPedido = true;
    const ouvir = () => { if (!parada) addEventListener('devicemotion', aoMexer); };
    if (typeof DeviceMotionEvent.requestPermission !== 'function') { ouvir(); return; }
    DeviceMotionEvent.requestPermission()
      .then((r) => { if (r === 'granted') ouvir(); })
      .catch(() => { sensorPedido = false; }); // tenta de novo no próximo toque
  }

  // ---------- Desenho ----------
  let tempo = 0;
  let corZ = '';
  let fumaca = []; // { x, y, vida, sobe }

  // Desenha um pedaço da imagem; as medidas do destino estão em pixels da folha.
  function carimbar(img, sx, sy, w, h, x, y, girada) {
    if (exata && !girada) {
      g.imageSmoothingEnabled = false;
      g.drawImage(img.um, sx, sy, w, h, x, y, w, h);
    } else {
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img.quatro, sx * 4, sy * 4, w * 4, h * 4, x, y, w, h);
    }
  }

  function celula(nome, t, x, y, girada, folhas = camadas) {
    const { linha, recorte: [rx, ry, w, h] = [0, 0, CELULA, CELULA] } = ANIMACOES[nome];
    const sx = quadroDe(nome, t) * CELULA + rx;
    const sy = linha * CELULA + ry;
    for (const f of folhas) {
      if (sy >= f.h) continue;
      if (exata || girada) { carimbar(f, sx, sy, w, h, x + rx, y + ry, girada); continue; }
      if (f.lado !== lado) Object.assign(f, { lado, pronta: reduzir(f, lado) });
      const k = lado / CELULA;
      g.imageSmoothingEnabled = false;
      g.drawImage(f.pronta, sx * k, sy * k, w * k, h * k, x + rx, y + ry, w, h);
    }
  }

  // Enfeite solto na tela (nunca espelhado), centrado em x e com a base em y.
  function solto(nome, x, y, { alfa = 1, cor, tamanho = 1 } = {}) {
    const img = enfeite(nome, cor);
    const e = escala * tamanho;
    g.save();
    g.globalAlpha = alfa;
    g.translate(noPixel(x - (img.w * e) / 2), noPixel(y - img.h * e));
    g.scale(e, e);
    carimbar(img, 0, 0, img.w, img.h, 0, 0, tamanho !== 1);
    g.restore();
  }

  // O que mostrar em cada modo.
  function pose() {
    const p = { anim: c.modo, t: c.t, giro: 0, achata: 1, pivo: 0, desloca: 0 };
    switch (c.modo) {
      case 'parada': p.t = c.calma ? 0 : tempo; break;
      case 'dormindo': if (c.calma) p.t = 0; break;
      case 'acordando': p.anim = 'assustada'; break;
      case 'brava': p.desloca = -Math.abs(Math.sin(c.t * 10)) * 2; break; // bate o pé
      case 'ovni': p.anim = c.t >= C.DISCO_DESCE ? 'assustada' : 'parada'; break;
      case 'abduzida': p.giro = Math.sin(c.t * 5) * 0.2; p.pivo = 17; break;
      case 'arrastada': // pendurada pelo cangote
        p.giro = Math.max(-0.6, Math.min(0.6, -c.vx / 2500)) + Math.sin(tempo * 9) * 0.05;
        p.pivo = 38;
        break;
      case 'voando': p.giro = Math.max(-0.5, Math.min(0.5, c.vx / 3000)); p.pivo = 25; break;
      case 'paraquedas': p.giro = Math.sin(c.t * 3) * 0.08; p.pivo = 40; break;
      case 'jetpack': p.anim = 'voando'; p.giro = Math.max(-0.25, Math.min(0.25, c.vx / 800)); p.pivo = 25; break;
      case 'pousando': {
        const f = Math.min(1, c.t / 0.35);
        p.anim = c.comemora && !c.tontura ? 'fimDoMortal' : 'pouso';
        p.achata = 0.82 + 0.18 * f;
        p.poeira = 1 - f;
        break;
      }
    }
    return p;
  }

  function desenharDisco() {
    const x = c.ovni.x;
    const y = c.ovni.y + Math.sin(tempo * 3) * 2;
    const feixe = c.modo === 'ovni' ? c.t >= C.DISCO_DESCE : !c.ovni.sumiu;
    if (feixe) {
      // Feixe em degraus, mais largo embaixo.
      const fundo = c.poleiro.y;
      const degrau = noPixel(escala * 3);
      g.fillStyle = '#fff3b0';
      g.globalAlpha = 0.45 + Math.sin(tempo * 20) * 0.06;
      for (let ly = noPixel(y); ly < fundo; ly += degrau) {
        const meia = noPixel(16 + ((ly - y) / Math.max(1, fundo - y)) * 20);
        g.fillRect(noPixel(x) - meia, ly, meia * 2, Math.min(degrau, fundo - ly));
      }
      g.globalAlpha = 1;
    }
    return () => {
      g.save();
      g.translate(noPixel(x), noPixel(y));
      g.scale(escala, escala);
      celula('disco', tempo, -MEIO, -DISCO_BASE, false, [camadas[0]]);
      g.restore();
    };
  }

  function desenharFumaca(dt) {
    const px = noPixel(escala * 2);
    g.fillStyle = corZ;
    fumaca = fumaca.filter((f) => (f.vida -= dt * 1.8) > 0);
    for (const f of fumaca) {
      f.y += (f.sobe ? -48 : 72) * dt;
      g.globalAlpha = f.vida * 0.8;
      g.fillRect(noPixel(f.x), noPixel(f.y), px, px);
    }
    g.globalAlpha = 1;
  }

  // Nome acima da cabeça, em letra clara num fundo cinza translúcido. Nunca espelha nem gira.
  let nomeLimpo;
  let placa = null; // pronta; null sem nome
  // Troca só a plaquinha: ela continua o que estava fazendo.
  function renomear(novo) {
    const limpo = limparNome(novo);
    if (limpo === nomeLimpo) return;
    nomeLimpo = limpo;
    placa = null;
    desenhada = ''; // parada, ela só é redesenhada quando algo muda
    alca.setAttribute('aria-label', `${limpo || 'Capivara do MaisUfac'}. Toque para brincar; arraste para jogar longe`);
    if (!limpo) return;
    const letreiro = desenharLetras(limpo);
    const tela = document.createElement('canvas');
    tela.width = letreiro.largura + 6;
    tela.height = 11;
    const gp = tela.getContext('2d');
    gp.fillStyle = 'rgba(60, 60, 66, 0.6)';
    gp.fillRect(0, 0, tela.width, 11);
    gp.fillStyle = '#fff';
    for (const [px, py] of letreiro.pixels) gp.fillRect(px + 3, py, 1, 1);
    placa = preparar(tela);
  }
  renomear(nome);
  function desenharNome(x, base) {
    if (!placa) return;
    const larga = placa.w * escala;
    g.save();
    g.translate(noPixel(Math.max(4, Math.min(largura - 4 - larga, x - larga / 2))), noPixel(base - 11 * escala));
    g.scale(escala, escala);
    carimbar(placa, 0, 0, placa.w, 11, 0, 0, false);
    g.restore();
  }

  function desenharCena(itens) {
    for (const { anim, t, x, y, dir, alfa } of itens) {
      g.save();
      g.globalAlpha = alfa;
      g.translate(noPixel(x), noPixel(y));
      g.scale(dir * escala, escala);
      celula(anim, t, -MEIO, -PES, false);
      g.restore();
    }
    // Ela mesma é sempre a última antes das setas; na paciência só há figurinhas.
    const ela = itens.findLast((i) => ['agachada', 'nyan', 'comecome', 'parada'].includes(i.anim));
    if (ela) {
      const [hx, hy] = ANIMACOES[ela.anim].cabeca;
      desenharNome(ela.x + ela.dir * (hx - MEIO) * escala, ela.y + (hy - PES) * escala - 3);
    }
  }

  function desenhar(dt) {
    // Parada, ela muda poucas vezes por segundo: não gasta bateria redesenhando a mesma imagem.
    const agora = c.modo === 'parada' && !fumaca.length ? [quadroDe('parada', c.calma ? 0 : tempo), c.x, c.y, c.dir].join() : '';
    if (agora && agora === desenhada) return;
    desenhada = agora;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, largura, altura);
    const itens = C.cena(c);
    alca.hidden = !!itens; // nas cenas o toque passa direto para a página
    if (itens) {
      desenharFumaca(dt);
      desenharCena(itens);
      return;
    }
    const p = pose();
    const sumida = c.modo === 'abduzida' && c.ovni.sumiu;
    const porCima = c.ovni && desenharDisco();
    const x = noPixel(c.x);
    const y = noPixel(c.y + p.desloca);
    desenharFumaca(dt);

    if (!sumida) {
      g.save();
      if (c.modo === 'abduzida') {
        // Só aparece da barriga do disco para baixo: some para dentro dele.
        g.beginPath();
        g.rect(0, c.ovni.y - 12, largura, altura);
        g.clip();
      }
      // Daqui para dentro, tudo em pixels da folha, com o mesmo giro, espelho e achatamento.
      const girada = Math.abs(p.giro) > 0.001 || p.achata !== 1;
      g.translate(x, y - p.pivo * escala);
      g.rotate(p.giro);
      g.scale(c.dir * escala, escala * p.achata);
      g.translate(-MEIO, p.pivo - PES);
      if (c.modo === 'paraquedas') celula('paraquedasObjeto', 0, 0, -PARAQUEDAS_ACIMA, girada, [camadas[0]]);
      celula(p.anim, p.t, 0, 0, girada);
      if (c.modo === 'jetpack') {
        const ligado = c.t >= C.JETPACK_IGNICAO;
        const mochila = enfeite('jetpack');
        const fogo = Math.floor(tempo * 14) % 2 ? 'chama1' : 'chama2';
        if (ligado || Math.floor(tempo * 9) % 3 === 0) carimbar(enfeite(fogo), 0, 0, 11, 5, 10, 32, girada);
        carimbar(mochila, 0, 0, mochila.w, mochila.h, 10, 22, girada);
        if (ligado) fumaca.push({ x: c.x - c.dir * 13 * escala + (Math.random() - 0.5) * 8, y: c.y - 14 * escala, vida: 1 });
      }
      g.restore();
    }
    if (porCima) porCima();

    // Enfeites soltos em volta da cabeça.
    const [hx, hy] = ANIMACOES[p.anim].cabeca;
    const cabecaX = c.x + c.dir * (hx - MEIO) * escala;
    const topo = c.y + (hy - PES) * escala;
    if (c.modo !== 'abduzida') desenharNome(cabecaX, topo - 3 - (NOME_SOBE[c.modo] ?? 0));
    if (c.modo === 'feliz') {
      // Cada luz acende, cresce e apaga, uma depois da outra.
      for (const [dx, alto, atraso] of LUZES) {
        const f = (c.t - atraso) / 0.6;
        if (f <= 0 || f >= 1) continue;
        const grande = f > 0.25 && f < 0.75;
        solto(grande ? 'brilho2' : 'brilho1', c.x + dx, c.poleiro.y - alto + (grande ? 6 : 3));
      }
    }
    if (c.modo === 'bocejo') {
      // "UAAH" saindo da boca, uma letra por vez, subindo aos poucos. Lê-se da esquerda para a direita dos dois lados.
      const passo = 6 * escala;
      const palavra = passo * (BOCEJO.length - 1);
      const inicio = Math.max(8, Math.min(largura - 8 - palavra, c.dir > 0 ? c.x + 30 : c.x - 30 - palavra));
      BOCEJO.forEach((letra, i) => {
        const t = c.t - 0.35 - i * 0.16;
        if (t < 0) return;
        const longe = c.dir > 0 ? i : BOCEJO.length - 1 - i;
        solto(letra, inicio + i * passo, c.y - 34 - longe * 3 - t * 5, { alfa: Math.max(0, Math.min(1, (1.75 - c.t) * 4)) });
      });
    }
    if (c.modo === 'feliz' && c.coracao) {
      const f = Math.min(1, c.t / C.DURACAO.feliz);
      solto('coracao', cabecaX, topo - 2 - f * 14, { alfa: 1 - f * f * 0.8 });
    }
    if (c.modo === 'dormindo') {
      for (let i = 0; i < 3; i++) {
        const f = c.calma ? 0.2 + i * 0.25 : (c.t * 0.4 + i / 3) % 1;
        solto('z', cabecaX + c.dir * (8 + f * 16), topo + 2 - f * 30, { alfa: Math.min(1, (1 - f) * 1.6), cor: corZ });
      }
    }
    if (c.modo === 'acordando' || (c.modo === 'ovni' && p.anim === 'assustada')) solto('exclamacao', cabecaX - c.dir * 14, topo - 2);
    if (c.modo === 'caixa' && c.t > 1.5 && c.t < 2.5) solto('exclamacao', c.x, topo - 3 - Math.min(5, (c.t - 1.5) * 50));
    if (c.modo === 'danca') {
      for (let i = 0; i < 2; i++) {
        const f = (c.t * 0.7 + i / 2) % 1;
        solto('nota', c.x + (i ? 1 : -1) * (26 + f * 8), topo + 14 - f * 24, { alfa: 1 - f });
      }
    }
    if (c.modo === 'brava') {
      const pulso = Math.floor(c.t * 5) % 2;
      solto('veia', cabecaX - c.dir * 18, topo + 2, { tamanho: pulso ? 1 : 0.85 });
      if (Math.random() < 9 * dt) fumaca.push({ x: cabecaX + (Math.random() - 0.5) * 20, y: topo - 2, vida: 0.8, sobe: true });
    }
    if (c.modo === 'tonta') {
      for (let i = 0; i < 3; i++) {
        const a = c.t * 4 + (i * Math.PI * 2) / 3;
        solto('estrela', cabecaX + Math.cos(a) * 20, topo + 4 + Math.sin(a) * 5);
      }
    }
    if (p.poeira) {
      const px = noPixel(escala * 2);
      const abre = (1 - p.poeira) * 20;
      g.fillStyle = corZ;
      g.globalAlpha = p.poeira;
      for (const lado of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          g.fillRect(noPixel(c.x + lado * (24 + abre + i * 5)), noPixel(c.y - px - i * 2.5 * (1 - p.poeira)), px, px);
        }
      }
      g.globalAlpha = 1;
    }

    // O botão invisível acompanha o corpo (nunca menor que 44 px).
    alca.hidden = sumida;
    alca.style.transform = `translate(${Math.round(c.x - 32)}px, ${Math.round(c.y - 60)}px)`;
  }

  // ---------- Laço ----------
  let ultimo = performance.now();
  function laco(agora) {
    if (parada) return;
    if (!raiz.isConnected) { desmontar(); return; }
    const dt = Math.min(0.05, Math.max(0.001, (agora - ultimo) / 1000));
    ultimo = agora;
    tempo += dt;
    // Com outra tela por cima (entrando ou saindo), ela some: o palco fica acima de tudo e cobriria a outra.
    const coberta = raiz.hidden || raiz.nextElementSibling?.matches('.tela');
    const p = coberta || !camadas ? null : poleiro();
    palco.hidden = !p;
    if (p) {
      if (c) C.ajustar(c, p, largura, altura);
      else c = C.criar({ poleiro: p, largura, altura, calma: querCalma(), secretas });
      C.passo(c, dt);
      desenhar(dt);
    } else alca.hidden = true;
    requestAnimationFrame(laco); // com o app em segundo plano, o navegador para de chamar
  }

  const lerCores = () => { corZ = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim() || '#9AA6BA'; };
  lerCores();
  const temaMudou = new MutationObserver(lerCores);
  temaMudou.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

  function desmontar() {
    parada = true;
    temaMudou.disconnect();
    reduzido.removeEventListener('change', aoMudarMovimento);
    removeEventListener('resize', medir);
    removeEventListener('devicemotion', aoMexer);
    palco.remove();
    alca.remove();
  }

  Promise.all(CAMADAS.map(carregar)).then((folhas) => { camadas = folhas; }, desmontar); // sem a folha, a Início segue sem ela
  requestAnimationFrame(laco);
  // estado(): a capivara de agora (as páginas de teste usam para pedir as animações na hora).
  return Object.assign(desmontar, { estado: () => c, renomear });
}
