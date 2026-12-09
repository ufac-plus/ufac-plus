import { describe, expect, it } from 'vitest';
import { calcularInsetsBase } from '../src/ui/insets.js';

describe('calcularInsetsBase', () => {
  it('iPhone instalado sem black-translucent não zera o inset inferior quando a diferença é só a barra do topo', () => {
    // 15/16 Pro Max (430x932) com barra de status opaca de 59 pt fora da WebView
    expect(
      calcularInsetsBase({
        instalado: true,
        retrato: true,
        larguraTela: 430,
        alturaTela: 932,
        larguraJanela: 430,
        alturaJanela: 873,
        insetTopo: 0,
      }),
    ).toEqual({ falta: 0, piso: 34 });

    // 15/16 Pro (393x852)
    expect(
      calcularInsetsBase({
        instalado: true,
        retrato: true,
        larguraTela: 393,
        alturaTela: 852,
        larguraJanela: 393,
        alturaJanela: 793,
        insetTopo: 0,
      }),
    ).toEqual({ falta: 0, piso: 34 });

    // 16 Pro (402x874) com Dynamic Island de 62 pt
    expect(
      calcularInsetsBase({
        instalado: true,
        retrato: true,
        larguraTela: 402,
        alturaTela: 874,
        larguraJanela: 402,
        alturaJanela: 812,
        insetTopo: 0,
      }),
    ).toEqual({ falta: 0, piso: 34 });
  });

  it('iPhone instalado em paisagem usa piso de 21 pt para a barra de início', () => {
    expect(
      calcularInsetsBase({
        instalado: true,
        retrato: false,
        larguraTela: 932,
        alturaTela: 430,
        larguraJanela: 932,
        alturaJanela: 430,
        insetTopo: 0,
      }),
    ).toEqual({ falta: 0, piso: 21 });
  });

  it('ícone antigo com black-translucent e bug WebKit 301994 (insetTopo > 0) desconta os px faltantes embaixo', () => {
    expect(
      calcularInsetsBase({
        instalado: true,
        retrato: true,
        larguraTela: 430,
        alturaTela: 932,
        larguraJanela: 430,
        alturaJanela: 873,
        insetTopo: 59,
      }),
    ).toEqual({ falta: 59, piso: 0 });
  });

  it('tela cheia com black-translucent sem bug mantém falta 0 e piso 34', () => {
    expect(
      calcularInsetsBase({
        instalado: true,
        retrato: true,
        larguraTela: 430,
        alturaTela: 932,
        larguraJanela: 430,
        alturaJanela: 932,
        insetTopo: 59,
      }),
    ).toEqual({ falta: 0, piso: 34 });
  });

  it('iPhone SE / Touch ID sem cantos curvos não recebe piso de barra de início', () => {
    expect(
      calcularInsetsBase({
        instalado: true,
        retrato: true,
        larguraTela: 375,
        alturaTela: 667,
        larguraJanela: 375,
        alturaJanela: 647,
        insetTopo: 0,
      }),
    ).toEqual({ falta: 0, piso: 0 });
  });

  it('iPad em janela (Stage Manager) ou navegador Safari retorna falta 0 e piso 0', () => {
    expect(
      calcularInsetsBase({
        instalado: true,
        retrato: true,
        larguraTela: 834,
        alturaTela: 1194,
        larguraJanela: 500,
        alturaJanela: 1000,
        insetTopo: 0,
      }),
    ).toEqual({ falta: 0, piso: 0 });

    expect(
      calcularInsetsBase({
        instalado: false,
        retrato: true,
        larguraTela: 430,
        alturaTela: 932,
        larguraJanela: 430,
        alturaJanela: 840,
        insetTopo: 0,
      }),
    ).toEqual({ falta: 0, piso: 0 });
  });

  it('teclado virtual aberto (diferença > 140) retorna null para não sobrescrever os insets', () => {
    expect(
      calcularInsetsBase({
        instalado: true,
        retrato: true,
        larguraTela: 430,
        alturaTela: 932,
        larguraJanela: 430,
        alturaJanela: 520,
        insetTopo: 0,
      }),
    ).toBeNull();
  });
});
