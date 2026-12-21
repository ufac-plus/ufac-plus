// Métricas anônimas de uso (issue #25): o Worker só soma contadores por dia, sem identificar ninguém.
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, test } from 'vitest';
import worker from '../src/index.js';
import { contadoresDe, diaEmRioBranco, validarEvento } from '../src/metricas.js';
import { zerarLimiteEmMemoria } from '../src/limite.js';

const PROD = 'https://ufac-plus-ios.pages.dev';
const SENHA = 'senha-de-teste-das-metricas';

/** D1 de verdade não roda no Node: este adaptador usa o SQLite do Node com o mesmo esquema da migração. */
function d1EmMemoria() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_metricas.sql', import.meta.url), 'utf8'));
  const preparar = (sql, args = []) => ({
    bind: (...novos) => preparar(sql, novos),
    run: async () => (db.prepare(sql).run(...args), { success: true }),
    all: async () => ({ results: db.prepare(sql).all(...args).map((l) => ({ ...l })) }),
  });
  return {
    sqlite: db,
    prepare: (sql) => preparar(sql),
    batch: async (lista) => Promise.all(lista.map((s) => s.run())),
  };
}

const ambiente = () => ({ ORIGENS: PROD, METRICAS: d1EmMemoria(), METRICAS_SENHA: SENHA });

const enviar = (env, corpo, { origem, ip = '1.1.1.1' } = {}) =>
  worker.fetch(
    new Request('https://w.dev/metricas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...(origem ? { Origin: origem } : {}) },
      body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo),
    }),
    env,
  );

const resumo = (env, senha = SENHA, consulta = '') =>
  worker.fetch(new Request(`https://w.dev/metricas/resumo${consulta}`, { headers: senha ? { Authorization: `Bearer ${senha}` } : {} }), env);

const DIA = { tipo: 'dia', plataforma: 'android', versao: '0.1.16', perfil: 'aluno', curso: 'Bacharelado em Direito', periodo: '8', areas: ['ru', 'notas'] };

beforeEach(() => zerarLimiteEmMemoria());

describe('validarEvento', () => {
  test('aceita um aviso diário completo e normaliza os campos', () => {
    expect(validarEvento({ ...DIA, curso: '  Bacharelado   em Direito ', periodo: '8º', areas: ['ru', 'ru', 'notas'] })).toEqual({
      tipo: 'dia',
      plataforma: 'android',
      versao: '0.1.16',
      perfil: 'aluno',
      curso: 'Bacharelado em Direito',
      periodo: 8,
      areas: ['notas', 'ru'],
    });
  });

  test('recusa tipo, plataforma ou perfil fora da lista', () => {
    expect(validarEvento({ ...DIA, tipo: 'abrir' })).toBeNull();
    expect(validarEvento({ ...DIA, plataforma: 'windows' })).toBeNull();
    // A versão web no Android entra com nome próprio, separada do APK.
    expect(contadoresDe(validarEvento({ ...DIA, plataforma: 'android-web', versao: '1.15' }))).toContainEqual(['versao', 'android-web 1.15']);
    expect(validarEvento({ ...DIA, perfil: 'admin' })).toBeNull();
    expect(validarEvento(null)).toBeNull();
    expect(validarEvento('texto')).toBeNull();
  });

  test('nunca guarda campos que não estão na lista, como nome, CPF ou matrícula', () => {
    const e = validarEvento({ ...DIA, nome: 'Fulano', cpf: '00000000000', matricula: '12345678901', saldo: '12,50' });
    expect(Object.keys(e).sort()).toEqual(['areas', 'curso', 'perfil', 'periodo', 'plataforma', 'tipo', 'versao']);
  });

  test('curso com número (que poderia ser matrícula ou CPF) é descartado', () => {
    expect(validarEvento({ ...DIA, curso: '12345678901' }).curso).toBeUndefined();
    expect(validarEvento({ ...DIA, curso: 'Direito 123' }).curso).toBeUndefined();
    expect(validarEvento({ ...DIA, curso: 'x'.repeat(81) }).curso).toBeUndefined();
  });

  test('período fora de 1 a 20, versão estranha e áreas desconhecidas são descartados', () => {
    const e = validarEvento({ ...DIA, periodo: '99', versao: '1.0; drop', areas: ['ru', 'senha', 7] });
    expect(e.periodo).toBeUndefined();
    expect(e.versao).toBe('outra');
    expect(e.areas).toEqual(['ru']);
  });

  test('o aviso de login não leva áreas', () => {
    expect(validarEvento({ ...DIA, tipo: 'login' }).areas).toBeUndefined();
  });
});

