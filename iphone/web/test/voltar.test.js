// Voltar do Android com QR, PDF, folha ou a etapa 2 do login na tela.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ligarVoltar, soltarVoltar } from '../src/ui/voltar.js';

let vigias;
beforeEach(() => {
  vigias = [];
  vi.stubGlobal('CloseWatcher', class {
    constructor() { vigias.push(this); }
    destroy() { vigias = vigias.filter((v) => v !== this); }
  });
});
afterEach(() => {
  soltarVoltar();
  vi.unstubAllGlobals();
});
const apertarVoltar = () => vigias.at(-1)?.onclose();

test('voltar fecha só o que está mais por cima', () => {
  const baixo = vi.fn(), cima = vi.fn();
  ligarVoltar(baixo);
  ligarVoltar(cima);
  apertarVoltar();
  expect([baixo.mock.calls.length, cima.mock.calls.length]).toEqual([0, 1]);
  apertarVoltar();
  expect(baixo).toHaveBeenCalledTimes(1);
  expect(vigias).toHaveLength(0);
});

test('fechado pelo botão: o voltar seguinte volta a ser do app', () => {
  const fechar = vi.fn();
  ligarVoltar(fechar)();
  expect(vigias).toHaveLength(0);
  soltarVoltar();
  expect(fechar).not.toHaveBeenCalled();
});

test('trocar de tela fecha o que ficou aberto, uma vez só', () => {
  const fechar = vi.fn(() => soltar());
  const etapa2 = vi.fn();
  const soltar = ligarVoltar(fechar, { aoNavegar: fechar });
  ligarVoltar(etapa2); // sem aoNavegar: só solta
  soltarVoltar();
  expect(fechar).toHaveBeenCalledTimes(1);
  expect(etapa2).not.toHaveBeenCalled();
  expect(vigias).toHaveLength(0);
});

test('sem CloseWatcher (Safari) não quebra, e trocar de tela ainda fecha', () => {
  vi.stubGlobal('CloseWatcher', undefined);
  const fechar = vi.fn();
  ligarVoltar(fechar, { aoNavegar: fechar });
  soltarVoltar();
  expect(fechar).toHaveBeenCalledTimes(1);
});
