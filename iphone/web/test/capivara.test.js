// Capivara 16-bit da Início (issue #64): estados, física, cenas secretas e a tabela da folha de quadros.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { agarrar, ajustar, cena, criar, criarDetectorSacudida, DURACAO, escolherTruque, mover, passo, pedir, sacudir, SECRETAS, soltar, tocar } from '../src/lib/capivara.js';
import { ANIMACOES, CELULA, ENFEITES, PALETA, quadroDe } from '../src/ui/capivaraSprites.js';

// Poleiro: a borda de cima do cartão de identificação, perto do canto direito.
const POLEIRO = { x: 300, y: 200, min: 40, max: 340 };
const nova = (extra = {}) => criar({ poleiro: POLEIRO, largura: 390, altura: 844, ...extra });
const nunca = () => 0.999; // sorte que nunca dispara nada aleatório
const sempre = () => 0; // sorte que dispara tudo

function rodar(c, segundos, sorte = nunca, dt = 1 / 60) {
  for (let t = 0; t < segundos; t += dt) passo(c, dt, sorte);
  return c;
}
/** Roda até entrar no modo (ou estourar o prazo). */
function ate(c, modo, prazo = 20) {
  for (let t = 0; t < prazo && c.modo !== modo; t += 1 / 60) passo(c, 1 / 60, nunca);
  return c;
}

describe('parada', () => {
  test('começa parada em cima do cartão', () => {
    expect(nova()).toMatchObject({ modo: 'parada', x: 300, y: 200 });
  });

  test('dorme depois de 30 s sem ninguém mexer, e um toque acorda', () => {
    const c = rodar(nova(), 31);
    expect(c.modo).toBe('dormindo');
    expect(tocar(c, sempre).modo).toBe('acordando');
    expect(ate(c, 'parada').y).toBe(POLEIRO.y);
  });

  test('anda pela borda sem cair do cartão', () => {
    const c = passo(nova(), 1 / 60, sempre);
    expect(c.modo).toBe('andando');
    for (let i = 0; i < 1800; i++) {
      passo(c, 1 / 60, nunca);
      expect(c.x).toBeGreaterThanOrEqual(POLEIRO.min);
      expect(c.x).toBeLessThanOrEqual(POLEIRO.max);
    }
  });

  test('com movimento reduzido nada acontece sozinho', () => {
    expect(rodar(nova({ calma: true }), 60, sempre)).toMatchObject({ modo: 'parada', x: 300 });
  });
});

describe('toques', () => {
  test('um toque solta o coração, e ela volta a ficar parada', () => {
    const c = tocar(nova(), sempre);
    expect(c).toMatchObject({ modo: 'feliz', coracao: true });
    expect(ate(c, 'parada').y).toBe(POLEIRO.y);
  });

  test('quatro toques seguidos deixam tonta; insistir deixa brava, e passa', () => {
    const c = nova();
    for (let i = 0; i < 4; i++) { c.modo = 'parada'; tocar(c, sempre); }
    expect(c.modo).toBe('tonta');
    for (let i = 0; i < 6; i++) tocar(c, sempre);
    expect(c.modo).toBe('brava');
    expect(ate(c, 'parada').irritacao).toBe(0);
  });

  test('cerca de 5% dos toques abrem uma secreta, e as quatro podem sair', () => {
    const N = 10000;
    const saiu = {};
    for (let i = 0; i < N; i++) {
      const { modo } = tocar(nova(), () => (i + 0.5) / N);
      saiu[modo] = (saiu[modo] ?? 0) + 1;
    }
    for (const s of SECRETAS) expect(saiu[s], s).toBeGreaterThan(0);
    expect(SECRETAS.reduce((n, s) => n + saiu[s], 0) / N).toBeCloseTo(0.05, 2);
  });

  test('com movimento reduzido o toque nunca abre uma secreta', () => {
    for (let r = 0; r < 1; r += 0.001) expect(SECRETAS).not.toContain(tocar(nova({ calma: true }), () => r).modo);
  });
});

