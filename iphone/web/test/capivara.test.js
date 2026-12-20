import { describe, expect, test } from 'vitest';
import { agarrar, criarCapivara, mover, passo, quadro, sacudir, soltar, tocar } from '../src/lib/capivara.js';
import { PALETA, SPRITES } from '../src/ui/capivaraSprites.js';

// Poleiro: a borda de cima do cartão de identificação, perto do canto direito.
const POLEIRO = { x: 300, y: 200, min: 40, max: 340 };
const nova = (extra = {}) => criarCapivara({ poleiro: POLEIRO, largura: 390, ...extra });
const nunca = () => 0.99; // sorte que nunca dispara nada aleatório
const sempre = () => 0; // sorte que dispara tudo

function rodar(c, segundos, sorte = nunca, dt = 1 / 60) {
  for (let t = 0; t < segundos; t += dt) passo(c, dt, sorte);
  return c;
}

describe('capivara parada', () => {
  test('começa sentada no poleiro', () => {
    const c = nova();
    expect(c.modo).toBe('sentada');
    expect(c.x).toBe(300);
    expect(c.y).toBe(200);
  });

  test('cochila depois de um tempo sem ninguém mexer', () => {
    const c = rodar(nova(), 40);
    expect(c.modo).toBe('dormindo');
  });

  test('às vezes sai andando pela borda, sem cair do cartão', () => {
    const c = nova();
    passo(c, 1 / 60, sempre);
    expect(c.modo).toBe('andando');
    rodar(c, 30, (() => { let i = 0; return () => (i++ % 2 ? 0.99 : 0.5); })());
    expect(c.x).toBeGreaterThanOrEqual(POLEIRO.min);
    expect(c.x).toBeLessThanOrEqual(POLEIRO.max);
    expect(c.y).toBe(POLEIRO.y);
  });

  test('com movimento reduzido não anda sozinha', () => {
    const c = nova({ calma: true });
    rodar(c, 10, sempre);
    expect(c.modo).not.toBe('andando');
    expect(c.x).toBe(300);
  });
});

describe('toques', () => {
  test('dormindo, um toque acorda assustada', () => {
    const c = rodar(nova(), 40);
    tocar(c);
    expect(c.modo).toBe('acordando');
  });

  test('acordada, um toque deixa feliz e depois ela volta a sentar', () => {
    const c = nova();
    tocar(c, () => 0); // sorte 0: a graça é o coração
    expect(c.modo).toBe('feliz');
    rodar(c, 3);
    expect(c.modo).toBe('sentada');
    expect(c.y).toBe(POLEIRO.y);
  });

  test('muitos toques seguidos deixam tonta', () => {
    const c = nova();
    for (let i = 0; i < 5; i++) { tocar(c, () => 0); passo(c, 0.1, nunca); }
    expect(c.modo).toBe('tonta');
  });

  test('um toque zera o tempo até o cochilo', () => {
    const c = rodar(nova(), 15);
    tocar(c);
    rodar(c, 15);
    expect(c.modo).not.toBe('dormindo');
  });
});

