// Ligar um aviso com a permissão já concedida precisa criar a inscrição de push de novo:
// o Sair cancela a inscrição (a permissão do iPhone continua "granted") e o iOS às vezes a descarta.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const gravados = {};
vi.mock('../src/lib/armazenamento.js', () => ({
  ler: async (k) => gravados[k],
  gravar: async (k, v) => { gravados[k] = v; },
  apagar: async (k) => { delete gravados[k]; },
}));

const { aplicarAviso } = await import('../src/lib/push.js');

/** iPhone falso: permissão já dada e, de início, nenhuma inscrição. */
function iphoneFalso({ inscreverOk = true, semRede = false } = {}) {
  let inscricao = null;
  const subscribe = vi.fn(async () => {
    inscricao = { endpoint: 'https://push.exemplo/1', toJSON: () => ({ endpoint: 'https://push.exemplo/1' }), unsubscribe: async () => true };
    return inscricao;
  });
  const pushManager = { getSubscription: async () => inscricao, subscribe };
  vi.stubGlobal('window', { PushManager: function PushManager() {} });
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission: async () => 'granted' });
  vi.stubGlobal('navigator', { serviceWorker: { ready: Promise.resolve({ pushManager }) } });
  globalThis.window.Notification = globalThis.Notification;
  const pedidos = [];
  vi.stubGlobal('fetch', async (url, opcoes = {}) => {
    pedidos.push({ url: String(url), opcoes });
    if (semRede) throw new TypeError('Load failed'); // como o Safari diz quando não há rede
    if (String(url).endsWith('/push/chave')) return new Response(JSON.stringify({ chave: 'AAAA' }));
    if (String(url).endsWith('/push/inscrever')) return new Response('{}', { status: inscreverOk ? 200 : 500 });
    return new Response('{}');
  });
  return { subscribe, pedidos };
}

describe('ligar aviso', () => {
  beforeEach(() => {
    Object.keys(gravados).forEach((k) => delete gravados[k]);
    gravados.prefs = { avisos: { aulas: true, refeicoes: [], classroom: false, monitoria: false } };
    gravados.horarios = { aulas: [{ diaSemana: 2, inicioMin: 19 * 60, fimMin: 20 * 60 }] };
  });
  afterEach(() => vi.unstubAllGlobals());

  test('com a permissão já dada e sem inscrição (depois do Sair), ligar cria a inscrição e manda a agenda', async () => {
    const { subscribe, pedidos } = iphoneFalso();
    await aplicarAviso(true);
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(pedidos.some((p) => p.url.endsWith('/push/inscrever'))).toBe(true);
  });

  test('se o Worker não aceitar a inscrição, ligar falha (a tela desmarca o interruptor)', async () => {
    iphoneFalso({ inscreverOk: false });
    await expect(aplicarAviso(true)).rejects.toThrow(/Não consegui ligar o aviso/);
  });

  test('sem rede, ligar falha com frase humana (não "Load failed")', async () => {
    iphoneFalso({ semRede: true });
    await expect(aplicarAviso(true)).rejects.toThrow(/^Não consegui ligar o aviso agora/);
  });

  test('desligar não cria inscrição nova', async () => {
    const { subscribe } = iphoneFalso();
    gravados.prefs.avisos.aulas = false;
    await aplicarAviso(false);
    expect(subscribe).not.toHaveBeenCalled();
  });
});