describe('contadoresDe', () => {
  test('soma cada campo em separado; curso e período só juntos, sem nenhum outro cruzamento', () => {
    expect(contadoresDe(validarEvento(DIA))).toEqual([
      ['total', ''],
      ['plataforma', 'android'],
      ['versao', 'android 0.1.16'],
      ['perfil', 'aluno'],
      ['curso', 'Bacharelado em Direito'],
      ['curso_periodo', 'Bacharelado em Direito · 8º'],
      ['area', 'notas'],
      ['area', 'ru'],
    ]);
  });
});

describe('diaEmRioBranco', () => {
  test('usa o fuso do Acre (UTC-5)', () => {
    expect(diaEmRioBranco(new Date('2026-12-04T04:59:00Z'))).toBe('2026-12-03');
    expect(diaEmRioBranco(new Date('2026-12-04T05:00:00Z'))).toBe('2026-12-04');
  });
});

describe('POST /metricas', () => {
  test('o Android (sem Origin) registra e recebe 204', async () => {
    const env = ambiente();
    const r = await enviar(env, DIA);
    expect(r.status).toBe(204);
    const linhas = env.METRICAS.sqlite.prepare("SELECT dimensao, valor, n FROM contagem WHERE tipo = 'dia' ORDER BY dimensao, valor").all();
    expect(linhas.map((l) => `${l.dimensao}=${l.valor}:${l.n}`)).toContain('total=:1');
  });

  test('o banco não guarda IP, horário exato nem a linha do aviso: só contadores', async () => {
    const env = ambiente();
    await enviar(env, DIA, { ip: '200.1.2.3' });
    const colunas = env.METRICAS.sqlite.prepare('PRAGMA table_info(contagem)').all().map((c) => c.name);
    expect(colunas.sort()).toEqual(['dia', 'dimensao', 'n', 'tipo', 'valor']);
    const tudo = JSON.stringify(env.METRICAS.sqlite.prepare('SELECT * FROM contagem').all());
    expect(tudo).not.toContain('200.1.2.3');
  });

  test('o PWA (Origin permitida) recebe CORS; outra Origin é recusada', async () => {
    const env = ambiente();
    const ok = await enviar(env, DIA, { origem: PROD });
    expect(ok.status).toBe(204);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe(PROD);
    expect((await enviar(env, DIA, { origem: 'https://evil.com' })).status).toBe(403);
  });

  test('pré-voo do PWA', async () => {
    const r = await worker.fetch(new Request('https://w.dev/metricas', { method: 'OPTIONS', headers: { Origin: PROD } }), ambiente());
    expect(r.status).toBe(204);
    expect(r.headers.get('Access-Control-Allow-Methods')).toContain('POST');
  });

  test('aviso inválido dá 400 e não conta nada', async () => {
    const env = ambiente();
    expect((await enviar(env, { tipo: 'x' })).status).toBe(400);
    expect((await enviar(env, '{quebrado')).status).toBe(400);
    expect(env.METRICAS.sqlite.prepare('SELECT COUNT(*) AS n FROM contagem').get().n).toBe(0);
  });

  test('sem banco configurado, responde 503 sem quebrar', async () => {
    expect((await enviar({ ORIGENS: PROD }, DIA)).status).toBe(503);
  });

  test('muitos avisos do mesmo IP num minuto são barrados', async () => {
    const env = ambiente();
    let ultimo;
    for (let i = 0; i < 31; i++) ultimo = await enviar(env, DIA, { ip: '9.9.9.9' });
    expect(ultimo.status).toBe(429);
  });
});

