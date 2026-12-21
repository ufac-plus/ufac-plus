// Falhas achadas na auditoria de 19/12/2026: inscrição falsa parava os avisos de todos, o Worker mandava pedidos
// a qualquer endereço e o login não tinha limite de tentativas.
import { readFileSync } from 'node:fs';
import { createECDH } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { chaveDe, dispararAgendados, inscrever, servicoDePush } from '../src/agenda.js';
import { paraBase64Url } from '../src/base64.js';
import worker from '../src/index.js';
import { zerarLimiteEmMemoria } from '../src/limite.js';
import { LOGINS_POR_CPF, LOGINS_POR_IP } from '../src/login.js';

const PROD = 'https://ufac-plus-ios.pages.dev';
const FIM = Date.UTC(2026, 10, 9, 23, 45);
const auth = paraBase64Url(new Uint8Array(16));
const navegador = createECDH('prime256v1');
navegador.generateKeys();
const p256dh = paraBase64Url(navegador.getPublicKey());

async function ambiente() {
  const kv = new Map();
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  return {
    kv,
    ORIGENS: PROD,
    SESSAO_CHAVE: paraBase64Url(crypto.getRandomValues(new Uint8Array(32))),
    VAPID_PUBLICA: paraBase64Url(await crypto.subtle.exportKey('raw', par.publicKey)),
    VAPID_PRIVADA: (await crypto.subtle.exportKey('jwk', par.privateKey)).d,
    VAPID_ASSUNTO: 'https://x.dev',
    INSCRICOES: {
      put: async (k, v) => kv.set(k, v),
      get: async (k) => JSON.parse(kv.get(k) ?? 'null'),
      delete: async (k) => kv.delete(k),
      list: async () => ({ keys: [...kv.keys()].sort().map((name) => ({ name })), list_complete: true }),
    },
  };
}
const agenda = (n = 1) => ({ unicos: Array.from({ length: n }, (_, i) => ({ em: FIM / 60000, t: 'aula', r: String(i) })) });
const inscricao = (endpoint, chave = p256dh) => ({ endpoint, keys: { p256dh: chave, auth } });

describe('inscrição de push', () => {
  test('só os serviços de push dos navegadores', () => {
    for (const e of ['https://web.push.apple.com/a', 'https://fcm.googleapis.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://wns2-by3p.notify.windows.com/w/?token=a']) expect(servicoDePush(e)).toBe(true);
    for (const e of ['https://vitima.example/a', 'http://web.push.apple.com/a', 'https://web.push.apple.com.evil.dev/a', 'https://evilpush.apple.com/a', 'https://web.push.apple.com@evil.dev/a', 'https://web.push.apple.com:8443/a', 'nada', undefined]) expect(servicoDePush(e)).toBe(false);
  });

  test('recusa endereço de fora e chave que não serve', async () => {
    const env = await ambiente();
    const foraDaCurva = paraBase64Url(new Uint8Array(65).fill(4));
    for (const i of [inscricao('https://vitima.example/a'), inscricao('https://web.push.apple.com/a', 'AAAA'), inscricao('https://web.push.apple.com/a', foraDaCurva)]) {
      expect((await inscrever(env, { inscricao: i, agenda: agenda() })).status).toBe(400);
    }
    expect(env.kv.size).toBe(0);
  });

  test('inscrição ruim já guardada sai do KV e os outros recebem o aviso', async () => {
    const env = await ambiente();
    env.kv.set('i:0', JSON.stringify({ inscricao: inscricao('https://web.push.apple.com/ruim', 'AAAA'), agenda: agenda() }));
    env.kv.set('i:00', JSON.stringify({ inscricao: inscricao('https://vitima.example/a'), agenda: agenda() }));
    for (const a of ['a', 'b']) await inscrever(env, { inscricao: inscricao(`https://web.push.apple.com/${a}`), agenda: agenda() });
    const vistos = [];
    expect(await dispararAgendados(env, FIM, async (u) => (vistos.push(u), new Response('', { status: 201 })))).toBe(2);
    expect(vistos.sort()).toEqual(['https://web.push.apple.com/a', 'https://web.push.apple.com/b']);
    expect(env.kv.size).toBe(2);
  });

  test('falha de rede num envio não para a fila nem apaga a inscrição', async () => {
    const env = await ambiente();
    for (const a of ['a', 'b', 'c']) await inscrever(env, { inscricao: inscricao(`https://web.push.apple.com/${a}`), agenda: agenda() });
    const buscar = async (u) => { if (u.endsWith('/b')) throw new TypeError('caiu'); return new Response('', { status: 201 }); };
    expect(await dispararAgendados(env, FIM, buscar)).toBe(2);
    expect(env.kv.has(await chaveDe('https://web.push.apple.com/b'))).toBe(true);
  });

  test('no máximo 5 avisos por pessoa em cada ciclo', async () => {
    const env = await ambiente();
    await inscrever(env, { inscricao: inscricao('https://web.push.apple.com/a'), agenda: agenda(200) });
    expect(await dispararAgendados(env, FIM, async () => new Response('', { status: 201 }))).toBe(5);
  });

  test('limite por IP', async () => {
    const r = await worker.fetch(new Request('https://w.dev/push/inscrever', { method: 'POST', headers: { Origin: PROD }, body: '{}' }), { ...(await ambiente()), LIMITE_PUSH: { limit: async () => ({ success: false }) } });
    expect(r.status).toBe(429);
  });
});

