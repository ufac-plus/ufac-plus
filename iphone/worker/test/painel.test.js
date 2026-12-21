// Painel das métricas (issue #25): página que lê /metricas/resumo com a senha guardada no navegador de quem olha.
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { build } from 'esbuild';
import { describe, expect, test } from 'vitest';
import worker from '../src/index.js';
import { agruparAreasPorEixo, agruparCursosEPeriodos, numerosDoPainel } from '../src/painel.js';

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

  test('conformidade estrita com CSP: zero style inline, zero .style. e script sintaticamente válido', async () => {
    const html = await (await abrir()).text();
    expect(html).not.toMatch(/\bstyle\s*=/);
    expect(html).not.toContain('.style.');
    const match = html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/);
    expect(match).not.toBeNull();
    expect(() => new Function(match[1])).not.toThrow();
  });

  test('script embutido funciona mesmo após bundle do esbuild com keepNames: true (wrangler deploy)', async () => {
    const out = await build({
      entryPoints: [fileURLToPath(new URL('../src/index.js', import.meta.url))],
      bundle: true,
      keepNames: true,
      format: 'esm',
      write: false,
    });
    const b64 = Buffer.from(out.outputFiles[0].text, 'utf8').toString('base64');
    const mod = await import(`data:text/javascript;base64,${b64}`);
    const r = await mod.default.fetch(new Request('https://w.dev/metricas/painel'), ambiente());
    expect(r.status).toBe(200);
    const html = await r.text();
    const match = html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/);
    expect(match).not.toBeNull();

    // Extrai apenas as funções puras + shim __name do início do script e executa em VM isolada sem __name global
    const ateChave = match[1].split("const CHAVE = 'ufacplus_metricas_senha';")[0];
    const ctx = createContext({});
    runInContext(
      `${ateChave}
      globalThis.__res = {
        n: numerosDoPainel({ periodo: { de: '2026-12-01', ate: '2026-12-02' }, totalLogins: 2, ativosPorDia: [{ dia: '2026-12-02', n: 2 }] }),
        a: agruparCursosEPeriodos({ Direito: 2 }, { 'Direito · 8º': 2 }, 2),
        e: agruparAreasPorEixo({ ru: 2 }, 2),
      };`,
      ctx,
    );
    expect(ctx.__res.n.hoje).toBe(2);
    expect(ctx.__res.a.cursos[0].periodos[0].rotulo).toBe('8º');
    expect(ctx.__res.e.alcanceRuPct).toBe(100);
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

  test('calcula média móvel 7d, crescimento acumulado, ritmo semanal e variação apenas com histórico completo', () => {
    const n = numerosDoPainel({
      periodo: { de: '2026-12-01', ate: '2026-12-07', deAnterior: '2026-11-24', ateAnterior: '2026-11-30' },
      primeiroDia: '2026-11-20',
      totalLogins: 15,
      loginsAntes: 10,
      loginsPorDia: [
        { dia: '2026-12-02', n: 2 },
        { dia: '2026-12-06', n: 3 },
      ],
      usoAnteriorTotal: 10,
      ativosPorDia: [
        { dia: '2026-12-02', n: 4 },
        { dia: '2026-12-06', n: 6 },
        { dia: '2026-12-07', n: 3 },
      ],
    });
    expect(n.pessoasDia).toBe(13);
    expect(n.diasAtivos).toBe(3);
    expect(n.novosLoginsPeriodo).toBe(5);
    expect(n.novosLoginsPorDia[0]).toEqual({ dia: '2026-12-01', n: 0, acumulado: 10 });
    expect(n.novosLoginsPorDia.at(-1)).toEqual({ dia: '2026-12-07', n: 0, acumulado: 15 });
    expect(n.mediaMovel7[1]).toBeCloseTo(2);
    expect(n.mediaMovel7[6]).toBeCloseTo(13 / 7);
    expect(n.ativosPeriodo).toBe(6);
    expect(n.variacaoUsoPct).toBeCloseTo(-40);
    expect(n.porDiaSemana.map((s) => s.rotulo)).toEqual(['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']);
    expect(n.mediaDiasLetivos).toBeCloseTo(7 / 5);
    expect(n.mediaFimDeSemana).toBeCloseTo(6 / 2);

    const parcial = numerosDoPainel({
      periodo: { de: '2026-12-01', ate: '2026-12-07', deAnterior: '2026-11-24', ateAnterior: '2026-11-30' },
      primeiroDia: '2026-11-28',
      totalLogins: 10,
      usoAnteriorTotal: 8,
      ativosPorDia: [{ dia: '2026-12-07', n: 10 }],
    });
    expect(parcial.variacaoUsoPct).toBeNull();
    expect(parcial.historicoAnteriorParcial).toBe(true);

    const comUnicos = numerosDoPainel({
      periodo: { de: '2026-12-01', ate: '2026-12-07', deAnterior: '2026-11-24', ateAnterior: '2026-11-30' },
      primeiroDia: '2026-11-20',
      totalLogins: 20,
      ativosNoPeriodo: 12,
      ativosAnterior: 10,
      ativosPorDia: [{ dia: '2026-12-07', n: 8 }],
    });
    expect(comUnicos.ativosPeriodo).toBe(12);
    expect(comUnicos.ativosAnterior).toBe(10);
    expect(comUnicos.variacaoUsoPct).toBeCloseTo(20);
  });
});

describe('agruparCursosEPeriodos', () => {
  test('agrupa períodos dentro de cada curso, mantém escala contínua na UFAC e calcula faixas e semPeriodo/semCurso', () => {
    const res = agruparCursosEPeriodos(
      { Direito: 10, Medicina: 6, História: 2 },
      { 'Direito · 8º': 6, 'Direito · 2º': 3, 'Medicina · 10º': 4, 'Medicina · 1º': 2 },
      20,
    );
    expect(res.totalCursos).toBe(3);
    expect(res.cursos.map((c) => c.nome)).toEqual(['Direito', 'Medicina', 'História']);
    expect(res.cursos[0]).toMatchObject({
      nome: 'Direito',
      total: 10,
      semPeriodo: 1,
      pctTotal: 50,
    });
    expect(res.cursos[0].periodos.map((p) => p.rotulo)).toEqual(['2º', '8º']);
    expect(res.cursos[0].periodoLider.rotulo).toBe('8º');
    expect(res.cursos[2].semPeriodo).toBe(2);
    expect(res.semCurso).toBe(2);
    expect(res.porPeriodo.map((p) => p.rotulo)).toEqual(['1º', '2º', '3º', '4º', '5º', '6º', '7º', '8º', '9º', '10º']);
    expect(res.faixas.ingressantes.n).toBe(5);
    expect(res.faixas.intermediarios.n).toBe(0);
    expect(res.faixas.concluintes.n).toBe(10);
  });
});

describe('agruparAreasPorEixo', () => {
  test('organiza áreas nos 3 eixos institucionais e calcula alcance percentual', () => {
    const res = agruparAreasPorEixo({ ru: 40, qr: 30, notas: 25, biblioteca: 10 }, 50);
    expect(res.alcanceRuPct).toBeCloseTo(80);
    expect(res.alcanceAcademicoPct).toBeCloseTo(50);
    expect(res.eixos[0].areas.map((a) => a.chave)).toEqual(['ru', 'qr']);
    expect(res.eixos[2].areas.map((a) => a.chave)).toEqual(['biblioteca']);
  });
});
