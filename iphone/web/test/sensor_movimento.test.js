// O iPhone esquece a licença do sensor quando o app fecha: só o botão das Configurações pode pedir.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const comPedido = (resposta) => {
  const requestPermission = vi.fn(resposta);
  vi.stubGlobal('DeviceMotionEvent', Object.assign(function DeviceMotionEvent() {}, { requestPermission }));
  return requestPermission;
};

describe('licença do sensor de movimento', () => {
  let s;
  beforeEach(async () => {
    vi.resetModules();
    s = await import('../src/lib/sensorMovimento.js');
  });
  afterEach(() => vi.unstubAllGlobals());

  test('sem sensor ou sem pedido de licença (Android), não há o que ligar', () => {
    vi.stubGlobal('DeviceMotionEvent', undefined);
    expect(s.precisaDeLicenca()).toBe(false);
    vi.stubGlobal('DeviceMotionEvent', function DeviceMotionEvent() {});
    expect(s.precisaDeLicenca()).toBe(false);
  });

  test('no iPhone, começa sem licença e guarda a resposta enquanto o app está aberto', async () => {
    const pedir = comPedido(async () => 'granted');
    expect(s.precisaDeLicenca()).toBe(true);
    expect(s.licencaDoSensor()).toBe('');
    expect(pedir).not.toHaveBeenCalled();
    expect(await s.pedirLicenca()).toBe('granted');
    expect(s.licencaDoSensor()).toBe('granted');
  });

  test('recusada fica recusada', async () => {
    comPedido(async () => 'denied');
    expect(await s.pedirLicenca()).toBe('denied');
    expect(s.licencaDoSensor()).toBe('denied');
  });

  test('pedido que falha não vira resposta: dá para tentar de novo', async () => {
    comPedido(async () => { throw new DOMException('sem gesto', 'NotAllowedError'); });
    expect(await s.pedirLicenca()).toBe('');
    expect(s.licencaDoSensor()).toBe('');
  });
});
