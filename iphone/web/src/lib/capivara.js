// Capivara mascote da Início: estados e física, sem DOM (o desenho fica em ui/capivara.js).
// Coordenadas em px da tela: x é o meio da capivara e y é onde ficam as patas.
// O poleiro é a borda de cima do cartão de identificação; ela anda entre poleiro.min e poleiro.max.

const GRAVIDADE = 1800; // px/s²
const QUEDA_PARAQUEDAS = 70; // px/s
const ANDAR = 22; // px/s
const SONO = 30; // s parada sem ninguém mexer até cochilar
const CHANCE_ANDAR = 0.12; // por segundo
const CHANCE_COCHILO = 0.01; // por segundo, cochilo fora de hora
const CHANCE_ACORDAR = 0.02; // por segundo, depois de dormir um tempo
const VELOCIDADE_MAX = 2500;
const MARGEM = 14; // distância mínima da beira da tela
const TOPO = 40; // altura da capivara: não some pelo alto da tela
const ALTURA_PARAQUEDAS = 70; // abre o paraquedas se estiver mais alto que isso acima do poleiro
const TONTURA = 3; // s
const TOQUES_PARA_TONTA = 4;

const NO_AR = new Set(['arrastada', 'voando', 'paraquedas', 'jetpack', 'abduzida']);
// Ocupada demais para reagir a toque (o OVNI chegando, o mortal no ar).
const SURDA = new Set([...NO_AR, 'ovni', 'mortal']);
const CHANCE_TRUQUE = 0.06; // por segundo: uma animação sorteada a cada ~15 s parada
const IRRITACAO_BRAVA = 8;
const BRAVA = 4; // s
const PULO_MORTAL = 560; // px/s
const DURACAO = { caixa: 4, danca: 3.2, bocejo: 1.8 };

// Animações que ela faz sozinha, com o peso do sorteio (o OVNI é raro de propósito).
export const TRUQUES = [['caixa', 3], ['danca', 3], ['coracao', 3], ['bocejo', 3], ['mortal', 2], ['ovni', 1]];

export function escolherTruque(sorte = Math.random) {
  const total = TRUQUES.reduce((soma, [, peso]) => soma + peso, 0);
  let r = sorte() * total;
  for (const [nome, peso] of TRUQUES) {
    if (r < peso) return nome;
    r -= peso;
  }
  return TRUQUES[TRUQUES.length - 1][0];
}
const JETPACK_SUBIDA = 220; // px/s
const JETPACK_IGNICAO = 0.4; // s pairando enquanto o motor pega

export function criarCapivara({ poleiro, largura, calma = false }) {
  return {
    modo: 'sentada', t: 0, relogio: 0, ocioso: 0,
    x: poleiro.x, y: poleiro.y, vx: 0, vy: 0, dir: 1,
    poleiro: { ...poleiro }, largura, calma,
    alvoX: null, pegada: null, viradas: 0, toques: [], tontura: 0,
    irritacao: 0, brava: 0, ovni: null, giro: 1,
  };
}

function mudar(c, modo) {
  c.modo = modo;
  c.t = 0;
}

const limitar = (v, min, max) => Math.max(min, Math.min(max, v));

// Pulinho no próprio poleiro (feliz, assustada).
function pular(c, dt) {
  if (c.y >= c.poleiro.y && c.vy >= 0) return true;
  c.vy += GRAVIDADE * dt;
  c.y += c.vy * dt;
  if (c.y >= c.poleiro.y) { c.y = c.poleiro.y; c.vy = 0; return true; }
  return false;
}

export function fazerTruque(c, nome) {
  c.ocioso = 0;
  c.y = c.poleiro.y;
  c.vy = 0;
  if (nome === 'coracao') {
    c.vy = -220;
    mudar(c, 'feliz');
  } else if (nome === 'mortal') {
    c.vy = -PULO_MORTAL;
    c.giro = -c.dir; // de costas, como um mortal de verdade
    mudar(c, 'mortal');
  } else if (nome === 'ovni') {
    c.ovni = { x: c.x, y: -40, alvoY: Math.max(24, c.poleiro.y - 110), vx: 0, sumida: false };
    mudar(c, 'ovni');
  } else {
    mudar(c, nome);
  }
  return c;
}

