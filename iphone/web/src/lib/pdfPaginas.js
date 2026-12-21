// Renderiza todas as páginas de um PDF em <canvas> (no iOS, <iframe> em PWA só mostra a página 1).

let configurando;
async function carregarPdfJs() {
  if (!configurando) {
    configurando = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?worker'),
    ]).then(([pdfjs, worker]) => {
      pdfjs.GlobalWorkerOptions.workerPort = new worker.default();
      return pdfjs;
    }).catch((err) => {
      configurando = null;
      throw err;
    });
  }
  return configurando;
}

/**
 * Desenha todas as páginas do PDF dentro de `destino` (uma abaixo da outra).
 * Devolve a quantidade de páginas renderizadas; lança se o PDF não puder ser lido.
 */
export async function renderizarPdfEmPaginas(blob, destino, { sinal } = {}) {
  const pdfjs = await carregarPdfJs();
  if (sinal?.aborted) return 0;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const tarefa = pdfjs.getDocument({ data: bytes });
  const doc = await tarefa.promise;
  try {
    const total = doc.numPages;
    const larguraUtil = Math.max(300, (destino.clientWidth || window.innerWidth || 390) - 32);
    const dpr = Math.min(3, window.devicePixelRatio || 2);
    for (let n = 1; n <= total; n++) {
      if (sinal?.aborted) break;
      const pagina = await doc.getPage(n);
      const base = pagina.getViewport({ scale: 1 });
      const escala = (larguraUtil / Math.max(1, base.width)) * dpr;
      const viewport = pagina.getViewport({ scale: escala });

      const quadro = document.createElement('div');
      quadro.className = 'carteira-pagina';
      if (total > 1) {
        const rotulo = document.createElement('div');
        rotulo.className = 'carteira-pagina-rotulo';
        rotulo.textContent = `Página ${n} de ${total}`;
        quadro.append(rotulo);
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      canvas.setAttribute('aria-label', `Página ${n} de ${total} da carteira`);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Sem contexto 2D para desenhar o PDF.');
      await pagina.render({ canvasContext: ctx, viewport }).promise;
      if (sinal?.aborted) break;
      quadro.append(canvas);
      destino.append(quadro);
    }
    return total;
  } finally {
    await (doc.destroy?.() ?? tarefa.destroy?.())?.catch?.(() => {});
  }
}
