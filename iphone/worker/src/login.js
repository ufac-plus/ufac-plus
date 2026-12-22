// Limite das tentativas de login. Sem ele, dava para testar senhas de alunos sem parar pelo Worker,
// e a Ufac veria só os endereços da Cloudflare (e poderia bloquear o app inteiro).
// Dois limites por minuto: por IP (com folga, o Wi-Fi da Ufac junta muita gente) e por CPF.
// O CPF nunca vira chave do contador: vai só um resumo (HMAC) que não dá para desfazer sem o segredo do Worker.
import { deBase64Url, paraBase64Url, utf8 } from './base64.js';
import { dentroDe, respostaMuitosPedidos } from './limite.js';

export const LOGINS_POR_IP = 120; // mesmos números do wrangler.toml
export const LOGINS_POR_CPF = 6;
const MAX_CORPO = 64 * 1024;

const recusar = (status, texto) => new Response(texto, { status, headers: { 'Cache-Control': 'no-store' } });

async function resumo(texto, segredo) {
  const chave = await crypto.subtle.importKey('raw', deBase64Url(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return paraBase64Url(await crypto.subtle.sign('HMAC', chave, utf8(`login:${texto}`)));
}

/** null = pode seguir (ou não é login). Senão, a resposta que barra o pedido. */
export async function conferirLogin(pedido, env) {
  const url = new URL(pedido.url);
  let caminho;
  try {
    caminho = decodeURIComponent(url.pathname).toLowerCase(); // "%6A_security_check" também é login
  } catch {
    return recusar(400, 'Endereço inválido');
  }
  const doPortal = caminho.includes('j_security_check');
  if (!doPortal && !(pedido.method === 'POST' && caminho.includes('login'))) return null;
  // O app só envia login por POST, como formulário comum. Outro formato esconderia o CPF do limite.
  if (pedido.method !== 'POST') return recusar(405, 'Método não permitido');
  if (!/^application\/x-www-form-urlencoded\b/i.test(pedido.headers.get('Content-Type') ?? '')) return recusar(400, 'Login inválido');

  const ip = pedido.headers.get('CF-Connecting-IP') ?? 'sem-ip';
  if (!(await dentroDe('login-ip', ip, env.LIMITE_LOGIN_IP, LOGINS_POR_IP))) return respostaMuitosPedidos();

  const corpo = await pedido.clone().arrayBuffer();
  if (corpo.byteLength > MAX_CORPO) return recusar(413, 'Pedido grande demais');
  // Exatamente um CPF, só no corpo: repetido ou no endereço, a Ufac poderia ler um e o limite contar outro.
  const campo = doPortal ? 'j_username' : 'cpf';
  const valores = new URLSearchParams(new TextDecoder().decode(corpo)).getAll(campo);
  const cpf = valores.length === 1 ? valores[0].replace(/\D/g, '') : '';
  if (cpf.length !== 11 || url.searchParams.has(campo)) return recusar(400, 'Login inválido');

  // As senhas do Portal e do eTICKET são separadas; os contadores também.
  const chave = await resumo(`${doPortal ? 'portal' : 'eticket'}:${cpf}`, env.SESSAO_CHAVE);
  return (await dentroDe('login-cpf', chave, env.LIMITE_LOGIN_CPF, LOGINS_POR_CPF)) ? null : respostaMuitosPedidos();
}
