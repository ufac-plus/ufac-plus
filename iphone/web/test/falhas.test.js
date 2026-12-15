// Frases de falha das telas (QA de 15/12/2026): sem internet não culpa a Ufac, e duas falhas viram uma faixa só.
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('../src/lib/armazenamento.js', () => ({ ler: async () => undefined, gravar: async () => {}, apagar: async () => {}, apagarTudo: async () => {} }));

const { SemConexao } = await import('../src/lib/api.js');
const { ErroLeitura } = await import('../src/lib/dados.js');
const { faixaFalha, faixaDeFalhas, fraseDeFalha } = await import('../src/telas/comum.js');

const texto = (h) => { const d = document.createElement('div'); d.innerHTML = h?.__cru ?? String(h); return d; };

describe('falhas', () => {
  afterEach(() => vi.restoreAllMocks());

  test('sem internet no iPhone: diz isso, sem culpar o eTICKET nem oferecer Relatar', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const frase = fraseDeFalha(new SemConexao('Sem conexão'), 'o eTICKET', new Date(2026, 11, 15, 5, 23).toISOString());
    expect(frase).toBe('Sem internet agora. Mostrando dados das 5h23.');
    const f = texto(faixaFalha(frase));
    expect(f.textContent).toContain('Tentar de novo');
    expect(f.querySelector('[data-acao="relatar"]')).toBeNull();
  });

  test('com internet, a falha continua sendo do sistema e dá para relatar', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const frase = fraseDeFalha(new SemConexao('A Ufac não respondeu (504)'), 'o eTICKET');
    expect(frase).toBe('Não consegui falar com o eTICKET agora.');
    expect(texto(faixaFalha(frase)).querySelector('[data-acao="relatar"]')).not.toBeNull();
    // Erro de leitura (página diferente) não é falta de internet, mesmo offline.
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(fraseDeFalha(new ErroLeitura('Não consegui ler o saldo no eTICKET.'), 'o eTICKET')).toBe('Não consegui ler o saldo no eTICKET.');
  });

  test('Portal e eTICKET fora do ar: uma faixa só, com as duas falhas', () => {
    const f = texto(faixaDeFalhas(['Não consegui falar com o Portal agora.', 'Não consegui falar com o eTICKET agora.']));
    expect(f.querySelectorAll('.faixa')).toHaveLength(1);
    expect(f.textContent).toContain('o Portal');
    expect(f.textContent).toContain('o eTICKET');
    expect(faixaDeFalhas([])).toBe('');
    // Sem internet, as duas frases são iguais: aparece uma vez.
    const iguais = texto(faixaDeFalhas(['Sem internet agora.', 'Sem internet agora.']));
    expect(iguais.textContent.match(/Sem internet/g)).toHaveLength(1);
  });
});
