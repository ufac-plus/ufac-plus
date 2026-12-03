// Métricas anônimas de uso (issue #25): um aviso por dia, um aviso de login por instalação, nada pessoal.
// Mesmas regras do Android (android/test/metricas_test.dart).
import { beforeEach, describe, expect, test } from 'vitest';
import { criarMetricas, montarAviso } from '../src/lib/metricas.js';

const DADOS = { versao: '1.9', perfil: 'aluno', curso: 'Bacharelado em Direito', periodo: '8' };

function guardaEmMemoria() {
  const valores = new Map();
  return { valores, ler: (k) => valores.get(k) ?? null, gravar: (k, v) => valores.set(k, v) };
}

let guarda, enviados, agora, respostaOk, m;

beforeEach(() => {
  guarda = guardaEmMemoria();
  enviados = [];
  agora = new Date(2026, 11, 3, 10);
  respostaOk = true;
  m = criarMetricas({
    guarda,
    enviar: async (aviso) => {
      enviados.push(aviso);
      return respostaOk;
    },
    agora: () => agora,
  });
});

describe('montarAviso', () => {
  test('só os campos permitidos, nunca nome, CPF ou matrícula', () => {
    const aviso = montarAviso('dia', { ...DADOS, nome: 'Fulano', matricula: '12345678901' }, new Set(['ru', 'notas']));
    expect(Object.keys(aviso).sort()).toEqual(['areas', 'curso', 'perfil', 'periodo', 'plataforma', 'tipo', 'versao']);
    expect(aviso.plataforma).toBe('iphone');
    expect(aviso.areas).toEqual(['notas', 'ru']);
    expect(montarAviso('login', DADOS)).not.toHaveProperty('areas');
    const professor = montarAviso('dia', { versao: '1.9', perfil: 'professor' });
    expect(professor).not.toHaveProperty('curso');
    expect(professor).not.toHaveProperty('periodo');
  });
});

describe('envio', () => {
  test('na primeira saída manda o login (uma vez por instalação) e o aviso do dia', async () => {
    await m.aoSairDoApp(DADOS);
    await m.aoSairDoApp(DADOS);
    expect(enviados.map((a) => a.tipo)).toEqual(['login', 'dia']);
  });

  test('no dia seguinte manda o aviso do dia de novo, mas não o login', async () => {
    await m.aoSairDoApp(DADOS);
    agora = new Date(2026, 11, 4, 8);
    await m.aoSairDoApp(DADOS);
    expect(enviados.map((a) => a.tipo)).toEqual(['login', 'dia', 'dia']);
  });

  test('áreas do dia vão no aviso; área fora da lista é ignorada; zeram no dia seguinte', async () => {
    m.usouArea('qr');
    m.usouArea('qr');
    m.usouArea('notas');
    m.usouArea('senha');
    await m.aoSairDoApp(DADOS);
    expect(enviados.at(-1).areas).toEqual(['notas', 'qr']);
    agora = new Date(2026, 11, 4, 8);
    m.usouArea('ru');
    await m.aoSairDoApp(DADOS);
    expect(enviados.at(-1).areas).toEqual(['ru']);
  });

  test('áreas de ontem não enviadas não passam para hoje', async () => {
    m.usouArea('notas');
    agora = new Date(2026, 11, 4, 8);
    await m.aoSairDoApp(DADOS);
    expect(enviados.at(-1).areas).toEqual([]);
  });

  test('com a chave desligada não manda nada nem guarda áreas', async () => {
    m.ligado = false;
    m.usouArea('qr');
    await m.aoSairDoApp(DADOS);
    expect(enviados).toEqual([]);
    expect(guarda.valores.size).toBe(0);
  });

  test('se o envio falhar, tenta de novo na próxima saída do mesmo dia', async () => {
    respostaOk = false;
    await m.aoSairDoApp(DADOS);
    respostaOk = true;
    await m.aoSairDoApp(DADOS);
    expect(enviados.map((a) => a.tipo)).toEqual(['login', 'login', 'dia']);
  });

  test('erro de rede não quebra o app', async () => {
    const comErro = criarMetricas({ guarda, enviar: async () => { throw new Error('sem rede'); }, agora: () => agora });
    await expect(comErro.aoSairDoApp(DADOS)).resolves.toBeUndefined();
    expect(guarda.valores.has('metricas_login_enviado')).toBe(false);
  });
});
