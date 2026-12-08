// Painel das métricas (issue #25): página que lê /metricas/resumo com a senha guardada no navegador de quem olha.
import { describe, expect, test } from 'vitest';
import worker from '../src/index.js';
import { numerosDoPainel } from '../src/painel.js';

const PROD = 'https://ufac-plus-ios.pages.dev';
const SENHA = 'senha-de-teste-das-metricas';
const ambiente = () => ({ ORIGENS: PROD, METRICAS_SENHA: SENHA });

const abrir = (env = ambiente(), headers = {}) => worker.fetch(new Request('https://w.dev/metricas/painel', { headers }), env);

describe('GET /metricas/painel', () => {
  test('devolve a página, sem dado nenhum e sem a senha dentro', async () => {
    const r = await abrir();
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toContain('text/html');
    const html = await r.text();
    expect(html).toContain('MaisUfac · Métricas');
    expect(html).not.toContain(SENHA);
    expect(html).toContain('/metricas/resumo');
  });

  test('cabeçalhos de proteção: só scripts com o nonce do pedido, sem moldura, sem indexação, sem cache', async () => {
    const r = await abrir();
    const csp = r.headers.get('Content-Security-Policy');
    const nonce = csp.match(/'nonce-([^']+)'/)[1];
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-inline');
    expect(await r.text()).toContain(`<script nonce="${nonce}">`);
    expect(r.headers.get('X-Robots-Tag')).toContain('noindex');
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(r.headers.get('Referrer-Policy')).toBe('no-referrer');
    const outro = (await abrir()).headers.get('Content-Security-Policy');
    expect(outro).not.toBe(csp);
  });

  test('a página não carrega nada de fora (sem CDN, sem fonte externa)', async () => {
    const html = await (await abrir()).text();
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).not.toMatch(/<link[^>]+href="https?:/);
  });

  test('pedido vindo de outro site é recusado', async () => {
    expect((await abrir(ambiente(), { Origin: 'https://evil.com' })).status).toBe(403);
  });
});

describe('o resumo aceita o próprio painel', () => {
  test('pedido com Origin do próprio Worker e a senha certa passa; sem senha, 401', async () => {
    const env = { ...ambiente(), METRICAS: { prepare: () => ({ bind() { return this; }, all: async () => ({ results: [] }) }) } };
    const pedir = (senha) =>
      worker.fetch(
        new Request('https://w.dev/metricas/resumo?dias=7', { headers: { Origin: 'https://w.dev', ...(senha ? { Authorization: `Bearer ${senha}` } : {}) } }),
        env,
      );
    expect((await pedir(SENHA)).status).toBe(200);
    expect((await pedir(null)).status).toBe(401);
  });
});

describe('numerosDoPainel', () => {
  const resumo = {
    periodo: { de: '2026-12-01', ate: '2026-12-07' },
    totalLogins: 12,
    ativosPorDia: [
      { dia: '2026-12-02', n: 4 },
      { dia: '2026-12-06', n: 6 },
      { dia: '2026-12-07', n: 3 },
    ],
  };

  test('completa os dias sem uso com zero, em ordem', () => {
    expect(numerosDoPainel(resumo).dias).toEqual([
      { dia: '2026-12-01', n: 0 },
      { dia: '2026-12-02', n: 4 },
      { dia: '2026-12-03', n: 0 },
      { dia: '2026-12-04', n: 0 },
      { dia: '2026-12-05', n: 0 },
      { dia: '2026-12-06', n: 6 },
      { dia: '2026-12-07', n: 3 },
    ]);
  });

  test('hoje, ontem, média dos últimos 7 dias, pico e total de logins', () => {
    const n = numerosDoPainel(resumo);
    expect(n.hoje).toBe(3);
    expect(n.ontem).toBe(6);
    expect(n.media7).toBeCloseTo(13 / 7);
    expect(n.pico).toEqual({ dia: '2026-12-06', n: 6 });
    expect(n.totalLogins).toBe(12);
  });

  test('sem nenhum dado, tudo zero', () => {
    const n = numerosDoPainel({ periodo: { de: '2026-12-07', ate: '2026-12-07' }, totalLogins: 0, ativosPorDia: [] });
    expect(n).toMatchObject({ hoje: 0, ontem: 0, media7: 0, pico: null, totalLogins: 0 });
    expect(n.dias).toEqual([{ dia: '2026-12-07', n: 0 }]);
  });
});