describe('GET /metricas/resumo', () => {
  test('sem a senha certa, 401', async () => {
    const env = ambiente();
    expect((await resumo(env, null)).status).toBe(401);
    expect((await resumo(env, 'errada')).status).toBe(401);
    expect((await resumo({ ORIGENS: PROD, METRICAS: d1EmMemoria() }, SENHA)).status).toBe(401);
  });

  test('soma usuários por dia, total de logins e cortes', async () => {
    const env = ambiente();
    await enviar(env, { ...DIA, tipo: 'login' });
    await enviar(env, { ...DIA, tipo: 'login', plataforma: 'iphone', versao: '1.9', curso: 'Medicina', periodo: '2' });
    await enviar(env, DIA);
    await enviar(env, { ...DIA, plataforma: 'iphone', versao: '1.9', curso: 'Medicina', periodo: '2', areas: ['qr'] });
    const r = await resumo(env);
    expect(r.status).toBe(200);
    const j = await r.json();
    const hoje = diaEmRioBranco(new Date());
    expect(j.totalLogins).toBe(2);
    expect(j.loginsPor.curso).toEqual({ 'Bacharelado em Direito': 1, Medicina: 1 });
    expect(j.loginsPor.curso_periodo).toEqual({ 'Bacharelado em Direito · 8º': 1, 'Medicina · 2º': 1 });
    expect(j.loginsPor.versao).toEqual({ 'android 0.1.16': 1, 'iphone 1.9': 1 });
    expect(j.primeiroDia).toBe(hoje);
    expect(j.loginsAntes).toBe(0);
    expect(j.loginsPorDia).toEqual([{ dia: hoje, n: 2 }]);
    expect(j.usoAnteriorTotal).toBe(0);
    expect(j.ativosPorDia).toEqual([{ dia: hoje, n: 2 }]);
    expect(j.usoPor.plataforma).toEqual({ android: 1, iphone: 1 });
    expect(j.usoPor.area).toEqual({ notas: 1, qr: 1, ru: 1 });
    expect(j.usoPor.curso_periodo).toEqual({ 'Bacharelado em Direito · 8º': 1, 'Medicina · 2º': 1 });
  });

  test('separa logins anteriores à janela, logins no período e uso da janela anterior', async () => {
    const env = ambiente();
    const hoje = diaEmRioBranco(new Date());
    const ontem = diaEmRioBranco(new Date(Date.now() - 86_400_000));
    const antigo = diaEmRioBranco(new Date(Date.now() - 10 * 86_400_000));
    const antesJanela = diaEmRioBranco(new Date(Date.now() - 8 * 86_400_000));
    env.METRICAS.sqlite
      .prepare("INSERT INTO contagem (dia, tipo, dimensao, valor, n) VALUES (?, ?, 'total', '', ?)")
      .run(antigo, 'login', 3);
    env.METRICAS.sqlite
      .prepare("INSERT INTO contagem (dia, tipo, dimensao, valor, n) VALUES (?, ?, 'total', '', ?)")
      .run(hoje, 'login', 2);
    env.METRICAS.sqlite
      .prepare("INSERT INTO contagem (dia, tipo, dimensao, valor, n) VALUES (?, ?, 'total', '', ?)")
      .run(antesJanela, 'dia', 5);
    env.METRICAS.sqlite
      .prepare("INSERT INTO contagem (dia, tipo, dimensao, valor, n) VALUES (?, ?, 'total', '', ?)")
      .run(ontem, 'dia', 4);

    const r = await resumo(env, SENHA, '?dias=7');
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.primeiroDia).toBe(antigo);
    expect(j.totalLogins).toBe(5);
    expect(j.loginsAntes).toBe(3);
    expect(j.loginsPorDia).toEqual([{ dia: hoje, n: 2 }]);
    expect(j.loginsAntes + j.loginsPorDia.reduce((s, l) => s + l.n, 0)).toBe(j.totalLogins);
    expect(j.usoAnteriorTotal).toBe(5);
    expect(j.ativosPorDia).toEqual([{ dia: ontem, n: 4 }]);
  });
});
