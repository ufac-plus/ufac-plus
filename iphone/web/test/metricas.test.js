// Métricas anônimas de uso (issue #25): um aviso por dia, um aviso de login por instalação, nada pessoal.
// Mesmas regras do Android (android/test/metricas_test.dart).
import { beforeEach, describe, expect, test } from 'vitest';
import { criarMetricas, derivarTokenConta, montarAviso } from '../src/lib/metricas.js';

const DADOS = { versao: '1.9', perfil: 'aluno', curso: 'Bacharelado em Direito', periodo: '8' };

function guardaEmMemoria() {
  const valores = new Map();
  return { valores, ler: (k) => valores.get(k) ?? null, gravar: (k, v) => (v === null ? valores.delete(k) : valores.set(k, v)) };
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
  m.escolher(true); // a pessoa já respondeu "Entendi" ao aviso da Início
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
    m.usouArea('notas');
    m.escolher(false);
    m.usouArea('qr');
    await m.aoSairDoApp(DADOS);
    expect(enviados).toEqual([]);
    expect(guarda.valores.has('metricas_areas')).toBe(false);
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
    comErro.escolher(true);
    await expect(comErro.aoSairDoApp(DADOS)).resolves.toBeUndefined();
    expect(guarda.valores.has('metricas_login_enviado')).toBe(false);
  });
});

// 1.9.1: igual ao Android 0.1.16 (decisão de Arthur em 03/12/2026).
describe('aviso da Início e escolha que sobrevive ao Sair', () => {
  const nova = (g) => criarMetricas({ guarda: g, enviar: async (a) => (enviados.push(a), true), agora: () => agora });

  test('antes de responder ao aviso da Início nada é enviado', async () => {
    const g = guardaEmMemoria();
    const n = nova(g);
    expect(n.avisoPendente).toBe(true);
    expect(n.ligado).toBe(true);
    enviados = [];
    await n.aoSairDoApp(DADOS);
    expect(enviados).toEqual([]);
    expect(g.valores.has('metricas_login_enviado')).toBe(false);
  });

  test('"Entendi" libera o envio e o aviso some', async () => {
    const n = nova(guardaEmMemoria());
    n.escolher(true);
    expect(n.avisoPendente).toBe(false);
    enviados = [];
    await n.aoSairDoApp(DADOS);
    expect(enviados.map((a) => a.tipo)).toEqual(['login', 'dia']);
  });

  test('"Desligar" vale também depois de fechar o app e do Sair (que só apaga o IndexedDB)', async () => {
    const g = guardaEmMemoria();
    nova(g).escolher(false);
    const depois = nova(g); // app aberto de novo, mesmo localStorage
    expect(depois.ligado).toBe(false);
    expect(depois.avisoPendente).toBe(false);
    enviados = [];
    await depois.aoSairDoApp(DADOS);
    expect(enviados).toEqual([]);
  });

  test('quem desligou na 1.9 (preferência no IndexedDB) continua desligado e não vê o aviso', () => {
    const g = guardaEmMemoria();
    const n = nova(g);
    n.trazerEscolhaAntiga(false);
    expect(n.ligado).toBe(false);
    expect(n.avisoPendente).toBe(false);
  });

  test('quem não mexeu na chave da 1.9 vê o aviso; escolha nova não é desfeita pela antiga', () => {
    const g = guardaEmMemoria();
    const n = nova(g);
    n.trazerEscolhaAntiga(undefined);
    n.trazerEscolhaAntiga(true);
    expect(n.avisoPendente).toBe(true);
    n.escolher(true);
    n.trazerEscolhaAntiga(false);
    expect(n.ligado).toBe(true);
  });
});

describe('token de conta única (PBKDF2), migração e concorrência', () => {
  test('derivarTokenConta gera vetor determinístico de 64 hex minúsculos sem expor o CPF', async () => {
    const token = await derivarTokenConta('123.456.789-09');
    expect(token).toBe('8350aa50bbf25ebeface32cd1bdf64dca2f96d228415a809efdef7c8ffed9f54');
    expect(await derivarTokenConta('123')).toBeNull();
    expect(await derivarTokenConta('')).toBeNull();
  });

  test('registrarConta inclui o token nos avisos login e dia e nunca o CPF', async () => {
    await m.registrarConta('123.456.789-09');
    await m.aoSairDoApp(DADOS);
    expect(enviados).toHaveLength(2);
    for (const a of enviados) {
      expect(a.conta).toBe('8350aa50bbf25ebeface32cd1bdf64dca2f96d228415a809efdef7c8ffed9f54');
      expect(JSON.stringify(a)).not.toContain('12345678909');
    }
  });

  test('migração de versão antiga: envia loginJaContado: true no primeiro dia e depois omite', async () => {
    const g = guardaEmMemoria();
    g.gravar('metricas_aviso_visto', '1');
    g.gravar('metricas_login_enviado', '1'); // já havia enviado login na versão antiga
    const migrado = criarMetricas({
      guarda: g,
      enviar: async (a) => (enviados.push(a), true),
      agora: () => agora,
      lerCpfSalvo: async () => '12345678909',
    });
    enviados = [];
    await migrado.aoSairDoApp(DADOS);
    expect(enviados).toHaveLength(1);
    expect(enviados[0].tipo).toBe('dia');
    expect(enviados[0].conta).toBe('8350aa50bbf25ebeface32cd1bdf64dca2f96d228415a809efdef7c8ffed9f54');
    expect(enviados[0].loginJaContado).toBe(true);

    agora = new Date(2026, 11, 4, 9);
    await migrado.aoSairDoApp(DADOS);
    expect(enviados).toHaveLength(2);
    expect(enviados[1].loginJaContado).toBeUndefined();
  });

  test('limparConta apaga o token da conta mas preserva a escolha de privacidade', async () => {
    m.escolher(false);
    await m.registrarConta('12345678909');
    m.limparConta();
    expect(guarda.valores.has('metricas_conta_token')).toBe(false);
    expect(m.ligado).toBe(false);
    expect(m.avisoPendente).toBe(false);
  });

  test('chamadas concorrentes a aoSairDoApp não disparam envios duplicados', async () => {
    let lentoEnviar = 0;
    const g = guardaEmMemoria();
    g.gravar('metricas_aviso_visto', '1');
    const conc = criarMetricas({
      guarda: g,
      enviar: async (a) => {
        lentoEnviar++;
        await new Promise((r) => setTimeout(r, 20));
        enviados.push(a);
        return true;
      },
      agora: () => agora,
    });
    enviados = [];
    await conc.registrarConta('12345678909');
    await Promise.all([conc.aoSairDoApp(DADOS), conc.aoSairDoApp(DADOS)]);
    expect(lentoEnviar).toBe(2); // 1 login + 1 dia
    expect(enviados.map((a) => a.tipo)).toEqual(['login', 'dia']);
  });
});
