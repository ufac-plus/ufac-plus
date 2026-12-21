// O app da web é um só para iPhone e Android: detecção do sistema, métricas e relato em cada um.
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('../src/lib/armazenamento.js', () => ({ ler: vi.fn(async () => undefined) }));
vi.mock('../src/lib/registro.js', () => ({ lerRegistro: vi.fn(async () => []) }));

import { montarAviso } from '../src/lib/metricas.js';
import { cofreDeSenhas, ehAndroid, ehIphone, noNavegador } from '../src/lib/plataforma.js';
import { podeNotificar } from '../src/lib/push.js';
import { linkEmail, textoTecnico } from '../src/lib/relato.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const CHROME = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const SAMSUNG = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0';

function aparelho(userAgent, { instalado = false, versao } = {}) {
  vi.stubGlobal('navigator', {
    userAgent, platform: '', maxTouchPoints: 5, onLine: true, serviceWorker: {},
    ...(versao ? { userAgentData: { getHighEntropyValues: async () => ({ platformVersion: versao }) } } : {}),
  });
  vi.stubGlobal('matchMedia', () => ({ matches: instalado }));
  window.matchMedia = globalThis.matchMedia;
}
afterEach(() => vi.unstubAllGlobals());

describe('sistema', () => {
  test('iPhone e Android não se confundem (o Chrome do Android também diz "Safari")', () => {
    aparelho(IPHONE);
    expect([ehIphone(), ehAndroid(), noNavegador(), cofreDeSenhas().nome]).toEqual([true, false, 'no Safari', 'Chaves do iCloud']);
    aparelho(CHROME);
    expect([ehIphone(), ehAndroid(), noNavegador(), cofreDeSenhas().nome]).toEqual([false, true, 'no navegador', 'gerenciador de senhas']);
  });
});

describe('métricas', () => {
  test("no Android vai 'android-web', nunca 'android' (que é o APK); no iPhone continua 'iphone'", () => {
    aparelho(CHROME);
    expect(montarAviso('dia', { versao: '1.15', perfil: 'aluno' }).plataforma).toBe('android-web');
    aparelho(IPHONE);
    expect(montarAviso('dia', { versao: '1.15', perfil: 'aluno' }).plataforma).toBe('iphone');
  });
});

describe('relato', () => {
  const primeiraLinha = async () => (await textoTecnico('Início')).split('\n')[0];

  test('iPhone: o mesmo texto de antes', async () => {
    aparelho(IPHONE);
    expect(await primeiraLinha()).toMatch(/^MaisUfac [\d.]+ \(iPhone\/PWA\) · iOS 18\.2 · no Safari · online$/);
  });

  test('Android: versão de verdade (o userAgent do Chrome diz sempre "Android 10")', async () => {
    aparelho(CHROME, { instalado: true, versao: '15.0.0' });
    expect(await primeiraLinha()).toMatch(/^MaisUfac [\d.]+ \(Web\/Android\) · Android 15 · Chrome 143 · instalado · online$/);
  });

  test('Android sem userAgentData: não inventa a versão', async () => {
    aparelho(SAMSUNG);
    expect(await primeiraLinha()).toContain('Android desconhecido · Samsung Internet 28 · no navegador');
    aparelho(FIREFOX);
    expect(await primeiraLinha()).toContain('Android 14 · Firefox 133 · no navegador');
  });

  test('assunto do e-mail diz o sistema', () => {
    aparelho(CHROME);
    expect(new URL(linkEmail('x')).searchParams.get('subject')).toMatch(/^MaisUfac Web Android [\d.]+: problema$/);
  });
});

describe('notificações', () => {
  test('Android recebe sem instalar; iPhone só instalado', () => {
    vi.stubGlobal('PushManager', class {});
    vi.stubGlobal('Notification', class {});
    window.PushManager = window.Notification = class {};
    try {
      aparelho(CHROME);
      expect(podeNotificar()).toBe(true);
      aparelho(IPHONE);
      expect(podeNotificar()).toBe(false);
      aparelho(IPHONE, { instalado: true });
      expect(podeNotificar()).toBe(true);
    } finally {
      delete window.PushManager;
      delete window.Notification;
    }
  });
});