describe('arrastar e jogar', () => {
  test('agarrada, segue o dedo', () => {
    const c = nova();
    agarrar(c, 300, 190);
    mover(c, 250, 120, 1 / 60);
    expect(c.modo).toBe('arrastada');
    expect(c.x).toBe(250);
    expect(c.y).toBe(130); // mantém a distância entre o dedo e os pés
  });

  test('jogada para cima sobe, abre o paraquedas e pousa no poleiro', () => {
    const c = nova();
    agarrar(c, 300, 190);
    mover(c, 300, 170, 1 / 60);
    mover(c, 300, 150, 1 / 60); // ~1200 px/s para cima
    soltar(c);
    expect(c.modo).toBe('voando');
    rodar(c, 0.1);
    expect(c.y).toBeLessThan(150);
    const modos = new Set();
    for (let t = 0; t < 15 && c.modo !== 'sentada'; t += 1 / 60) { passo(c, 1 / 60, nunca); modos.add(c.modo); }
    expect(modos.has('paraquedas')).toBe(true);
    expect(modos.has('pousando')).toBe(true);
    expect(c.modo).toBe('sentada');
    expect(c.y).toBe(POLEIRO.y);
  });

  test('de paraquedas desce devagar', () => {
    const c = nova();
    agarrar(c, 300, 190);
    mover(c, 300, 0, 1 / 60);
    mover(c, 300, -100, 1 / 60);
    soltar(c);
    while (c.modo !== 'paraquedas') passo(c, 1 / 60, nunca);
    rodar(c, 0.4);
    const velocidades = [];
    while (c.modo === 'paraquedas') { passo(c, 1 / 60, nunca); if (c.modo === 'paraquedas') velocidades.push(c.vy); }
    expect(velocidades.length).toBeGreaterThan(10);
    expect(Math.max(...velocidades)).toBeLessThanOrEqual(90);
  });

  test('jogada de lado quica na beira da tela', () => {
    const c = nova();
    agarrar(c, 300, 190);
    mover(c, 340, 150, 1 / 60);
    mover(c, 380, 110, 1 / 60); // rápido para a direita
    soltar(c);
    for (let t = 0; t < 1; t += 1 / 60) {
      passo(c, 1 / 60, nunca);
      expect(c.x).toBeLessThanOrEqual(390);
      expect(c.x).toBeGreaterThanOrEqual(0);
    }
  });

  test('solta abaixo do cartão, liga o jetpack e sobe de volta para o poleiro', () => {
    const c = nova();
    agarrar(c, 300, 190);
    mover(c, 200, 400, 1 / 60);
    mover(c, 200, 400, 1 / 60);
    soltar(c);
    expect(c.modo).toBe('jetpack');
    expect(quadro(c, 0).jetpack).toBe(true);
    const ys = [];
    const modos = new Set();
    for (let t = 0; t < 10 && c.modo !== 'sentada'; t += 1 / 60) { passo(c, 1 / 60, nunca); ys.push(c.y); modos.add(c.modo); }
    expect(Math.min(...ys)).toBeLessThan(POLEIRO.y); // subiu acima do cartão, voando
    expect(Math.max(...ys)).toBeLessThanOrEqual(410); // não caiu antes de ligar o motor
    expect(modos.has('pousando')).toBe(true);
    expect(c.modo).toBe('sentada');
    expect(c.y).toBe(POLEIRO.y);
    expect(c.x).toBeGreaterThanOrEqual(POLEIRO.min);
    expect(c.x).toBeLessThanOrEqual(POLEIRO.max);
  });

  test('balançada de um lado para o outro fica tonta ao ser solta', () => {
    const c = nova();
    agarrar(c, 300, 190);
    for (let i = 0; i < 8; i++) mover(c, i % 2 ? 340 : 260, 150, 1 / 30);
    mover(c, 300, 190, 1 / 30);
    mover(c, 300, 190, 1 / 30);
    soltar(c);
    rodar(c, 3);
    expect(['tonta', 'pousando']).toContain(c.modo);
    expect(c.tontura).toBeGreaterThan(0);
  });
});

describe('sacudir o celular', () => {
  test('deixa tonta e a tontura passa sozinha', () => {
    const c = nova();
    sacudir(c);
    expect(c.modo).toBe('tonta');
    rodar(c, 6);
    expect(c.modo).toBe('sentada');
  });

  test('acorda quem estava dormindo', () => {
    const c = rodar(nova(), 40);
    sacudir(c);
    expect(c.modo).toBe('tonta');
  });
});

describe('o que desenhar', () => {
  test('dormindo mostra zzz', () => {
    const c = rodar(nova(), 40);
    expect(quadro(c, 0).zzz).toBe(true);
  });

  test('de paraquedas mostra o paraquedas', () => {
    const c = nova();
    agarrar(c, 300, 190);
    mover(c, 300, 0, 1 / 60);
    mover(c, 300, -100, 1 / 60);
    soltar(c);
    while (c.modo !== 'paraquedas') passo(c, 1 / 60, nunca);
    expect(quadro(c, 0).paraquedas).toBe(true);
  });

  test('cada modo aponta para um sprite que existe', () => {
    const c = nova();
    for (const modo of ['sentada', 'andando', 'dormindo', 'acordando', 'feliz', 'tonta', 'arrastada', 'voando', 'paraquedas', 'pousando', 'jetpack', 'caixa', 'ovni', 'abduzida', 'danca', 'bocejo', 'mortal', 'brava']) {
      c.modo = modo;
      for (const t of [0, 0.3, 0.7, 2.1]) expect(SPRITES[quadro(c, t).sprite], `${modo} ${t}`).toBeDefined();
    }
  });
});

