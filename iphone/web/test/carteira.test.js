// Carteira de estudante: foto, arquivo ou digitalização guardados só neste iPhone.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const gravados = {};
vi.mock('../src/lib/armazenamento.js', () => ({
  ler: async (k) => gravados[k],
  gravar: async (k, v) => { gravados[k] = v; },
  apagar: async (k) => { delete gravados[k]; },
}));

const { apagarCarteira, ErroCarteira, esquecerUrlDaCarteira, guardarCarteira, LADO_MAXIMO, LIMITE_ARQUIVO, lerCarteira, urlDaCarteira } = await import('../src/lib/carteira.js');

// O jsdom não tem Blob.arrayBuffer (o Safari tem).
if (!Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function () {
    return new Promise((ok) => {
      const leitor = new FileReader();
      leitor.onload = () => ok(leitor.result);
      leitor.readAsArrayBuffer(this);
    });
  };
}
URL.createObjectURL ??= () => 'blob:teste';
URL.revokeObjectURL ??= () => {};

const imagem = (tipo = 'image/jpeg', bytes = 10, nome = 'carteira.jpg') => new File([new Uint8Array(bytes)], nome, { type: tipo });

/** Imagem de largura x altura que abre; devolve o espião do drawImage. */
function imagemAbre(largura, altura) {
  vi.stubGlobal('createImageBitmap', async () => ({ width: largura, height: altura, close() {} }));
  const desenhar = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: desenhar });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((ok, tipo) => ok(new Blob(['jpeg'], { type: tipo })));
  return desenhar;
}

describe('guardarCarteira', () => {
  beforeEach(() => Object.keys(gravados).forEach((k) => delete gravados[k]));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete HTMLImageElement.prototype.decode;
  });

  test('foto grande é reduzida pelo lado maior, sem cortar nada da carteira', async () => {
    const desenhar = imagemAbre(4000, 3000);
    await guardarCarteira(imagem());
    expect(LADO_MAXIMO).toBe(2000);
    expect(desenhar.mock.calls[0].slice(1)).toEqual([0, 0, 2000, 1500]);
    expect(gravados.carteira.tipo).toBe('image/jpeg');
    expect(gravados.carteira.bytes.byteLength).toBeGreaterThan(0);
    expect(typeof gravados.carteira.guardadaEm).toBe('number');
  });

  test('carteira em pé também respeita o lado maior', async () => {
    const desenhar = imagemAbre(1500, 3000);
    await guardarCarteira(imagem());
    expect(desenhar.mock.calls[0].slice(1)).toEqual([0, 0, 1000, 2000]);
  });

  test('foto pequena não é ampliada', async () => {
    const desenhar = imagemAbre(800, 500);
    await guardarCarteira(imagem());
    expect(desenhar.mock.calls[0].slice(1)).toEqual([0, 0, 800, 500]);
  });

  test('PDF (digitalizado no app Arquivos) fica como veio', async () => {
    const pdf = new File([new Uint8Array([37, 80, 68, 70])], 'Digitalizado.pdf', { type: 'application/pdf' });
    await guardarCarteira(pdf);
    expect(gravados.carteira.tipo).toBe('application/pdf');
    expect(new Uint8Array(gravados.carteira.bytes)).toEqual(new Uint8Array([37, 80, 68, 70]));
  });

  test('PDF sem tipo informado é reconhecido pelo nome', async () => {
    await guardarCarteira(new File([new Uint8Array(4)], 'carteira.PDF', { type: '' }));
    expect(gravados.carteira.tipo).toBe('application/pdf');
  });

  test('arquivo grande demais é recusado sem gravar', async () => {
    const grande = { name: 'enorme.pdf', type: 'application/pdf', size: LIMITE_ARQUIVO + 1, arrayBuffer: async () => new ArrayBuffer(8) };
    await expect(guardarCarteira(grande)).rejects.toThrow(ErroCarteira);
    await expect(guardarCarteira(grande)).rejects.toThrow(/grande/);
    expect(gravados.carteira).toBeUndefined();
  });

  test('foto grande (48 MP) passa do limite do PDF mas é aceita, porque é reduzida', async () => {
    imagemAbre(8064, 6048);
    const foto = { name: 'IMG.jpg', type: 'image/jpeg', size: LIMITE_ARQUIVO + 1, arrayBuffer: async () => new ArrayBuffer(8) };
    await guardarCarteira(foto);
    expect(gravados.carteira.tipo).toBe('image/jpeg');
  });

  test('tipo que não é imagem nem PDF é recusado', async () => {
    await expect(guardarCarteira(new File(['oi'], 'notas.txt', { type: 'text/plain' }))).rejects.toThrow(/foto ou PDF/);
    expect(gravados.carteira).toBeUndefined();
  });

  test('arquivo vazio (iCloud ainda baixando) é recusado', async () => {
    await expect(guardarCarteira(imagem('image/jpeg', 0))).rejects.toThrow(ErroCarteira);
    expect(gravados.carteira).toBeUndefined();
  });

  test('imagem que não abre dá aviso humano, sem gravar', async () => {
    vi.stubGlobal('createImageBitmap', async () => { throw new Error('formato'); });
    HTMLImageElement.prototype.decode = async () => { throw new Error('decode'); };
    await expect(guardarCarteira(imagem('image/heic'))).rejects.toThrow(/Não consegui abrir/);
    expect(gravados.carteira).toBeUndefined();
  });

  test('trocar a carteira substitui a anterior', async () => {
    imagemAbre(100, 100);
    await guardarCarteira(imagem());
    await guardarCarteira(new File([new Uint8Array(4)], 'nova.pdf', { type: 'application/pdf' }));
    expect(gravados.carteira.tipo).toBe('application/pdf');
  });
});

