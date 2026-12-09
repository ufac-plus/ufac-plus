/**
 * Calcula quanto falta da área do app até a base física da tela (--falta) e o piso seguro do inset
 * inferior (--inset-piso) para iPhones com cantos curvos e barra de início.
 *
 * Sem `black-translucent` (padrão desde a 1.8), a barra de status opaca fica acima da WebView (`insetTopo === 0`)
 * e a diferença `alturaTela - alturaJanela` (~54–62 px) é a barra do topo — não uma faixa morta embaixo.
 * Só quando `insetTopo > 0` (WebView começa em y = 0) essa diferença indica que a área terminou antes do fim da tela.
 */
export function calcularInsetsBase({ instalado, retrato, larguraTela, alturaTela, larguraJanela, alturaJanela, insetTopo }) {
  const telaInteira = Math.abs(larguraJanela - larguraTela) < 2;
  if (!instalado || !telaInteira) return { falta: 0, piso: 0 };

  const diferenca = alturaTela - alturaJanela;
  if (diferenca > 140) return null; // teclado virtual aberto ou transição de viewport

  let falta = 0;
  if (insetTopo > 0) {
    falta = diferenca > 0 ? diferenca : 0;
  } else if (diferenca > 72) {
    falta = Math.max(0, diferenca - (retrato ? 59 : 0));
  }

  const menorLado = Math.min(larguraTela, alturaTela);
  const maiorLado = Math.max(larguraTela, alturaTela);
  const iphoneCantosCurvos = menorLado <= 460 && maiorLado >= 812;
  const baseNatural = iphoneCantosCurvos ? (retrato ? 34 : 21) : 0;
  const piso = Math.max(0, baseNatural - falta);

  return { falta, piso };
}
