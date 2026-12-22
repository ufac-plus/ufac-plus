// Limite de pedidos por IP nas rotas /google/*, que gastam o client secret com o Google, no login e nas inscrições de push.
// Principal: binding de Rate Limiting da Cloudflare (LIMITE_GOOGLE em wrangler.toml, sem custo extra).
// Reserva: se o binding faltar ou falhar, um contador em memória por isolado. É só melhor-esforço:
// cada isolado da Cloudflare tem o seu, e ele zera quando o isolado é reciclado.

export const LIMITE_POR_MINUTO = 30; // mesmo número do wrangler.toml; folga para Wi-Fi da Ufac com muita gente no mesmo IP
const JANELA_MS = 60_000;
const MAX_IPS = 5000; // não deixa a memória crescer sem fim

const contadores = new Map(); // ip → { inicio, n }

export function limiteEmMemoria(ip, agora = Date.now(), maximo = LIMITE_POR_MINUTO) {
  const atual = contadores.get(ip);
  if (!atual || agora - atual.inicio >= JANELA_MS) {
    if (contadores.size >= MAX_IPS) {
      for (const [chave, c] of contadores) if (agora - c.inicio >= JANELA_MS) contadores.delete(chave);
      if (contadores.size >= MAX_IPS) contadores.clear();
    }
    contadores.set(ip, { inicio: agora, n: 1 });
    return true;
  }
  atual.n += 1;
  return atual.n <= maximo;
}

/** Só para os testes. */
export function zerarLimiteEmMemoria() {
  contadores.clear();
}

/** true = pode seguir. O IP só é usado como chave do contador; não é guardado nem registrado.
 *  `binding` escolhe o limite da Cloudflare (padrão: LIMITE_GOOGLE; as métricas usam LIMITE_METRICAS). */
export async function dentroDoLimite(pedido, env, binding = env.LIMITE_GOOGLE) {
  const ip = pedido.headers.get('CF-Connecting-IP') ?? 'sem-ip';
  if (binding?.limit) {
    try {
      const { success } = await binding.limit({ key: ip });
      return success;
    } catch {
      // binding fora do ar: cai no contador em memória em vez de liberar tudo
    }
  }
  return limiteEmMemoria(ip);
}

/** Como dentroDoLimite, com chave e máximo próprios. O nome separa os contadores: um limite não gasta o do outro. */
export async function dentroDe(nome, chave, binding, maximo) {
  if (binding?.limit) {
    try {
      return (await binding.limit({ key: chave })).success;
    } catch {
      // cai no contador em memória
    }
  }
  return limiteEmMemoria(`${nome}:${chave}`, Date.now(), maximo);
}

export function respostaMuitosPedidos() {
  return Response.json(
    { erro: 'muitos_pedidos', mensagem: 'Muitos pedidos seguidos. Espere um minuto e tente de novo.' },
    { status: 429, headers: { 'Retry-After': '60' } },
  );
}
