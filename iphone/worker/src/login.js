// Limite das tentativas de login. Sem ele, dava para testar senhas de alunos sem parar pelo Worker,
// e a Ufac veria só os endereços da Cloudflare (e poderia bloquear o app inteiro).
// Conta só por aparelho (o endereço IP da conexão), com folga porque o Wi-Fi da Ufac junta muita gente.
// O CPF não é lido nem usado em contador nenhum (decisão de 22/12/2026: dado pessoal não passa por algo nosso).
import { dentroDe, respostaMuitosPedidos } from './limite.js';

export const LOGINS_POR_IP = 120; // mesmo número do wrangler.toml

const recusar = (status, texto) => new Response(texto, { status, headers: { 'Cache-Control': 'no-store' } });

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
  // O app só envia login por POST. Um GET no login do Portal fugiria do limite.
  if (pedido.method !== 'POST') return recusar(405, 'Método não permitido');

  const ip = pedido.headers.get('CF-Connecting-IP') ?? 'sem-ip';
  return (await dentroDe('login-ip', ip, env.LIMITE_LOGIN_IP, LOGINS_POR_IP)) ? null : respostaMuitosPedidos();
}