describe('sprites em 8 bits', () => {
  test('todas as linhas de um sprite têm a mesma largura e só usam cores da paleta', () => {
    for (const [nome, linhas] of Object.entries(SPRITES)) {
      const largura = linhas[0].length;
      for (const linha of linhas) {
        expect(linha.length, nome).toBe(largura);
        for (const ch of linha) expect(ch === '.' || ch in PALETA, `${nome}: "${ch}"`).toBe(true);
      }
    }
  });

  test('jetpack tem chama animada (dois quadros do mesmo tamanho)', () => {
    expect(SPRITES.jetpack1).toBeDefined();
    expect(SPRITES.jetpack2).toBeDefined();
    expect(SPRITES.jetpack1.length).toBe(SPRITES.jetpack2.length);
  });

  test('as pernas encostam no corpo: todo pixel das 3 linhas de baixo tem pixel em cima', () => {
    for (const nome of ['sentada', 'piscando', 'andar1', 'andar2', 'assustada', 'feliz', 'tonta', 'arrastada']) {
      const linhas = SPRITES[nome];
      for (let y = linhas.length - 3; y < linhas.length; y++) {
        [...linhas[y]].forEach((ch, x) => {
          if (ch !== '.') expect(linhas[y - 1][x], `${nome}: pixel solto na linha ${y}, coluna ${x}`).not.toBe('.');
        });
      }
    }
  });

  test('a capivara tem as cores da logo: caramelo, focinho escuro e capelo com borla âmbar', () => {
    const cores = Object.values(PALETA).map((c) => c.toUpperCase());
    expect(cores).toContain('#FFFFFF'); // capelo
    expect(cores).toContain('#F2A516'); // borla
    expect(cores.some((c) => c === '#D18B2E')).toBe(true); // caramelo do corpo
  });
});

describe('sacudida do celular (acelerômetro)', () => {
  test('três trancos fortes em menos de um segundo contam como sacudida', async () => {
    const { criarDetectorSacudida } = await import('../src/lib/capivara.js');
    const sacudiu = criarDetectorSacudida();
    expect(sacudiu({ x: 0, y: 9.8, z: 0 }, 0)).toBe(false);
    expect(sacudiu({ x: 30, y: 9.8, z: 0 }, 0.1)).toBe(false);
    expect(sacudiu({ x: -30, y: 9.8, z: 0 }, 0.2)).toBe(false);
    expect(sacudiu({ x: 30, y: 9.8, z: 0 }, 0.3)).toBe(true);
  });

  test('o celular parado ou andando no bolso não conta', async () => {
    const { criarDetectorSacudida } = await import('../src/lib/capivara.js');
    const sacudiu = criarDetectorSacudida();
    let algum = false;
    for (let i = 0; i < 100; i++) algum ||= sacudiu({ x: Math.sin(i) * 3, y: 9.8 + Math.cos(i) * 3, z: 0 }, i * 0.05);
    expect(algum).toBe(false);
  });

  test('trancos espaçados demais não contam', async () => {
    const { criarDetectorSacudida } = await import('../src/lib/capivara.js');
    const sacudiu = criarDetectorSacudida();
    let algum = false;
    for (let i = 0; i < 6; i++) { algum ||= sacudiu({ x: i % 2 ? 30 : -30, y: 9.8, z: 0 }, i * 1.2); algum ||= sacudiu({ x: 0, y: 9.8, z: 0 }, i * 1.2 + 0.6); }
    expect(algum).toBe(false);
  });
});