// Encher o saco dela: passa do limite, fica brava.
function irritar(c, quanto) {
  c.irritacao += quanto;
  if (c.modo === 'brava') { c.brava = Math.min(BRAVA + 2, c.brava + 0.5); return true; }
  if (c.irritacao < IRRITACAO_BRAVA || NO_AR.has(c.modo)) return false;
  c.brava = BRAVA;
  c.tontura = 0;
  c.y = c.poleiro.y;
  c.vy = 0;
  mudar(c, 'brava');
  return true;
}

function pousar(c) {
  c.y = c.poleiro.y;
  c.x = limitar(c.x, c.poleiro.min, c.poleiro.max);
  c.vx = 0;
  c.vy = 0;
  c.ocioso = 0;
  mudar(c, 'pousando');
}

export function passo(c, dt, sorte = Math.random) {
  c.t += dt;
  c.relogio += dt;
  if (!NO_AR.has(c.modo) && c.modo !== 'dormindo') c.ocioso += dt;
  if (c.modo !== 'brava') c.irritacao = Math.max(0, c.irritacao - 0.5 * dt);

  switch (c.modo) {
    case 'sentada': {
      if (c.ocioso >= SONO) { mudar(c, 'dormindo'); break; }
      // Um sorteio só por quadro: andar, fazer uma graça, cochilar ou olhar para o lado.
      const andar = c.calma ? 0 : CHANCE_ANDAR * dt;
      const truque = andar + (c.calma ? 0 : CHANCE_TRUQUE * dt);
      const cochilo = truque + CHANCE_COCHILO * dt;
      const r = sorte();
      if (r < andar) {
        c.alvoX = c.poleiro.min + sorte() * (c.poleiro.max - c.poleiro.min);
        mudar(c, 'andando');
      } else if (r < truque) fazerTruque(c, escolherTruque(sorte));
      else if (r < cochilo) mudar(c, 'dormindo');
      else if (r < cochilo + 0.15 * dt) c.dir = -c.dir;
      break;
    }

    case 'caixa':
    case 'danca':
    case 'bocejo':
      if (c.t >= DURACAO[c.modo]) { c.ocioso = 0; mudar(c, 'sentada'); }
      break;

    case 'mortal':
      if (pular(c, dt) && c.t > 0.1) pousar(c);
      break;

    case 'brava':
      c.brava -= dt;
      if (c.brava <= 0) { c.brava = 0; c.irritacao = 0; c.ocioso = 0; mudar(c, 'sentada'); }
      break;

    case 'ovni': {
      // O disco desce até em cima dela; depois de um instante liga o raio e ela começa a subir.
      const o = c.ovni;
      o.y = -40 + (o.alvoY + 40) * Math.min(1, c.t / 1.2);
      if (c.t >= 1.6) mudar(c, 'abduzida');
      break;
    }

    case 'abduzida': {
      const o = c.ovni;
      if (!o.sumida) {
        c.y -= 70 * dt;
        c.x += (o.x - c.x) * Math.min(1, 3 * dt);
        if (c.y <= o.y + 18) { o.sumida = true; o.vx = (o.x < c.largura / 2 ? -1 : 1) * 260; c.t = 0; }
      } else {
        o.x += o.vx * dt;
        o.y -= 40 * dt;
        // O disco foi embora: ela volta caindo do alto, de paraquedas, em cima do cartão.
        if (c.t >= 1.4) {
          c.ovni = null;
          c.x = limitar(c.x, c.poleiro.min, c.poleiro.max);
          c.y = TOPO;
          c.vx = 0;
          c.vy = 0;
          mudar(c, 'voando');
        }
      }
      break;
    }

    case 'andando': {
      const falta = c.alvoX - c.x;
      c.dir = Math.sign(falta) || c.dir;
      c.x = limitar(c.x + Math.sign(falta) * Math.min(Math.abs(falta), ANDAR * dt), c.poleiro.min, c.poleiro.max);
      if (Math.abs(c.alvoX - c.x) < 0.5 || c.x === c.poleiro.min || c.x === c.poleiro.max) mudar(c, 'sentada');
      break;
    }

    case 'dormindo':
      if (c.t > 45 && sorte() < CHANCE_ACORDAR * dt) { c.ocioso = 0; mudar(c, 'sentada'); }
      break;

    case 'acordando':
    case 'feliz': {
      const noChao = pular(c, dt);
      if (noChao && c.t >= (c.modo === 'feliz' ? 0.7 : 0.9)) { c.ocioso = 0; mudar(c, 'sentada'); }
      break;
    }

    case 'tonta':
      c.tontura -= dt;
      if (c.tontura <= 0) { c.tontura = 0; c.ocioso = 0; mudar(c, 'sentada'); }
      break;

    case 'voando':
    case 'paraquedas': {
      const antes = c.y;
      if (c.modo === 'voando') {
        c.vy += GRAVIDADE * dt;
      } else {
        c.vy += (QUEDA_PARAQUEDAS - c.vy) * Math.min(1, 8 * dt);
        // Plana de volta para cima do cartão, balançando um pouco.
        const alvo = limitar(c.x, c.poleiro.min, c.poleiro.max);
        c.vx = limitar((alvo - c.x) * 2, -80, 80) + Math.sin(c.t * 3) * 12;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < MARGEM) { c.x = MARGEM; c.vx = Math.abs(c.vx) * 0.6; }
      if (c.x > c.largura - MARGEM) { c.x = c.largura - MARGEM; c.vx = -Math.abs(c.vx) * 0.6; }
      if (c.y < TOPO) { c.y = TOPO; c.vy = Math.abs(c.vy) * 0.5; }
      if (c.modo === 'voando' && c.vy > 0 && c.y < c.poleiro.y - ALTURA_PARAQUEDAS) {
        c.vy *= 0.3; // o tranco de abrir
        mudar(c, 'paraquedas');
      }
      if (c.vy > 0 && antes <= c.poleiro.y && c.y >= c.poleiro.y) pousar(c);
      break;
    }

    case 'jetpack': {
      // Pega o jetpack, o motor engasga um instante, e sobe até passar um pouco do cartão.
      if (c.t < JETPACK_IGNICAO) break;
      c.vy += (-JETPACK_SUBIDA - c.vy) * Math.min(1, 5 * dt);
      c.vx = limitar((c.alvoX - c.x) * 2.5, -160, 160);
      c.x = limitar(c.x + c.vx * dt, MARGEM, c.largura - MARGEM);
      c.y += c.vy * dt;
      // Passou do cartão: desliga o motor e cai de leve em cima dele.
      if (c.y <= c.poleiro.y - 35) mudar(c, 'voando');
      break;
    }

    case 'pousando':
      if (c.t >= 0.35) {
        if (c.tontura > 0) mudar(c, 'tonta');
        else mudar(c, 'sentada');
      }
      break;

    default:
      break;
  }
  return c;
}

