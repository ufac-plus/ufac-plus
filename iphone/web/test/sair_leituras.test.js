// Sair no meio de uma leitura: a resposta que chega depois não pode recriar sessão, QR nem matrícula.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';

const banco = new Map();
vi.mock('../src/lib/armazenamento.js', () => ({
  ler: async (k) => banco.get(k),
  gravar: async (k, v) => void banco.set(k, v),
  apagar: async (k) => void banco.delete(k),
  apagarTudo: async () => banco.clear(),
}));

const { atualizarRu, atualizarIdentificacao } = await import('../src/lib/dados.js');
const { sair } = await import('../src/lib/sessao.js');
const { SessaoEncerrada } = await import('../src/lib/geracao.js');

const fixture = (nome) => readFileSync(resolve(__dirname, '../../fixtures', nome), 'utf8');
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Ufac lenta: cada página demora `ms` e devolve uma sessão nova. */
function ufacLenta(ms) {
  vi.stubGlobal('fetch', async (url) => {
    await espera(ms);
    const u = new URL(url);
    const eticket = u.pathname.startsWith('/eticket');
    const corpo = eticket ? fixture('eticket_home.html') : u.pathname.includes('relatorio') ? fixture('portal_relatorios.html') : fixture('portal_inicio.html');
    const final = eticket ? 'https://sistemas.ufac.br/eticket/' : `https://portal.ufac.br${u.pathname.slice('/portal'.length)}`;
    return new Response(corpo, { status: 200, headers: { 'X-Url-Final': final, 'X-Sessao': 'sessao-nova' } });
  });
}

describe('Sair com leitura em andamento', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    banco.clear();
  });

  test('o saldo e o número do QR que chegam depois do Sair não são gravados', async () => {
    banco.set('sessao', 'sessao-antiga');
    ufacLenta(60);
    const leitura = atualizarRu();
    await espera(10);
    await sair();
    await expect(leitura).rejects.toBeInstanceOf(SessaoEncerrada);
    await espera(20);
    expect(banco.get('ru')).toBeUndefined();
    expect(banco.get('sessao')).toBeUndefined();
  });

  test('a identificação (com a matrícula) que chega depois do Sair não é gravada', async () => {
    banco.set('sessao', 'sessao-antiga');
    banco.set('idInterno', '999');
    ufacLenta(60);
    const leitura = atualizarIdentificacao();
    await espera(10);
    await sair();
    await expect(leitura).rejects.toBeInstanceOf(SessaoEncerrada);
    expect(banco.get('identificacao')).toBeUndefined();
    expect(banco.get('sessao')).toBeUndefined();
  });

  test('sem Sair, a leitura grava normalmente', async () => {
    ufacLenta(5);
    const ru = await atualizarRu();
    expect(ru.numeroQr).toBe('12345678901');
    expect(banco.get('ru').saldo).toBe(12.5);
    expect(banco.get('sessao')).toBe('sessao-nova');
  });
});
