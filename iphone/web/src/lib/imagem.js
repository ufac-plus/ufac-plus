// Abrir imagens escolhidas pela pessoa (foto de perfil, carteira de estudante), como o Safari decodifica.

/** Abre a imagem: createImageBitmap primeiro; se ele recusar (HEIC em iOS antigo), tenta pelo <img>, que o Safari decodifica. */
export async function abrirImagem(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      const b = await createImageBitmap(blob);
      if (b.width && b.height) return { fonte: b, largura: b.width, altura: b.height, soltar: () => b.close?.() };
    } catch {
      /* segue para o <img> */
    }
  }
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  try {
    if (img.decode) await img.decode();
    else await new Promise((ok, nao) => ((img.onload = ok), (img.onerror = nao)));
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  if (!img.naturalWidth || !img.naturalHeight) {
    URL.revokeObjectURL(url);
    throw new Error('imagem vazia');
  }
  return { fonte: img, largura: img.naturalWidth, altura: img.naturalHeight, soltar: () => URL.revokeObjectURL(url) };
}
