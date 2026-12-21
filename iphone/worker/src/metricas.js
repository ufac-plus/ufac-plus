// Métricas anônimas de uso (issue #25), do Android (APK e web) e do iPhone.
// O app manda no máximo um aviso 'dia' por dia e um aviso 'login' por instalação. Aqui cada aviso
// vira só +1 em contadores do dia (tabela contagem, banco D1 METRICAS). Nada identifica a pessoa:
// sem ID, sem IP, sem horário. Curso e período só são cruzados entre si, nunca com outro campo.
import { dentroDoLimite, respostaMuitosPedidos } from './limite.js';

const TIPOS = ['dia', 'login'];
// 'android' é o APK; 'android-web' é o app da web aberto num Android.
const PLATAFORMAS = ['android', 'iphone', 'android-web'];
const PERFIS = ['aluno', 'professor'];
export const AREAS = ['inicio', 'horarios', 'notas', 'biblioteca', 'ru', 'qr', 'recarga', 'historico', 'relatorios', 'classroom', 'editais', 'mapa', 'turmas'];
const DIMENSOES = ['total', 'plataforma', 'versao', 'perfil', 'curso', 'curso_periodo', 'area'];

const CURSO_VALIDO = /^[\p{L}\p{M} ().,'/-]+$/u; // sem números: nada de matrícula ou CPF por engano

function curso(texto) {
  if (typeof texto !== 'string') return undefined;
  const limpo = texto.replace(/\s+/g, ' ').trim();
  return limpo && limpo.length <= 80 && CURSO_VALIDO.test(limpo) ? limpo : undefined;
}

function periodo(valor) {
  const n = typeof valor === 'number' ? valor : Number.parseInt(String(valor ?? '').match(/^\s*(\d{1,2})\s*[º°ª]?\s*$/)?.[1], 10);
  return Number.isInteger(n) && n >= 1 && n <= 20 ? n : undefined;
}

/** Devolve só os campos permitidos, já limpos, ou null se o aviso não serve. */
export function validarEvento(corpo) {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return null;
  const { tipo, plataforma, perfil } = corpo;
  if (!TIPOS.includes(tipo) || !PLATAFORMAS.includes(plataforma) || !PERFIS.includes(perfil)) return null;
  const e = {
    tipo,
    plataforma,
    versao: typeof corpo.versao === 'string' && /^\d{1,3}(\.\d{1,3}){0,3}$/.test(corpo.versao) ? corpo.versao : 'outra',
    perfil,
  };
  const c = curso(corpo.curso);
  if (c) e.curso = c;
  const p = periodo(corpo.periodo);
  if (p) e.periodo = p;
  if (tipo === 'dia') e.areas = [...new Set(Array.isArray(corpo.areas) ? corpo.areas.filter((a) => AREAS.includes(a)) : [])].sort();
  return e;
}

/** Os contadores que um aviso soma: [dimensão, valor]. */
export function contadoresDe(e) {
  const lista = [
    ['total', ''],
    ['plataforma', e.plataforma],
    ['versao', `${e.plataforma} ${e.versao}`],
    ['perfil', e.perfil],
  ];
  if (e.curso) {
    lista.push(['curso', e.curso]);
    if (e.periodo) lista.push(['curso_periodo', `${e.curso} · ${e.periodo}º`]);
  }
  for (const a of e.areas ?? []) lista.push(['area', a]);
  return lista;
}

/** AAAA-MM-DD no fuso do Acre (UTC-5, sem horário de verão). */
export function diaEmRioBranco(data = new Date()) {
  return new Date(data.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
}

const SOMAR =
  'INSERT INTO contagem (dia, tipo, dimensao, valor, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT (dia, tipo, dimensao, valor) DO UPDATE SET n = n + 1';

export async function receberMetrica(pedido, env) {
  if (!env.METRICAS) return new Response(null, { status: 503 });
  if (!(await dentroDoLimite(pedido, env, env.LIMITE_METRICAS))) return respostaMuitosPedidos();
  let corpo;
  try {
    corpo = await pedido.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const e = validarEvento(corpo);
  if (!e) return new Response(null, { status: 400 });
  const dia = diaEmRioBranco();
  await env.METRICAS.batch(contadoresDe(e).map(([d, v]) => env.METRICAS.prepare(SOMAR).bind(dia, e.tipo, d, v)));
  return new Response(null, { status: 204 });
}

function senhaConfere(pedido, env) {
  const esperado = env.METRICAS_SENHA;
  const recebido = (pedido.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!esperado || recebido.length !== esperado.length) return false;
  let dif = 0;
  for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ recebido.charCodeAt(i);
  return dif === 0;
}

const agrupar = (linhas, dimensao) =>
  Object.fromEntries(linhas.filter((l) => l.dimensao === dimensao).map((l) => [l.valor, l.n]));

/** Totais dos últimos ?dias= (padrão 30, até 400). Pede Authorization: Bearer METRICAS_SENHA. */
export async function resumoMetricas(pedido, env) {
  if (!senhaConfere(pedido, env)) return new Response('Senha errada', { status: 401 });
  if (!env.METRICAS) return new Response(null, { status: 503 });
  const dias = Math.min(Math.max(Number.parseInt(new URL(pedido.url).searchParams.get('dias'), 10) || 30, 1), 400);
  const agora = Date.now();
  const ate = diaEmRioBranco(new Date(agora));
  const de = diaEmRioBranco(new Date(agora - (dias - 1) * 86_400_000));
  const ateAnterior = diaEmRioBranco(new Date(agora - dias * 86_400_000));
  const deAnterior = diaEmRioBranco(new Date(agora - (2 * dias - 1) * 86_400_000));

  const logins = (
    await env.METRICAS.prepare("SELECT dimensao, valor, SUM(n) AS n FROM contagem WHERE tipo = 'login' GROUP BY dimensao, valor").all()
  ).results;
  const uso = (
    await env.METRICAS.prepare("SELECT dimensao, valor, SUM(n) AS n FROM contagem WHERE tipo = 'dia' AND dia BETWEEN ? AND ? GROUP BY dimensao, valor")
      .bind(de, ate)
      .all()
  ).results;
  const porDia = (
    await env.METRICAS.prepare("SELECT dia, n FROM contagem WHERE tipo = 'dia' AND dimensao = 'total' AND dia BETWEEN ? AND ? ORDER BY dia")
      .bind(de, ate)
      .all()
  ).results;
  const loginsNoPeriodo = (
    await env.METRICAS.prepare("SELECT dia, n FROM contagem WHERE tipo = 'login' AND dimensao = 'total' AND dia BETWEEN ? AND ? ORDER BY dia")
      .bind(de, ate)
      .all()
  ).results;
  const loginsAntesRows = (
    await env.METRICAS.prepare("SELECT SUM(n) AS n FROM contagem WHERE tipo = 'login' AND dimensao = 'total' AND dia < ?")
      .bind(de)
      .all()
  ).results;
  const usoAnteriorRows = (
    await env.METRICAS.prepare("SELECT SUM(n) AS n FROM contagem WHERE tipo = 'dia' AND dimensao = 'total' AND dia BETWEEN ? AND ?")
      .bind(deAnterior, ateAnterior)
      .all()
  ).results;
  const inicioRows = (
    await env.METRICAS.prepare('SELECT MIN(dia) AS dia FROM contagem').all()
  ).results;

  return Response.json(
    {
      periodo: { de, ate, dias, deAnterior, ateAnterior },
      primeiroDia: inicioRows[0]?.dia ?? null,
      totalLogins: logins.find((l) => l.dimensao === 'total')?.n ?? 0,
      loginsAntes: loginsAntesRows[0]?.n ?? 0,
      loginsPorDia: loginsNoPeriodo.map((l) => ({ dia: l.dia, n: l.n })),
      loginsPor: Object.fromEntries(
        ['plataforma', 'perfil', 'curso', 'curso_periodo', 'versao'].map((d) => [d, agrupar(logins, d)]),
      ),
      ativosPorDia: porDia.map((l) => ({ dia: l.dia, n: l.n })),
      usoAnteriorTotal: usoAnteriorRows[0]?.n ?? 0,
      // Soma de pessoas-dia no período (quem usou em 3 dias conta 3).
      usoPor: Object.fromEntries(DIMENSOES.filter((d) => d !== 'total').map((d) => [d, agrupar(uso, d)])),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
