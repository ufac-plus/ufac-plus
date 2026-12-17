import { describe, expect, test, vi } from 'vitest';
vi.mock('../src/ui/componentes.js', () => ({ avisar: vi.fn() }));
import { avisar } from '../src/ui/componentes.js';
import { compartilharApp, TEXTO_COMPARTILHAR } from '../src/lib/compartilhar.js';

const SITE = 'https://ufac-plus.github.io/ufac-plus/';

describe('compartilhar o MaisUfac', () => {
  test('abre a folha do iPhone com o link do site', async () => {
    const share = vi.fn().mockResolvedValue();
    expect(await compartilharApp(SITE, { share })).toBe('compartilhado');
    expect(share).toHaveBeenCalledWith({ title: 'MaisUfac', text: TEXTO_COMPARTILHAR, url: SITE });
  });
  test('fechar a folha não mostra aviso nem copia', async () => {
    const writeText = vi.fn();
    const share = vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' }));
    expect(await compartilharApp(SITE, { share, clipboard: { writeText } })).toBe('cancelado');
    expect(writeText).not.toHaveBeenCalled();
  });
  test('sem folha de compartilhamento, copia o link e avisa', async () => {
    const writeText = vi.fn().mockResolvedValue();
    expect(await compartilharApp(SITE, { clipboard: { writeText } })).toBe('copiado');
    expect(writeText).toHaveBeenCalledWith(`${TEXTO_COMPARTILHAR} ${SITE}`);
    expect(avisar).toHaveBeenCalledWith('Link do MaisUfac copiado', { ok: true });
  });
});