export function tocar(c, sorte = Math.random) {
  if (SURDA.has(c.modo)) return c;
  c.ocioso = 0;
  c.toques = [...c.toques.filter((t) => c.relogio - t < 1.5), c.relogio];
  if (irritar(c, 1)) return c;
  if (c.modo === 'tonta') return c;
  if (c.modo === 'dormindo' || c.modo === 'caixa') {
    // Acordada ou achada na caixa: pula assustada, com o "!".
    c.y = c.poleiro.y;
    c.vy = -160;
    mudar(c, 'acordando');
  } else if (c.toques.length >= TOQUES_PARA_TONTA) {
    c.toques = [];
    c.tontura = TONTURA;
    c.y = c.poleiro.y;
    c.vy = 0;
    mudar(c, 'tonta');
  } else {
    // A graça é sorteada: quase sempre o coração, às vezes um mortal ou uma dança.
    const r = sorte();
    fazerTruque(c, r < 0.6 ? 'coracao' : r < 0.8 ? 'mortal' : 'danca');
  }
  return c;
}

export function agarrar(c, px, py) {
  c.pegada = { dx: c.x - px, dy: c.y - py };
  c.vx = 0;
  c.vy = 0;
  c.viradas = 0;
  c.ocioso = 0;
  mudar(c, 'arrastada');
  return c;
}

