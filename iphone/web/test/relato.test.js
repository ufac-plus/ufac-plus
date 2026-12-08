// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vitest';

vi.mock('../src/lib/armazenamento.js', () => ({ ler: vi.fn(async () => undefined) }));
vi.mock('../src/lib/registro.js', () => ({ lerRegistro: vi.fn(async () => []) }));

import { montarRelato, textoTecnico } from '../src/lib/relato.js';

describe('relato de problema', () => {
  test('cabeçalho técnico identifica o app como MaisUfac', async () => {
    const tecnico = await textoTecnico('Início');
    expect(tecnico.startsWith('MaisUfac ')).toBe(true);
    expect(tecnico).not.toContain('UFAC+');
  });

  test('montarRelato preserva a descrição e inclui o bloco técnico', () => {
    const corpo = montarRelato('  travou ao abrir  ', 'MaisUfac 1.11');
    expect(corpo).toContain('travou ao abrir');
    expect(corpo).toContain('MaisUfac 1.11');
  });
});
