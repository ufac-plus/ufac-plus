// Botão e gesto de voltar do Android em cima do que não é uma tela (QR, PDF, folhas, etapa 2 do login).
// Sem isto, o voltar trocava a tela de trás e deixava o QR aberto por cima.
// O Chrome entrega o voltar ao CloseWatcher mais recente; o Safari não tem CloseWatcher, e no iPhone nada muda.
const abertos = new Set();

/**
 * Liga o voltar a `aoVoltar`. Devolve a função que desliga: chame ao fechar.
 * `aoNavegar` roda se o app trocar de tela com isto ainda aberto (navegador sem CloseWatcher, notificação tocada).
 */
export function ligarVoltar(aoVoltar, { aoNavegar } = {}) {
  let vigia;
  const registro = { aoNavegar, desligar };
  function desligar() {
    abertos.delete(registro);
    vigia?.destroy();
    vigia = undefined;
  }
  if (typeof globalThis.CloseWatcher === 'function') {
    try {
      vigia = new globalThis.CloseWatcher();
      vigia.onclose = () => {
        desligar();
        aoVoltar();
      };
    } catch {
      /* documento saindo: fica só o aoNavegar */
    }
  }
  abertos.add(registro);
  return desligar;
}

/** O app vai mostrar outra tela: solta o voltar e fecha o que ficou por cima. */
export function soltarVoltar() {
  for (const registro of [...abertos].reverse()) {
    registro.desligar();
    registro.aoNavegar?.();
  }
}