export function mover(c, px, py, dt) {
  if (c.modo !== 'arrastada' || dt <= 0) return c;
  const nx = px + c.pegada.dx;
  const ny = py + c.pegada.dy;
  const vx = (nx - c.x) / dt;
  const vy = (ny - c.y) / dt;
  // Conta as viradas bruscas de lado: é ela sendo balançada.
  if (Math.abs(vx) > 300 && Math.abs(c.vx) > 300 && Math.sign(vx) !== Math.sign(c.vx)) c.viradas += 1;
  c.vx = Math.abs(vx) > 300 || Math.abs(c.vx) <= 300 ? (c.vx + vx) / 2 : vx;
  c.vy = (c.vy + vy) / 2;
  if (Math.abs(vx) > 300) c.dir = Math.sign(vx);
  c.x = nx;
  c.y = ny;
  return c;
}

export function soltar(c) {
  if (c.modo !== 'arrastada') return c;
  if (c.viradas >= 4) { c.tontura = TONTURA; c.irritacao += 2; }
  if (Math.hypot(c.vx, c.vy) > 900) c.irritacao += 1.5; // jogada longe
  c.pegada = null;
  c.vx = limitar(c.vx, -VELOCIDADE_MAX, VELOCIDADE_MAX);
  c.vy = limitar(c.vy, -VELOCIDADE_MAX, VELOCIDADE_MAX);
  if (c.y > c.poleiro.y + 4) {
    // Solta abaixo do cartão: liga o jetpack e volta voando para cima dele.
    c.alvoX = limitar(c.x, c.poleiro.min, c.poleiro.max);
    c.vx = 0;
    c.vy = 0;
    mudar(c, 'jetpack');
    return c;
  }
  mudar(c, 'voando');
  return c;
}

export function sacudir(c) {
  c.ocioso = 0;
  if (c.modo === 'brava') { irritar(c, 2.5); return c; }
  c.tontura = TONTURA;
  if (NO_AR.has(c.modo) || c.modo === 'ovni' || c.modo === 'mortal') { c.irritacao += 2.5; return c; } // fica tonta quando pousar
  c.irritacao += 2.5;
  if (irritar(c, 0)) return c;
  c.y = c.poleiro.y;
  c.vy = 0;
  mudar(c, 'tonta');
  return c;
}

// O cartão mudou de lugar (rolagem, giro da tela): leva junto quem está sentada nele.
export function ajustarPoleiro(c, poleiro, largura) {
  const dy = poleiro.y - c.poleiro.y;
  c.poleiro = { ...poleiro };
  c.largura = largura;
  if (!NO_AR.has(c.modo)) {
    c.y += dy;
    if (c.ovni) c.ovni.alvoY += dy;
    c.x = limitar(c.x, poleiro.min, poleiro.max);
    if (c.alvoX != null) c.alvoX = limitar(c.alvoX, poleiro.min, poleiro.max);
  }
  return c;
}