describe('ler e apagar', () => {
  beforeEach(() => Object.keys(gravados).forEach((k) => delete gravados[k]));

  test('sem carteira guardada, devolve null', async () => {
    expect(await lerCarteira()).toBeNull();
  });

  test('devolve a carteira como Blob com o tipo certo', async () => {
    gravados.carteira = { bytes: new Uint8Array([1, 2, 3]).buffer, tipo: 'image/jpeg', guardadaEm: 5 };
    const c = await lerCarteira();
    expect(c.blob).toBeInstanceOf(Blob);
    expect(c.blob.type).toBe('image/jpeg');
    expect(c.blob.size).toBe(3);
    expect(c.pdf).toBe(false);
    expect(c.guardadaEm).toBe(5);
  });

  test('marca quando é PDF', async () => {
    gravados.carteira = { bytes: new ArrayBuffer(4), tipo: 'application/pdf', guardadaEm: 1 };
    expect((await lerCarteira()).pdf).toBe(true);
  });

  test('o endereço blob: é o mesmo enquanto a carteira não muda, e apagar o revoga (não fica na memória)', async () => {
    const revogadas = [];
    let n = 0;
    const criar = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++n}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => revogadas.push(u));
    gravados.carteira = { bytes: new ArrayBuffer(4), tipo: 'image/jpeg', guardadaEm: 1 };
    const a = await urlDaCarteira();
    expect((await urlDaCarteira()).url).toBe(a.url);
    expect(criar).toHaveBeenCalledTimes(1);
    await apagarCarteira();
    expect(revogadas).toContain(a.url);
    expect(await urlDaCarteira()).toBeNull();
    vi.restoreAllMocks();
  });

  test('esquecer (no Sair) revoga o endereço mesmo com o banco já limpo', async () => {
    const revogadas = [];
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:sair');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => revogadas.push(u));
    gravados.carteira = { bytes: new ArrayBuffer(4), tipo: 'image/jpeg', guardadaEm: 9 };
    await urlDaCarteira();
    delete gravados.carteira;
    esquecerUrlDaCarteira();
    expect(revogadas).toEqual(['blob:sair']);
    vi.restoreAllMocks();
  });

  test('apagar remove a carteira deste iPhone', async () => {
    gravados.carteira = { bytes: new ArrayBuffer(4), tipo: 'image/jpeg', guardadaEm: 1 };
    await apagarCarteira();
    expect(await lerCarteira()).toBeNull();
  });
});

test('carteira em PDF aparece como carteirinha desenhada, sem o "PDF" em vermelho; engrenagem tem dentes', async () => {
  const { carteirinha, icone } = await import('../src/ui/icones.js');
  expect(carteirinha()).toMatch(/^<svg class="carteirinha"/);
  expect(carteirinha()).not.toContain('PDF');
  expect(carteirinha()).toContain('class="cor-base capivara"'); // o avatar da foto
  expect(icone('engrenagem')).not.toContain('M12 3.5v2.2'); // os raios soltos pareciam um sol
});