describe('animações sorteadas (ideias do Arthur)', () => {
  const sequencia = (...valores) => { let i = 0; return () => valores[Math.min(i++, valores.length - 1)]; };
  const ate = (c, cond, max = 20, sorte = nunca) => {
    const vistos = [];
    for (let t = 0; t < max && !cond(c); t += 1 / 60) { passo(c, 1 / 60, sorte); vistos.push({ modo: c.modo, q: quadro(c, t), y: c.y }); }
    return vistos;
  };

  test('o sorteio alcança todas as animações, e o OVNI é a mais rara', async () => {
    const { TRUQUES, escolherTruque } = await import('../src/lib/capivara.js');
    const contagem = {};
    for (let r = 0; r < 1; r += 0.001) { const t = escolherTruque(() => r); contagem[t] = (contagem[t] ?? 0) + 1; }
    expect(Object.keys(contagem).sort()).toEqual(TRUQUES.map(([nome]) => nome).sort());
    expect(Object.keys(contagem).sort()).toEqual(['bocejo', 'caixa', 'coracao', 'danca', 'mortal', 'ovni']);
    const menor = Math.min(...Object.values(contagem));
    expect(contagem.ovni).toBe(menor);
  });

  test('parada, de vez em quando faz uma animação sorteada sozinha', async () => {
    const { TRUQUES } = await import('../src/lib/capivara.js');
    const c = nova();
    passo(c, 1 / 60, () => 0.0025); // não sai andando, mas cai na faixa das animações
    expect(TRUQUES.map(([nome]) => (nome === 'coracao' ? 'feliz' : nome))).toContain(c.modo);
  });

  test('com movimento reduzido não faz animação sozinha', () => {
    const c = nova({ calma: true });
    passo(c, 1 / 60, () => 0.0025);
    expect(c.modo).toBe('sentada');
  });

  test('caixa: se esconde, aparece um "!" em cima e depois sai', async () => {
    const { fazerTruque } = await import('../src/lib/capivara.js');
    const c = nova();
    fazerTruque(c, 'caixa');
    expect(c.modo).toBe('caixa');
    expect(quadro(c, 0).caixa).toBe(true);
    const vistos = ate(c, (x) => x.modo === 'sentada');
    expect(vistos.some((v) => v.modo === 'caixa' && v.q.exclamacao)).toBe(true);
    expect(c.modo).toBe('sentada');
  });

  test('caixa: um toque nela faz pular para fora assustada', async () => {
    const { fazerTruque } = await import('../src/lib/capivara.js');
    const c = nova();
    fazerTruque(c, 'caixa');
    rodar(c, 1);
    tocar(c);
    expect(c.modo).toBe('acordando');
  });

  test('OVNI: desce, liga o raio, abduz a capivara e ela volta de paraquedas', async () => {
    const { fazerTruque } = await import('../src/lib/capivara.js');
    const c = nova();
    fazerTruque(c, 'ovni');
    expect(quadro(c, 0).ovni).toBeTruthy();
    const vistos = ate(c, (x) => x.modo === 'sentada', 30);
    expect(vistos.some((v) => v.q.raio)).toBe(true);
    expect(Math.min(...vistos.map((v) => v.y))).toBeLessThan(POLEIRO.y - 40); // subiu no raio
    expect(vistos.some((v) => v.modo === 'paraquedas')).toBe(true);
    expect(c.modo).toBe('sentada');
    expect(c.y).toBe(POLEIRO.y);
  });

  test('OVNI: durante a abdução os toques não fazem nada', async () => {
    const { fazerTruque } = await import('../src/lib/capivara.js');
    const c = nova();
    fazerTruque(c, 'ovni');
    rodar(c, 2.5);
    const antes = c.modo;
    tocar(c);
    expect(c.modo).toBe(antes);
  });

  test('dança: fica em dois pés, alterna dois passos e solta notas musicais', async () => {
    const { fazerTruque } = await import('../src/lib/capivara.js');
    const c = nova();
    fazerTruque(c, 'danca');
    const sprites = new Set([0, 0.2, 0.4, 0.6].map((t) => quadro(c, t).sprite));
    expect(sprites).toEqual(new Set(['danca1', 'danca2']));
    expect(quadro(c, 0).notas).toBe(true);
    ate(c, (x) => x.modo === 'sentada');
    expect(c.modo).toBe('sentada');
  });

  test('coração: fica feliz e solta o coração', async () => {
    const { fazerTruque } = await import('../src/lib/capivara.js');
    const c = nova();
    fazerTruque(c, 'coracao');
    expect(quadro(c, 0).coracao).toBe(true);
  });

  test('bocejo: abre a boca e volta a ficar sentada', async () => {
    const { fazerTruque } = await import('../src/lib/capivara.js');
    const c = nova();
    fazerTruque(c, 'bocejo');
    rodar(c, 0.5);
    expect(quadro(c, 0).sprite).toBe('bocejo');
    ate(c, (x) => x.modo === 'sentada');
    expect(c.modo).toBe('sentada');
  });

  test('mortal: pula, dá uma volta inteira no ar e cai de pé no poleiro', async () => {
    const { fazerTruque } = await import('../src/lib/capivara.js');
    const c = nova();
    fazerTruque(c, 'mortal');
    const vistos = ate(c, (x) => x.modo === 'sentada');
    const giros = vistos.filter((v) => v.modo === 'mortal').map((v) => Math.abs(v.q.inclinacao));
    expect(Math.max(...giros)).toBeGreaterThan(Math.PI * 1.8); // quase 360°
    expect(Math.min(...vistos.map((v) => v.y))).toBeLessThan(POLEIRO.y - 30);
    expect(c.modo).toBe('sentada');
    expect(c.y).toBe(POLEIRO.y);
  });

  test('um toque faz uma graça sorteada e depois ela volta a sentar', () => {
    const graças = new Set();
    for (const r of [0, 0.4, 0.8, 0.99]) {
      const c = nova();
      tocar(c, () => r);
      graças.add(c.modo);
      ate(c, (x) => x.modo === 'sentada');
      expect(c.modo).toBe('sentada');
      expect(c.y).toBe(POLEIRO.y);
    }
    expect(graças.size).toBeGreaterThan(1);
    for (const g of graças) expect(['feliz', 'mortal', 'danca']).toContain(g);
  });
});

