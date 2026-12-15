// Quando o "Período de Matrícula" do portal já é o seguinte (DPLE / 2027 em 15/12/2026), o quadro de horários
// sem parâmetros diz "Nenhum horário encontrado!" no meio do semestre. O mesmo quadro, pedido com as turmas do
// semestre mais recente da página de Notas (?turmas=), traz as aulas certas.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const banco = new Map();
vi.mock('../src/lib/armazenamento.js', () => ({
  ler: async (k) => banco.get(k),
  gravar: async (k, v) => void banco.set(k, v),
  apagar: async (k) => void banco.delete(k),
  apagarTudo: async () => banco.clear(),
}));

const fixture = (nome) => readFileSync(resolve(__dirname, '../../fixtures', nome), 'utf8');
const { atualizarHorarios } = await import('../src/lib/dados.js');

function ufacFalsa({ quadroSemTurmas }) {
  const pedidos = [];
  vi.stubGlobal('fetch', async (url) => {
    const u = new URL(url);
    const caminho = u.pathname.slice('/portal'.length) + u.search;
    pedidos.push(caminho);
    const corpo = caminho.includes('nota/nota.action')
      ? fixture('portal_notas.html')
      : caminho.includes('quadrohorario.action')
        ? (u.searchParams.get('turmas') ? fixture('portal_horarios_ajax.html') : fixture(quadroSemTurmas))
        : '<p></p>';
    return new Response(corpo, { status: 200, headers: { 'X-Url-Final': `https://portal.ufac.br${caminho}` } });
  });
  return pedidos;
}

beforeEach(() => {
  banco.clear();
  banco.set('idInterno', '44444');
});

describe('Horários com o período de matrícula já no seguinte', () => {
  test('quadro vazio: pede de novo com as turmas do semestre atual da página de Notas', async () => {
    const pedidos = ufacFalsa({ quadroSemTurmas: 'portal_horarios_vazio_ajax.html' });
    const h = await atualizarHorarios();
    expect(h.aulas.length).toBeGreaterThan(0);
    expect(banco.get('horarios').aulas).toEqual(h.aulas);
    const comTurmas = pedidos.find((p) => p.includes('turmas='));
    // Só as turmas do semestre mais recente (2º/2026), nunca as dos anteriores.
    expect(new URL(comTurmas, 'https://x').searchParams.get('turmas')).toBe('10001,10002');
  });

  test('quadro com aulas: nenhum pedido a mais', async () => {
    const pedidos = ufacFalsa({ quadroSemTurmas: 'portal_horarios_ajax.html' });
    const h = await atualizarHorarios();
    expect(h.aulas.length).toBeGreaterThan(0);
    expect(pedidos.filter((p) => p.includes('nota.action') || p.includes('turmas='))).toEqual([]);
  });
});
