// Início personalizável: a pessoa escolhe e reordena os cartões; o de identificação (com a capivara) é fixo.
import { beforeEach, describe, expect, test, vi } from 'vitest';

const gravados = {};
vi.mock('../src/lib/armazenamento.js', () => ({
  ler: async (k) => gravados[k],
  gravar: async (k, v) => { gravados[k] = v; },
}));
const { gravarCartoes, lerCartoes } = await import('../src/lib/cartoesInicio.js');
import {
  CARTOES,
  PADRAO,
  adicionarCartao,
  cartoesDisponiveis,
  cartoesVisiveis,
  moverCartao,
  normalizarCartoes,
  removerCartao,
  reordenarCartao,
} from '../src/lib/dominio/inicioCartoes.js';

describe('padrão da Início', () => {
  test('mantém os cartões atuais, na mesma ordem, e acrescenta a carteira de estudante', () => {
    expect(PADRAO).toEqual(['saldo', 'aula', 'refeicao', 'classroom', 'carteira']);
  });

  test('o cartão de identificação não entra na lista: não pode ser removido nem movido', () => {
    expect(PADRAO).not.toContain('identificacao');
    expect(CARTOES.identificacao).toBeUndefined();
  });

  test('funções escondidas no Menu podem virar cartão', () => {
    for (const id of ['biblioteca', 'editais', 'mapa', 'calendario']) {
      expect(CARTOES[id]?.nome).toBeTruthy();
      expect(PADRAO).not.toContain(id);
    }
  });

  test('todo cartão do padrão existe no catálogo', () => {
    for (const id of PADRAO) expect(CARTOES[id]).toBeTruthy();
  });
});

describe('normalizarCartoes', () => {
  test('sem nada salvo, vale o padrão (uma cópia, não o próprio padrão)', () => {
    for (const nada of [undefined, null, 'lixo', 42, {}]) {
      const r = normalizarCartoes(nada);
      expect(r).toEqual(PADRAO);
      expect(r).not.toBe(PADRAO);
    }
  });

  test('respeita a ordem salva e tira desconhecidos, repetidos e a identificação', () => {
    expect(normalizarCartoes(['mapa', 'saldo', 'xyz', 'saldo', 'identificacao', 'aula'])).toEqual(['mapa', 'saldo', 'aula']);
  });

  test('lista vazia salva é uma escolha válida (só o cartão fixo)', () => {
    expect(normalizarCartoes([])).toEqual([]);
  });
});

describe('editar a lista', () => {
  test('adicionar põe no fim e não repete', () => {
    expect(adicionarCartao(['saldo'], 'mapa')).toEqual(['saldo', 'mapa']);
    expect(adicionarCartao(['saldo', 'mapa'], 'mapa')).toEqual(['saldo', 'mapa']);
  });

  test('adicionar ignora cartão desconhecido e a identificação', () => {
    expect(adicionarCartao(['saldo'], 'xyz')).toEqual(['saldo']);
    expect(adicionarCartao(['saldo'], 'identificacao')).toEqual(['saldo']);
  });

  test('remover tira o cartão', () => {
    expect(removerCartao(['saldo', 'aula', 'mapa'], 'aula')).toEqual(['saldo', 'mapa']);
    expect(removerCartao(['saldo'], 'mapa')).toEqual(['saldo']);
  });

  test('mover sobe e desce uma posição, sem passar das pontas', () => {
    expect(moverCartao(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(moverCartao(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
    expect(moverCartao(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(moverCartao(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
    expect(moverCartao(['a', 'b', 'c'], 'z', 1)).toEqual(['a', 'b', 'c']);
  });

  test('mover pula o cartão escondido (Classroom sem cliente do Google): um toque já muda a tela', () => {
    const sem = { classroom: false };
    expect(moverCartao(PADRAO, 'carteira', -1, sem)).toEqual(['saldo', 'aula', 'carteira', 'classroom', 'refeicao']);
    expect(moverCartao(PADRAO, 'refeicao', 1, sem)).toEqual(['saldo', 'aula', 'carteira', 'classroom', 'refeicao']);
    // Na ponta da lista visível, não troca com o escondido.
    expect(moverCartao(['saldo', 'classroom'], 'saldo', 1, sem)).toEqual(['saldo', 'classroom']);
    expect(moverCartao(['classroom', 'saldo'], 'saldo', -1, sem)).toEqual(['classroom', 'saldo']);
  });

  test('nenhuma edição altera a lista recebida', () => {
    const lista = ['saldo', 'aula'];
    adicionarCartao(lista, 'mapa');
    removerCartao(lista, 'saldo');
    moverCartao(lista, 'aula', -1);
    reordenarCartao(lista, 'aula', 'saldo');
    expect(lista).toEqual(['saldo', 'aula']);
  });

  test('reordenarCartao move para a posição do cartão alvo (arrastar e soltar)', () => {
    expect(reordenarCartao(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
    expect(reordenarCartao(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
    expect(reordenarCartao(['a', 'b', 'c'], 'b', 'b')).toEqual(['a', 'b', 'c']);
    expect(reordenarCartao(['a', 'b', 'c'], 'z', 'a')).toEqual(['a', 'b', 'c']);
    expect(reordenarCartao(['a', 'b', 'c'], 'a', 'z')).toEqual(['a', 'b', 'c']);
  });
});

describe('o que aparece', () => {
  test('o Classroom só aparece (e só é oferecido) quando está disponível no app', () => {
    expect(cartoesVisiveis(PADRAO, { classroom: false })).toEqual(['saldo', 'aula', 'refeicao', 'carteira']);
    expect(cartoesVisiveis(PADRAO, { classroom: true })).toEqual(PADRAO);
    expect(cartoesDisponiveis(['saldo'], { classroom: false })).not.toContain('classroom');
    expect(cartoesDisponiveis(['saldo'], { classroom: true })).toContain('classroom');
  });

  test('disponíveis são os do catálogo que ainda não estão na Início, na ordem do catálogo', () => {
    const disp = cartoesDisponiveis(PADRAO, { classroom: true });
    expect(disp).toEqual(['biblioteca', 'editais', 'mapa', 'calendario']);
    expect(cartoesDisponiveis([], { classroom: true })).toEqual(Object.keys(CARTOES));
  });
});

describe('lerCartoes e gravarCartoes', () => {
  beforeEach(() => Object.keys(gravados).forEach((k) => delete gravados[k]));

  test('quem nunca personalizou vê o padrão', async () => {
    expect(await lerCartoes()).toEqual(PADRAO);
  });

  test('grava a escolha e lê de volta limpa', async () => {
    await gravarCartoes(['mapa', 'saldo']);
    expect(gravados.inicioCartoes).toEqual(['mapa', 'saldo']);
    gravados.inicioCartoes = ['mapa', 'velho', 'saldo'];
    expect(await lerCartoes()).toEqual(['mapa', 'saldo']);
  });
});
