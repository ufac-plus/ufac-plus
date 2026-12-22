// Falhas achadas na auditoria de 19/12/2026: inscrição falsa parava os avisos de todos e o Worker mandava pedidos
// a qualquer endereço. O limite de tentativas de login saiu em 22/12/2026, à espera de outra solução.
import { readFileSync } from 'node:fs';
import { createECDH } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { chaveDe, dispararAgendados, inscrever, servicoDePush } from '../src/agenda.js';
import { paraBase64Url } from '../src/base64.js';
import worker from '../src/index.js';
import { zerarLimiteEmMemoria } from '../src/limite.js';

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

describe('login sem limite de tentativas no Worker (decisão de 22/12/2026)', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(async () => new Response('login'))));
  afterEach(() => vi.unstubAllGlobals());

  test('o pedido de login segue intacto para a Ufac e o wrangler.toml não cria limite de login', async () => {
    const env = await ambiente();
    const corpo = 'j_username=00000012345&j_password=a%26b%2B';
    for (let i = 0; i < 3; i++) {
      const r = await worker.fetch(new Request('https://w.dev/portal/aluno/j_security_check', { method: 'POST', headers: { Origin: PROD, 'Content-Type': 'application/x-www-form-urlencoded' }, body: corpo }), env);
      expect(r.status).toBe(200);
    }
    expect(new TextDecoder().decode(fetch.mock.calls[0][1].body)).toBe(corpo);
    const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
    expect(toml).not.toContain('LIMITE_LOGIN');
  });
});