// O que desenhar agora. tempo: segundos de animação (para piscar, passos e balanço).
export function quadro(c, tempo) {
  const q = { sprite: 'sentada', dir: c.dir, inclinacao: 0, escalaY: 1, zzz: false, paraquedas: false, coracao: false, estrelas: false, exclamacao: false, poeira: 0, jetpack: false, ligado: false,
    caixa: false, caixaY: 0, oculta: false, ovni: null, raio: false, notas: false, vermelha: false, veia: false, deslocY: 0 };
  switch (c.modo) {
    case 'sentada':
      q.sprite = tempo % 3.7 < 0.15 ? 'piscando' : 'sentada';
      break;
    case 'andando':
      q.sprite = Math.floor(tempo * 6) % 2 ? 'andar2' : 'andar1';
      break;
    case 'dormindo':
      q.sprite = 'dormindo';
      q.zzz = true;
      q.escalaY = 1 + Math.sin(tempo * 2) * 0.02; // respira
      break;
    case 'acordando':
      q.sprite = 'assustada';
      q.exclamacao = true;
      break;
    case 'feliz':
      q.sprite = 'feliz';
      q.coracao = true;
      break;
    case 'tonta':
      q.sprite = 'tonta';
      q.estrelas = true;
      q.inclinacao = Math.sin(tempo * 6) * 0.12;
      break;
    case 'arrastada':
      q.sprite = 'arrastada';
      q.inclinacao = limitar(-c.vx / 2500, -0.6, 0.6) + Math.sin(tempo * 9) * 0.05;
      break;
    case 'voando':
      q.sprite = 'arrastada';
      q.inclinacao = limitar(c.vx / 3000, -0.5, 0.5);
      break;
    case 'paraquedas':
      q.sprite = 'sentada';
      q.paraquedas = true;
      q.inclinacao = Math.sin(c.t * 3) * 0.08;
      break;
    case 'jetpack':
      q.sprite = 'arrastada';
      q.jetpack = true;
      q.ligado = c.t >= JETPACK_IGNICAO;
      q.inclinacao = limitar(c.vx / 800, -0.25, 0.25);
      break;
    case 'caixa': {
      // A caixa cai em cima dela, fica parada (com o "!" de Metal Gear) e sobe de novo.
      const t = c.t;
      q.caixa = true;
      q.oculta = t > 0.3 && t < DURACAO.caixa - 0.5;
      q.caixaY = t < 0.3 ? -30 * (1 - t / 0.3) : t > DURACAO.caixa - 0.5 ? -40 * ((t - (DURACAO.caixa - 0.5)) / 0.5) : 0;
      q.exclamacao = t >= 2.2 && t < 3.0;
      q.sprite = 'assustada';
      break;
    }
    case 'danca':
      q.sprite = Math.floor(tempo * 4) % 2 ? 'danca2' : 'danca1';
      q.notas = true;
      q.deslocY = -Math.abs(Math.sin(tempo * Math.PI * 4)) * 3;
      break;
    case 'bocejo':
      q.sprite = c.t > 0.2 && c.t < 1.5 ? 'bocejo' : 'piscando';
      q.inclinacao = c.t > 0.2 && c.t < 1.5 ? -c.dir * 0.12 : 0;
      break;
    case 'mortal':
      q.sprite = 'feliz';
      q.inclinacao = c.giro * Math.PI * 2 * Math.min(1, c.t / ((2 * PULO_MORTAL) / GRAVIDADE));
      break;
    case 'brava':
      q.sprite = 'brava';
      q.vermelha = true;
      q.veia = true;
      q.deslocY = -Math.abs(Math.sin(tempo * 10)) * 2; // bate o pé
      break;
    case 'ovni':
      q.ovni = c.ovni && { x: c.ovni.x, y: c.ovni.y };
      q.raio = c.t >= 1.2;
      q.sprite = c.t >= 1.2 ? 'assustada' : 'sentada';
      q.exclamacao = c.t >= 1.2;
      break;
    case 'abduzida':
      q.ovni = c.ovni && { x: c.ovni.x, y: c.ovni.y };
      q.raio = !!c.ovni && !c.ovni.sumida;
      q.oculta = !!c.ovni?.sumida;
      q.sprite = 'arrastada';
      q.inclinacao = Math.sin(c.relogio * 5) * 0.2;
      break;
    case 'pousando':
      q.sprite = 'sentada';
      q.escalaY = 0.8 + Math.min(1, c.t / 0.35) * 0.2; // amassa e volta
      q.poeira = 1 - Math.min(1, c.t / 0.35);
      break;
    default:
      break;
  }
  return q;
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
    if (trancos.length >= vezes) { trancos = []; return true; }
    return false;
  };
}
