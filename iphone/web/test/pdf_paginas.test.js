// PDF da carteira com múltiplas páginas (frente e verso): todas as páginas precisam ser desenhadas.
import { afterEach, describe, expect, test, vi } from 'vitest';

const renderizados = [];
const destroy = vi.fn(async () => {});

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerPort: null },
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: 2,
      destroy,
      getPage: async (n) => ({
        getViewport: ({ scale }) => ({ width: 200 * scale, height: 120 * scale }),
        render: ({ viewport }) => {
          renderizados.push({ n, width: viewport.width, height: viewport.height });
          return { promise: Promise.resolve() };
        },
      }),
    }),
  }),
}));

vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?worker', () => ({ default: class {} }));

const { renderizarPdfEmPaginas } = await import('../src/lib/pdfPaginas.js');

// O jsdom não tem Blob.arrayBuffer.
if (!Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function () {
    return new Promise((ok) => {
      const r = new FileReader();
      r.onload = () => ok(r.result);
      r.readAsArrayBuffer(this);
    });
  };
}

describe('renderizarPdfEmPaginas', () => {
  afterEach(() => {
    renderizados.length = 0;
    destroy.mockClear();
    vi.restoreAllMocks();
  });

  test('desenha todas as páginas (frente e verso) em canvases separados com rótulo', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({});
    const destino = document.createElement('div');
    const blob = new Blob([new Uint8Array([37, 80, 68, 70])], { type: 'application/pdf' });

    const total = await renderizarPdfEmPaginas(blob, destino);

    expect(total).toBe(2);
    expect(renderizados).toHaveLength(2);
    expect(renderizados.map((r) => r.n)).toEqual([1, 2]);
    expect(destino.querySelectorAll('canvas')).toHaveLength(2);
    expect([...destino.querySelectorAll('.carteira-pagina-rotulo')].map((el) => el.textContent)).toEqual([
      'Página 1 de 2',
      'Página 2 de 2',
    ]);
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  test('respeita cancelamento antes de iniciar', async () => {
    const destino = document.createElement('div');
    const controle = new AbortController();
    controle.abort();
    const blob = new Blob([new Uint8Array([37, 80, 68, 70])], { type: 'application/pdf' });

    const total = await renderizarPdfEmPaginas(blob, destino, { sinal: controle.signal });

    expect(total).toBe(0);
    expect(destino.children).toHaveLength(0);
  });
});