describe('raiva: encher o saco dela', () => {
  test('muitos toques seguidos deixam a capivara brava, vermelha e com a veia saltando', () => {
    const c = nova();
    for (let i = 0; i < 12; i++) { tocar(c, () => 0); passo(c, 0.1, nunca); }
    expect(c.modo).toBe('brava');
    const q = quadro(c, 0);
    expect(q.sprite).toBe('brava');
    expect(q.vermelha).toBe(true);
    expect(q.veia).toBe(true);
  });

  test('jogar longe e sacudir também irritam', () => {
    const c = nova();
    for (let i = 0; i < 4; i++) {
      sacudir(c);
      rodar(c, 0.2);
    }
    expect(c.modo).toBe('brava');
  });

  test('a raiva passa sozinha e depois um toque volta a ser carinho', () => {
    const c = nova();
    for (let i = 0; i < 12; i++) { tocar(c, () => 0); passo(c, 0.1, nunca); }
    rodar(c, 10);
    expect(c.modo).toBe('sentada');
    tocar(c, () => 0);
    expect(c.modo).not.toBe('brava');
  });

  test('um toque de vez em quando não irrita', () => {
    const c = nova();
    for (let i = 0; i < 20; i++) { tocar(c, () => 0); rodar(c, 3); }
    expect(c.modo).not.toBe('brava');
  });
});

describe('sprites novos', () => {
  test('existem e têm todas as linhas do mesmo tamanho', () => {
    for (const nome of ['caixa', 'ovni', 'danca1', 'danca2', 'bocejo', 'brava', 'veia', 'nota']) {
      expect(SPRITES[nome], nome).toBeDefined();
      expect(new Set(SPRITES[nome].map((l) => l.length)).size, nome).toBe(1);
    }
  });

  test('na dança ela fica em pé: o desenho é mais alto que largo', () => {
    for (const nome of ['danca1', 'danca2']) expect(SPRITES[nome].length).toBeGreaterThan(SPRITES[nome][0].length);
  });
});