describe('sorteio', () => {
  test('alcança todas as animações, e cada secreta é mais rara que qualquer outra', () => {
    const n = {};
    for (let i = 0; i < 6000; i++) {
      const nome = escolherTruque(() => (i + 0.5) / 6000);
      n[nome] = (n[nome] ?? 0) + 1;
    }
    const comuns = ['caixa', 'danca', 'coracao', 'bocejo', 'baralho', 'mortal', 'ovni'];
    expect(Object.keys(n).sort()).toEqual([...comuns, ...SECRETAS].sort());
    for (const s of SECRETAS) for (const k of comuns) expect(n[s]).toBeLessThan(n[k]);
  });

  test('toda animação termina, e ela volta para cima do cartão', () => {
    for (const nome of ['caixa', 'danca', 'coracao', 'feliz', 'bocejo', 'baralho', 'mortal', 'ovni', 'tonta', 'brava', 'paraquedas', 'andando', ...SECRETAS]) {
      const c = pedir(nova(), nome);
      expect(c.modo, nome).not.toBe('parada');
      ate(c, 'parada');
      expect(c, nome).toMatchObject({ modo: 'parada', y: POLEIRO.y });
      expect(c.x, nome).toBeGreaterThanOrEqual(POLEIRO.min);
      expect(c.x, nome).toBeLessThanOrEqual(POLEIRO.max);
    }
  });
});

describe('arrastar, jogar e sacudir', () => {
  test('jogada para cima abre o paraquedas e pousa no cartão', () => {
    const c = agarrar(nova(), 300, 180);
    for (let i = 1; i <= 5; i++) mover(c, 300, 180 - i * 15, 1 / 60);
    soltar(c);
    expect(c.modo).toBe('voando');
    expect(ate(c, 'paraquedas').modo).toBe('paraquedas');
    expect(ate(c, 'parada').y).toBe(POLEIRO.y);
  });

  test('solta abaixo do cartão, volta de jetpack', () => {
    const c = agarrar(nova(), 300, 200);
    mover(c, 200, 500, 0.1);
    soltar(c, true);
    expect(c.modo).toBe('jetpack');
    expect(ate(c, 'parada').y).toBe(POLEIRO.y);
  });

  test('balançada de um lado para o outro fica tonta depois de pousar', () => {
    const c = agarrar(nova(), 300, 150);
    for (let i = 0; i < 8; i++) mover(c, i % 2 ? 340 : 260, 150, 0.05);
    soltar(c, true);
    expect(ate(c, 'tonta').modo).toBe('tonta');
  });

  test('sacudir deixa tonta; no ar, só depois de pousar', () => {
    expect(sacudir(nova()).modo).toBe('tonta');
    const c = sacudir(pedir(nova(), 'paraquedas'));
    expect(c.modo).toBe('voando');
    expect(ate(c, 'tonta').modo).toBe('tonta');
  });

  test('a página rolou: ela acompanha o cartão', () => {
    const c = ajustar(nova(), { ...POLEIRO, y: 120 }, 390, 844);
    expect(c.y).toBe(120);
  });

  test('três trancos fortes em menos de 0,8 s são uma sacudida; parado ou espaçado, não', () => {
    const forte = criarDetectorSacudida();
    expect([0, 0.1, 0.2, 0.3].map((t, i) => forte({ x: i % 2 ? 25 : -25, y: 0, z: 0 }, t))).toEqual([false, false, false, true]);
    const parado = criarDetectorSacudida();
    expect([0, 0.1, 0.2, 0.3].some((t) => parado({ x: 0, y: 9.8, z: 0 }, t))).toBe(false);
    const lento = criarDetectorSacudida();
    expect([0, 1, 2, 3].some((t, i) => lento({ x: i % 2 ? 25 : -25, y: 0, z: 0 }, t))).toBe(false);
  });
});

