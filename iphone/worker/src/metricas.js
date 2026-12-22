// Métricas anônimas de uso (issue #25), do Android e do iPhone.
// Cada aparelho é contado uma única vez: o app sorteia um número aleatório de 256 bits (sem ligação com o
// CPF; até 22/12/2026 era tirado do CPF, e dava para voltar ao CPF testando todos) e o apaga no "Sair".
// O Worker aplica HMAC-SHA256 com segredo próprio e escopo separado por dimensão (e por área), impedindo
// qualquer cruzamento SQL entre dimensões no banco D1.
import { dentroDoLimite, respostaMuitosPedidos } from './limite.js';

const TIPOS = ['dia', 'login'];
const PLATAFORMAS = ['android', 'iphone'];
const PERFIS = ['aluno', 'professor'];
export const AREAS = ['inicio', 'horarios', 'notas', 'biblioteca', 'ru', 'qr', 'recarga', 'historico', 'relatorios', 'classroom', 'editais', 'mapa', 'turmas'];
const DIMENSOES = ['total', 'plataforma', 'versao', 'perfil', 'curso', 'curso_periodo', 'area'];
const DIMENSOES_USUARIO = ['plataforma', 'versao', 'perfil', 'curso', 'curso_periodo'];

const CURSO_VALIDO = /^[\p{L}\p{M} ().,'/-]+$/u; // sem números: nada de matrícula ou CPF por engano
const CONTA_VALIDA = /^[0-9a-f]{64}$/;
const RETENCAO_PRESENCA_DIAS = 405;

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
  let conta;
  if (corpo.conta !== undefined && corpo.conta !== null) {
    if (typeof corpo.conta !== 'string' || !CONTA_VALIDA.test(corpo.conta)) return null;
    conta = corpo.conta;
  }
  const e = {
    tipo,
    plataforma,
    versao: typeof corpo.versao === 'string' && /^\d{1,3}(\.\d{1,3}){0,3}$/.test(corpo.versao) ? corpo.versao : 'outra',
    perfil,
  };
  if (conta) {
    e.conta = conta;
    if (corpo.loginJaContado === true) e.loginJaContado = true;
  }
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

const enc = new TextEncoder();

async function importarChaveHmac(segredo) {
  return crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function seloDe(chaveHmac, escopo, conta) {
  const mac = await crypto.subtle.sign('HMAC', chaveHmac, enc.encode(`maisufac:v1:${escopo}:${conta}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const SOMAR =
  'INSERT INTO contagem (dia, tipo, dimensao, valor, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT (dia, tipo, dimensao, valor) DO UPDATE SET n = n + 1';

const UPSERT_USUARIO =
  'INSERT INTO usuario_dimensao (dimensao, selo, valor, primeiro_dia, legado) VALUES (?, ?, ?, ?, ?) ON CONFLICT (dimensao, selo) DO UPDATE SET valor = excluded.valor';

const MARCAR_PRESENCA =
  'INSERT OR IGNORE INTO presenca_dimensao (dia, dimensao, valor, selo) VALUES (?, ?, ?, ?)';

const EXPURGAR_PRESENCA = 'DELETE FROM presenca_dimensao WHERE dia < ?';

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

  if (!e.conta) {
    await env.METRICAS.batch(contadoresDe(e).map(([d, v]) => env.METRICAS.prepare(SOMAR).bind(dia, e.tipo, d, v)));
    return new Response(null, { status: 204 });
  }

  if (!env.METRICAS_SEGREDO) return new Response(null, { status: 503 });
  const chaveHmac = await importarChaveHmac(env.METRICAS_SEGREDO);
  const legado = e.loginJaContado ? 1 : 0;
  const contadores = contadoresDe(e);
  const baseUsuario = contadores.filter(([d]) => d !== 'area');

  const selosUsuario = await Promise.all(
    baseUsuario.map(async ([d, v]) => [d, v, await seloDe(chaveHmac, `u:${d}`, e.conta)]),
  );
  const comandos = selosUsuario.map(([d, v, selo]) =>
    env.METRICAS.prepare(UPSERT_USUARIO).bind(d, selo, v, dia, legado),
  );

  if (e.tipo === 'dia') {
    const selosPresenca = await Promise.all(
      contadores.map(async ([d, v]) => [d, v, await seloDe(chaveHmac, d === 'area' ? `p:area:${v}` : `p:${d}`, e.conta)]),
    );
    for (const [d, v, selo] of selosPresenca) {
      comandos.push(env.METRICAS.prepare(MARCAR_PRESENCA).bind(dia, d, v, selo));
    }
    const limiteRetencao = diaEmRioBranco(new Date(Date.now() - RETENCAO_PRESENCA_DIAS * 86_400_000));
    comandos.push(env.METRICAS.prepare(EXPURGAR_PRESENCA).bind(limiteRetencao));
  }

  await env.METRICAS.batch(comandos);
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

/**
 * Reconcilia os totais legados (`contagem`, `tipo='login'`) com os usuários migrados (`legado=1` em `usuario_dimensao`)
 * e soma os novos usuários únicos (`legado=0`), sem inflar o total quando uma conta muda de versão, período ou plataforma.
 */
export function reconciliarDimensao(mapaLegado = {}, mapaMigrado = {}, mapaNovos = {}) {
  const totalLeg = Object.values(mapaLegado).reduce((s, n) => s + (Number(n) || 0), 0);
  const totalMig = Object.values(mapaMigrado).reduce((s, n) => s + (Number(n) || 0), 0);
  const alvoRestante = Math.max(0, totalLeg - totalMig);

  const chaves = new Set([...Object.keys(mapaLegado), ...Object.keys(mapaMigrado), ...Object.keys(mapaNovos)]);
  const sobraBruta = new Map();
  let somaSobra = 0;
  for (const k of chaves) {
    const s = Math.max(0, (Number(mapaLegado[k]) || 0) - (Number(mapaMigrado[k]) || 0));
    if (s > 0) {
      sobraBruta.set(k, s);
      somaSobra += s;
    }
  }

  const sobraFinal = new Map();
  if (alvoRestante > 0 && somaSobra > 0) {
    if (somaSobra <= alvoRestante) {
      for (const [k, s] of sobraBruta.entries()) sobraFinal.set(k, s);
    } else {
      // Redução proporcional com método dos maiores restos para somar exatamente alvoRestante.
      let alocado = 0;
      const restos = [];
      for (const [k, s] of sobraBruta.entries()) {
        const exato = (s / somaSobra) * alvoRestante;
        const piso = Math.floor(exato);
        sobraFinal.set(k, piso);
        alocado += piso;
        restos.push({ k, resto: exato - piso, orig: s });
      }
      restos.sort((a, b) => b.resto - a.resto || b.orig - a.orig || a.k.localeCompare(b.k));
      for (let i = 0; i < alvoRestante - alocado; i++) {
        const k = restos[i].k;
        sobraFinal.set(k, (sobraFinal.get(k) || 0) + 1);
      }
    }
  }

  const out = {};
  for (const k of chaves) {
    const total = (Number(mapaNovos[k]) || 0) + (Number(mapaMigrado[k]) || 0) + (sobraFinal.get(k) || 0);
    if (total > 0) out[k] = total;
  }
  return out;
}

const combinarDiaMapas = (linhasA, linhasB) => {
  const mapa = new Map();
  for (const l of [...linhasA, ...linhasB]) {
    if (l.dia) mapa.set(l.dia, (mapa.get(l.dia) || 0) + (Number(l.n) || 0));
  }
  return [...mapa.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([dia, n]) => ({ dia, n }));
};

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

  const [
    legadoLogins,
    novosPorDim,
    migradosPorDim,
    uTotais,
    novosPorDia,
    legadoLoginsNoPeriodo,
    novosAntesRows,
    legadoLoginsAntesRows,
    presencaPorDia,
    legadoPorDia,
    unicosPeriodoRows,
    unicosAnteriorRows,
    picoLegadoAnteriorRows,
    presencaDimRows,
    presencaAreaRows,
    legadoPicoDimRows,
    inicioContagemRows,
    inicioUsuarioRows,
  ] = await Promise.all([
    env.METRICAS.prepare("SELECT dimensao, valor, SUM(n) AS n FROM contagem WHERE tipo = 'login' GROUP BY dimensao, valor").all(),
    env.METRICAS.prepare("SELECT dimensao, valor, COUNT(*) AS n FROM usuario_dimensao WHERE legado = 0 AND dimensao != 'total' GROUP BY dimensao, valor").all(),
    env.METRICAS.prepare("SELECT dimensao, valor, COUNT(*) AS n FROM usuario_dimensao WHERE legado = 1 AND dimensao != 'total' GROUP BY dimensao, valor").all(),
    env.METRICAS.prepare("SELECT legado, COUNT(*) AS n FROM usuario_dimensao WHERE dimensao = 'total' GROUP BY legado").all(),
    env.METRICAS.prepare("SELECT primeiro_dia AS dia, COUNT(*) AS n FROM usuario_dimensao WHERE dimensao = 'total' AND legado = 0 AND primeiro_dia BETWEEN ? AND ? GROUP BY primeiro_dia ORDER BY primeiro_dia").bind(de, ate).all(),
    env.METRICAS.prepare("SELECT dia, n FROM contagem WHERE tipo = 'login' AND dimensao = 'total' AND dia BETWEEN ? AND ? ORDER BY dia").bind(de, ate).all(),
    env.METRICAS.prepare("SELECT COUNT(*) AS n FROM usuario_dimensao WHERE dimensao = 'total' AND legado = 0 AND primeiro_dia < ?").bind(de).all(),
    env.METRICAS.prepare("SELECT SUM(n) AS n FROM contagem WHERE tipo = 'login' AND dimensao = 'total' AND dia < ?").bind(de).all(),
    env.METRICAS.prepare("SELECT dia, COUNT(DISTINCT selo) AS n FROM presenca_dimensao WHERE dimensao = 'total' AND dia BETWEEN ? AND ? GROUP BY dia ORDER BY dia").bind(de, ate).all(),
    env.METRICAS.prepare("SELECT dia, n FROM contagem WHERE tipo = 'dia' AND dimensao = 'total' AND dia BETWEEN ? AND ? ORDER BY dia").bind(de, ate).all(),
    env.METRICAS.prepare("SELECT COUNT(DISTINCT selo) AS n FROM presenca_dimensao WHERE dimensao = 'total' AND dia BETWEEN ? AND ?").bind(de, ate).all(),
    env.METRICAS.prepare("SELECT COUNT(DISTINCT selo) AS n FROM presenca_dimensao WHERE dimensao = 'total' AND dia BETWEEN ? AND ?").bind(deAnterior, ateAnterior).all(),
    env.METRICAS.prepare("SELECT MAX(n) AS n FROM contagem WHERE tipo = 'dia' AND dimensao = 'total' AND dia BETWEEN ? AND ?").bind(deAnterior, ateAnterior).all(),
    env.METRICAS.prepare("SELECT dimensao, valor, COUNT(*) AS n FROM (SELECT dimensao, valor, MAX(dia) FROM presenca_dimensao WHERE dia BETWEEN ? AND ? AND dimensao IN ('plataforma', 'versao', 'perfil', 'curso', 'curso_periodo') GROUP BY dimensao, selo) GROUP BY dimensao, valor").bind(de, ate).all(),
    env.METRICAS.prepare("SELECT valor, COUNT(DISTINCT selo) AS n FROM presenca_dimensao WHERE dimensao = 'area' AND dia BETWEEN ? AND ? GROUP BY valor").bind(de, ate).all(),
    env.METRICAS.prepare("SELECT dimensao, valor, MAX(n) AS n FROM contagem WHERE tipo = 'dia' AND dia BETWEEN ? AND ? GROUP BY dimensao, valor").bind(de, ate).all(),
    env.METRICAS.prepare('SELECT MIN(dia) AS dia FROM contagem').all(),
    env.METRICAS.prepare("SELECT MIN(primeiro_dia) AS dia FROM usuario_dimensao WHERE dimensao = 'total'").all(),
  ]);

  const legadoLoginTotal = legadoLogins.results.find((l) => l.dimensao === 'total')?.n ?? 0;
  const uNovosTotal = uTotais.results.find((l) => l.legado === 0)?.n ?? 0;
  const uMigradosTotal = uTotais.results.find((l) => l.legado === 1)?.n ?? 0;
  const totalLogins = uNovosTotal + Math.max(legadoLoginTotal, uMigradosTotal);

  const loginsPorDia = combinarDiaMapas(novosPorDia.results, legadoLoginsNoPeriodo.results);
  const novosAntes = novosAntesRows.results[0]?.n ?? 0;
  const legadoAntes = legadoLoginsAntesRows.results[0]?.n ?? 0;
  const loginsAntes = novosAntes + legadoAntes + Math.max(0, uMigradosTotal - legadoLoginTotal);

  const loginsPor = Object.fromEntries(
    DIMENSOES_USUARIO.map((d) => [
      d,
      reconciliarDimensao(
        agrupar(legadoLogins.results, d),
        agrupar(migradosPorDim.results, d),
        agrupar(novosPorDim.results, d),
      ),
    ]),
  );

  const ativosPorDia = combinarDiaMapas(presencaPorDia.results, legadoPorDia.results);
  const unicosPeriodo = unicosPeriodoRows.results[0]?.n ?? 0;
  const picoDiaPeriodo = ativosPorDia.reduce((m, l) => Math.max(m, l.n), 0);
  const ativosNoPeriodo = Math.max(unicosPeriodo, picoDiaPeriodo);

  const unicosAnterior = unicosAnteriorRows.results[0]?.n ?? 0;
  const picoLegadoAnterior = picoLegadoAnteriorRows.results[0]?.n ?? 0;
  const ativosAnterior = Math.max(unicosAnterior, picoLegadoAnterior);

  const usoUnicos = [
    ...presencaDimRows.results,
    ...presencaAreaRows.results.map((l) => ({ dimensao: 'area', valor: l.valor, n: l.n })),
  ];
  const usoPor = Object.fromEntries(
    DIMENSOES.filter((d) => d !== 'total').map((d) => {
      const mapaU = agrupar(usoUnicos, d);
      const mapaL = agrupar(legadoPicoDimRows.results, d);
      const combinado = {};
      for (const k of new Set([...Object.keys(mapaU), ...Object.keys(mapaL)])) {
        const n = Math.max(mapaU[k] || 0, mapaL[k] || 0);
        if (n > 0) combinado[k] = n;
      }
      return [d, combinado];
    }),
  );

  const datasInicio = [inicioContagemRows.results[0]?.dia, inicioUsuarioRows.results[0]?.dia].filter(Boolean).sort();
  const primeiroDia = datasInicio[0] ?? null;

  return Response.json(
    {
      periodo: { de, ate, dias, deAnterior, ateAnterior },
      primeiroDia,
      totalLogins,
      loginsAntes,
      loginsPorDia,
      loginsPor,
      ativosPorDia,
      ativosNoPeriodo,
      ativosAnterior,
      usoAnteriorTotal: ativosAnterior,
      usoPor,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
