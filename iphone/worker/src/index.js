// MaisUfac para iPhone: Worker sem armazenamento de dados pessoais e sem logs.
// Rotas: /portal/* e /eticket/* (repasse), /push/* (inscrição de notificações).
// Métricas: /metricas (aviso anônimo do Android, sem Origin, e do PWA), /metricas/resumo (com senha) e /metricas/painel
// (página que lê o resumo). Ver src/metricas.js e src/painel.js.
// Classroom: /google/* só troca e renova a autorização (ver src/google.js); o conteúdo vai do Google direto ao iPhone.
import { cancelar, dispararAgendados, inscrever } from './agenda.js';
import { desconectar, renovar, trocar } from './google.js';
import { dentroDe, dentroDoLimite, respostaMuitosPedidos } from './limite.js';
import { conferirLogin } from './login.js';
import { receberMetrica, resumoMetricas } from './metricas.js';
import { paginaDoPainel } from './painel.js';
import { listaDeOrigens } from './origens.js';
import { repassar } from './repasse.js';

/** ORIGENS="https://ufac-plus.pages.dev,*.ufac-plus.pages.dev" (+ ORIGENS_DEV só com DEV_LOCAL=1) */
export function origemPermitida(origem, env) {
  if (!origem) return false;
  let host;
  try {
    host = new URL(origem);
  } catch {
    return false;
  }
  return listaDeOrigens(env).some((o) => (o.startsWith('*.') ? host.protocol === 'https:' && host.hostname.endsWith(o.slice(1)) : o === origem));
}

function comCors(resposta, origem) {
  const r = new Response(resposta.body, resposta);
  r.headers.set('Access-Control-Allow-Origin', origem);
  r.headers.set('Access-Control-Expose-Headers', 'X-Sessao, X-Url-Final, Content-Disposition, X-Tentativas');
  r.headers.set('Vary', 'Origin');
  return r;
}

const INSCRICOES_POR_IP = 120; // mesmo número do wrangler.toml (o app reenvia a agenda a cada abertura)

async function lerJson(pedido) {
  try {
    return await pedido.json();
  } catch {
    return null;
  }
}

export default {
  async fetch(pedido, env) {
    const url = new URL(pedido.url);
    const origem = pedido.headers.get('Origin');

    // O app Android não manda Origin; então as métricas aceitam pedido sem Origin, mas nunca de outro site.
    // O painel é servido daqui mesmo; o navegador pode mandar a Origin do próprio Worker ao ler o resumo.
    const semOrigemDeFora = !origem || origem === url.origin;
    if (url.pathname === '/metricas/painel' && pedido.method === 'GET' && semOrigemDeFora) return paginaDoPainel();
    if (url.pathname === '/metricas/resumo' && pedido.method === 'GET' && semOrigemDeFora) return resumoMetricas(pedido, env);
    if (url.pathname === '/metricas' && !origem && pedido.method === 'POST') return receberMetrica(pedido, env);

    if (!origemPermitida(origem, env)) return new Response('Origem não permitida', { status: 403 });

    if (pedido.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origem,
          'Access-Control-Allow-Methods': 'GET, POST',
          'Access-Control-Allow-Headers': 'Content-Type, X-Sessao, X-Requested-With, X-Nova-Biblioteca',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
        },
      });
    }

    let resposta;
    if (url.pathname === '/metricas' && pedido.method === 'POST') {
      resposta = await receberMetrica(pedido, env);
    } else if (url.pathname.startsWith('/google/') && !(await dentroDoLimite(pedido, env))) {
      resposta = respostaMuitosPedidos();
    } else if (
      (url.pathname === '/push/inscrever' || url.pathname === '/push/cancelar') &&
      !(await dentroDe('push', pedido.headers.get('CF-Connecting-IP') ?? 'sem-ip', env.LIMITE_PUSH, INSCRICOES_POR_IP))
    ) {
      resposta = respostaMuitosPedidos();
    } else if (url.pathname === '/push/chave') {
      resposta = Response.json({ chave: env.VAPID_PUBLICA });
    } else if (url.pathname === '/push/inscrever' && pedido.method === 'POST') {
      resposta = await inscrever(env, await lerJson(pedido));
    } else if (url.pathname === '/push/cancelar' && pedido.method === 'POST') {
      resposta = await cancelar(env, await lerJson(pedido));
    } else if (url.pathname === '/google/trocar' && pedido.method === 'POST') {
      resposta = await trocar(env, await lerJson(pedido));
    } else if (url.pathname === '/google/renovar' && pedido.method === 'POST') {
      resposta = await renovar(env, await lerJson(pedido));
    } else if (url.pathname === '/google/desconectar' && pedido.method === 'POST') {
      resposta = await desconectar(env, await lerJson(pedido));
    } else {
      resposta = (await conferirLogin(pedido, env)) ?? (await repassar(pedido, env));
    }
    return comCors(resposta, origem);
  },

  async scheduled(evento, env, ctx) {
    ctx.waitUntil(dispararAgendados(env, evento.scheduledTime));
  },
};
