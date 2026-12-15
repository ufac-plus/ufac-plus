// "Geração" da conta neste iPhone. O Sair troca a geração antes de apagar tudo: uma leitura que começou
// antes (o eTICKET pode levar 20 s) não grava sessão, QR nem matrícula de quem já saiu.
let atual = 0;

export class SessaoEncerrada extends Error {}

export const geracaoAtual = () => atual;
export const novaGeracao = () => ++atual;

/** Lança SessaoEncerrada se a pessoa saiu da conta depois que a leitura começou. */
export function conferirGeracao(g) {
  if (g !== atual) throw new SessaoEncerrada('Você saiu da conta antes de a leitura terminar.');
}