describe('cenas secretas', () => {
  test('só elas têm cena, e durante uma o toque não faz nada', () => {
    expect(cena(nova())).toBeNull();
    for (const s of SECRETAS) {
      const c = rodar(pedir(nova(), s), 1);
      expect(cena(c).length, s).toBeGreaterThan(0);
      expect(tocar(c, sempre).modo, s).toBe(s);
    }
  });

  test('nyan: voa para a frente soltando arco-íris e volta para onde começou', () => {
    const c = pedir(nova(), 'nyan');
    const ela = () => cena(c).at(-1);
    rodar(c, 1.2);
    const a = ela().x;
    rodar(c, 0.1);
    expect(Math.sign(ela().x - a)).toBe(ela().dir);
    expect(ela().y).toBeLessThan(200 - 20);
    const arco = cena(c).filter((i) => i.anim.startsWith('arco'));
    expect(arco.length).toBeGreaterThan(3);
    expect(ate(c, 'parada').x).toBeCloseTo(300);
  });

  test('nyan: nunca pula tanto de um quadro para o outro que pareça travar', () => {
    for (const largura of [360, 411, 900]) {
      const c = pedir(nova({ largura }), 'nyan');
      let maior = 0;
      for (let antes = null; c.modo === 'nyan'; passo(c, 1 / 60, nunca)) {
        const { x } = cena(c).at(-1);
        if (antes !== null && Math.abs(x - antes) < largura / 2) maior = Math.max(maior, Math.abs(x - antes));
        antes = x;
      }
      expect(maior, largura).toBeLessThan(19); // um quarto do corpo dela
    }
  });

  test('sem as secretas (demonstração do site), nem o sorteio nem o toque chamam uma', () => {
    for (let r = 0; r < 1; r += 0.01) {
      expect([...SECRETAS, 'ovni', 'caixa']).not.toContain(escolherTruque(() => r, false));
      expect(SECRETAS).not.toContain(tocar(nova({ secretas: false }), () => r).modo);
    }
  });

  test('come-come: as bolinhas vão sumindo', () => {
    const c = pedir(nova(), 'comecome');
    const bolinhas = () => cena(c).filter((i) => i.anim.startsWith('bolinha')).length;
    rodar(c, 0.5);
    const antes = bolinhas();
    rodar(c, 1.5);
    expect(bolinhas()).toBeLessThan(antes);
  });

  test('paciência: o rastro das figurinhas cresce', () => {
    const c = rodar(pedir(nova(), 'paciencia'), 0.5);
    const antes = cena(c).length;
    expect(cena(rodar(c, 1)).length).toBeGreaterThan(antes);
  });

  test('setas: aparece o código na ordem, e depois passa a manada colorida', () => {
    const c = rodar(pedir(nova(), 'setas'), 1.8);
    const nomes = ['cima', 'baixo', 'esquerda', 'direita'];
    expect(cena(c).filter((i) => nomes.includes(i.anim)).map((i) => i.anim))
      .toEqual(['cima', 'cima', 'baixo', 'baixo', 'esquerda', 'direita', 'esquerda', 'direita']);
    const cores = new Set();
    for (let i = 0; i < 40; i++) { rodar(c, 0.1); cena(c)?.forEach((x) => x.anim.startsWith('clone') && cores.add(x.anim)); }
    expect(cores.size).toBe(5);
  });
});

describe('folha de quadros', () => {
  const png = readFileSync(resolve(import.meta.dirname, '../src/ui/capivara.png'));
  const largura = png.readUInt32BE(16);
  const altura = png.readUInt32BE(20);

  test('todo quadro da tabela cabe na folha', () => {
    for (const [nome, a] of Object.entries(ANIMACOES)) {
      expect((a.linha + 1) * CELULA, nome).toBeLessThanOrEqual(altura);
      expect((Math.max(...a.quadros) + 1) * CELULA, nome).toBeLessThanOrEqual(largura);
      if (a.tempos) expect(a.tempos, nome).toHaveLength(a.quadros.length);
    }
  });

  test('tudo o que as cenas pedem existe na tabela', () => {
    for (const s of SECRETAS) {
      const c = pedir(nova(), s);
      for (let i = 0; i < 70 && c.modo === s; i++) { cena(c).forEach((x) => expect(ANIMACOES, x.anim).toHaveProperty(x.anim)); rodar(c, 0.1); }
    }
  });

  test('caixa termina com ela saindo; o baralho mostra todos os quadros', () => {
    expect(quadroDe('caixa', 0)).toBe(0);
    expect(quadroDe('caixa', DURACAO.caixa - 0.01)).toBe(4);
    const vistos = new Set();
    for (let t = 0; t < DURACAO.baralho; t += 0.05) vistos.add(quadroDe('baralho', t));
    expect([...vistos].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  test('enfeites: linhas do mesmo tamanho e só cores da paleta', () => {
    for (const [nome, linhas] of Object.entries(ENFEITES)) {
      expect(new Set(linhas.map((l) => l.length)).size, nome).toBe(1);
      for (const ch of linhas.join('')) expect(ch === '.' || ch in PALETA, `${nome}: ${ch}`).toBe(true);
    }
  });
});
