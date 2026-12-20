// Carteira de estudante: foto, arquivo ou digitalização guardados só neste iPhone (IndexedDB).
// Nunca vai para o Worker nem para terceiros; o "Sair" apaga junto com o resto.
import { apagar, gravar, ler } from './armazenamento.js';
import { abrirImagem } from './imagem.js';

export const LADO_MAXIMO = 2000; // legível em tela cheia e com zoom, sem pesar no banco
export const LIMITE_ARQUIVO = 15 * 1024 * 1024; // PDF: vai para o banco como veio
const LIMITE_FOTO = 80 * 1024 * 1024; // foto: é reduzida antes de guardar (48 MP e ProRAW passam)
const PDF = 'application/pdf';

export class ErroCarteira extends Error {}
const FALHA_IMAGEM = 'Não consegui abrir essa imagem. Tente outra foto ou um PDF.';

const ehPdf = (arquivo) => arquivo.type === PDF || (!arquivo.type && /\.pdf$/i.test(arquivo.name ?? ''));
const ehImagem = (arquivo) => arquivo.type?.startsWith('image/') || (!arquivo.type && !ehPdf(arquivo));

/** Reduz pelo lado maior, sem cortar: a carteira tem que aparecer inteira. */
async function reduzir(bytes, tipo) {
  let imagem;
  try {
    imagem = await abrirImagem(new Blob([bytes], { type: tipo || 'image/jpeg' }));
  } catch {
    throw new ErroCarteira(FALHA_IMAGEM);
  }
  try {
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagem.largura, imagem.altura));
    const largura = Math.round(imagem.largura * escala);
    const altura = Math.round(imagem.altura * escala);
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ErroCarteira(FALHA_IMAGEM);
    ctx.drawImage(imagem.fonte, 0, 0, largura, altura);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
    if (!blob?.size) throw new ErroCarteira(FALHA_IMAGEM);
    return blob;
  } finally {
    imagem.soltar();
  }
}

/** Guarda (ou troca) a carteira. Lança ErroCarteira com uma frase pronta para mostrar. */
export async function guardarCarteira(arquivo) {
  const pdf = ehPdf(arquivo);
  if (!pdf && !ehImagem(arquivo)) throw new ErroCarteira('Escolha uma foto ou PDF da carteira.');
  if (pdf && arquivo.size > LIMITE_ARQUIVO) throw new ErroCarteira('Esse PDF é grande demais (máximo de 15 MB). Tente uma foto da carteira.');
  if (!pdf && arquivo.size > LIMITE_FOTO) throw new ErroCarteira('Essa imagem é grande demais. Tente uma foto comum ou um print.');
  // Ler os bytes antes garante que o arquivo já chegou (do iCloud).
  const bytes = await arquivo.arrayBuffer();
  if (!bytes.byteLength) throw new ErroCarteira('O arquivo veio vazio. Se ele está no iCloud, espere baixar e tente de novo.');
  // Bytes, não Blob: o WebKit às vezes recusa gravar um Blob no IndexedDB.
  const guardar = pdf ? { bytes, tipo: PDF } : await reduzir(bytes, arquivo.type).then(async (b) => ({ bytes: await b.arrayBuffer(), tipo: 'image/jpeg' }));
  await gravar('carteira', { ...guardar, guardadaEm: Date.now() });
}

export async function lerCarteira() {
  const c = await ler('carteira');
  if (!c?.bytes) return null;
  return { blob: new Blob([c.bytes], { type: c.tipo }), pdf: c.tipo === PDF, guardadaEm: c.guardadaEm };
}

// Endereço blob: da carteira: o mesmo enquanto ela não muda (um novo a cada desenho fazia piscar).
let url;
let versao;
export async function urlDaCarteira() {
  const c = await lerCarteira();
  if (!c) {
    esquecerUrlDaCarteira();
    return null;
  }
  if (!url || versao !== c.guardadaEm) {
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(c.blob);
    versao = c.guardadaEm;
  }
  return { url, pdf: c.pdf, blob: c.blob };
}

/** Solta o endereço da memória: a carteira apagada não pode continuar legível até fechar o app. */
export function esquecerUrlDaCarteira() {
  if (url) URL.revokeObjectURL(url);
  url = versao = undefined;
}

export async function apagarCarteira() {
  await apagar('carteira');
  esquecerUrlDaCarteira();
}