describe('limite de tentativas de login', () => {
  let env, ufac;
  beforeEach(async () => {
    zerarLimiteEmMemoria();
    env = await ambiente();
    ufac = vi.fn(async () => new Response('login'));
    vi.stubGlobal('fetch', ufac);
  });
  afterEach(() => vi.unstubAllGlobals());

  const PORTAL = '/portal/aluno/j_security_check';
  const cpfN = (n) => String(n).padStart(11, '0');
  const mandar = (caminho, body, { ip = '203.0.113.7', tipo = 'application/x-www-form-urlencoded', method = 'POST' } = {}) =>
    worker.fetch(new Request(`https://w.dev${caminho}`, { method, headers: { Origin: PROD, 'CF-Connecting-IP': ip, 'Content-Type': tipo }, body }), env);

  test('o mesmo CPF para, mesmo trocando de IP; o eTICKET e outro CPF seguem', async () => {
    for (let i = 0; i < LOGINS_POR_CPF; i++) expect((await mandar(PORTAL, `j_username=${cpfN(1)}&j_password=${i}`, { ip: `ip${i}` })).status).toBe(200);
    const barrado = await mandar(PORTAL, `j_username=${cpfN(1)}&j_password=x`, { ip: 'outro' });
    expect(barrado.status).toBe(429);
    expect(barrado.headers.get('Access-Control-Allow-Origin')).toBe(PROD);
    expect(ufac).toHaveBeenCalledTimes(LOGINS_POR_CPF);
    expect((await mandar('/eticket/login/', 'cpf=000.000.000-01&password=x')).status).toBe(200);
    expect((await mandar(PORTAL, `j_username=${cpfN(2)}&j_password=x`)).status).toBe(200);
  });

  test('o mesmo IP para, mesmo trocando de CPF', async () => {
    for (let i = 0; i < LOGINS_POR_IP; i++) await mandar(PORTAL, `j_username=${cpfN(i)}&j_password=x`);
    expect((await mandar(PORTAL, `j_username=${cpfN(999)}&j_password=x`)).status).toBe(429);
    expect(ufac).toHaveBeenCalledTimes(LOGINS_POR_IP);
  });

  test('atalhos para fugir do limite não chegam à Ufac', async () => {
    const c = `j_username=${cpfN(1)}&j_password=x`;
    expect((await mandar(`${PORTAL}?${c}`, undefined, { method: 'GET' })).status).toBe(405);
    expect((await mandar(`${PORTAL}?j_username=${cpfN(3)}`, c)).status).toBe(400);
    expect((await mandar(PORTAL, `${c}&j_username=${cpfN(2)}`)).status).toBe(400);
    expect((await mandar(PORTAL, c, { tipo: 'text/plain' })).status).toBe(400);
    expect((await mandar('/eticket/login/', 'password=x')).status).toBe(400);
    expect((await mandar('/portal/aluno/%6A_security_check;x=1', 'j_password=x')).status).toBe(400);
    expect(ufac).not.toHaveBeenCalled();
  });

  test('ler páginas (inclusive a de login) não gasta o limite', async () => {
    const limit = vi.fn(async () => ({ success: false }));
    Object.assign(env, { LIMITE_LOGIN_IP: { limit }, LIMITE_LOGIN_CPF: { limit } });
    expect((await mandar('/eticket/login/', undefined, { method: 'GET' })).status).toBe(200);
    expect((await mandar('/portal/aluno/index.action', undefined, { method: 'GET' })).status).toBe(200);
    expect(limit).not.toHaveBeenCalled();
  });

  test('o CPF não aparece na chave do contador e a senha segue intacta para a Ufac', async () => {
    const limit = vi.fn(async () => ({ success: true }));
    env.LIMITE_LOGIN_CPF = { limit };
    await mandar(PORTAL, `j_username=${cpfN(12345)}&j_password=a%26b%2B`);
    expect(limit.mock.calls[0][0].key).toMatch(/^[\w-]{43}$/);
    expect(new TextDecoder().decode(ufac.mock.calls[0][1].body)).toBe(`j_username=${cpfN(12345)}&j_password=a%26b%2B`);
  });

  test('wrangler.toml tem os mesmos números', () => {
    const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
    expect(toml).toMatch(new RegExp(`"LIMITE_LOGIN_IP"\\s+namespace_id = "\\d+"\\s+simple = \\{ limit = ${LOGINS_POR_IP}, period = 60 \\}`));
    expect(toml).toMatch(new RegExp(`"LIMITE_LOGIN_CPF"\\s+namespace_id = "\\d+"\\s+simple = \\{ limit = ${LOGINS_POR_CPF}, period = 60 \\}`));
  });
});
