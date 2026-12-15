// Aviso de saldo baixo do RU (issue #14). A refeição de estudante custa R$ 1,00: com R$ 2,00 ou menos, dá para
// no máximo duas refeições, e o cartão do saldo avisa para recarregar antes da próxima.
import { formatarMoeda } from './formatos.js';
import { lerDataEticket } from './historico.js';

export const LIMITE_SALDO_BAIXO = 2;

/** true quando o saldo lido é um número e está no limite ou abaixo dele. Sem saldo lido, não avisa. */
export const saldoBaixo = (ru) => typeof ru?.saldo === 'number' && Number.isFinite(ru.saldo) && ru.saldo <= LIMITE_SALDO_BAIXO;

/**
 * Valor da refeição mais recente que tem valor no histórico do eTICKET já guardado (data e hora como o eTICKET
 * escreve). Null sem histórico ou sem nenhum valor: o app nunca usa uma tabela de preços digitada.
 */
export function valorDaUltimaRefeicao(historico) {
  let melhor = null;
  for (const r of historico?.refeicoes ?? []) {
    if (!(typeof r?.valor === 'number' && Number.isFinite(r.valor) && r.valor > 0)) continue;
    const dia = lerDataEticket(r.data);
    if (!dia) continue;
    const h = /^(\d{1,2}):(\d{2})/.exec(String(r.hora ?? '').trim());
    const quando = dia.getTime() + (h ? (Number(h[1]) * 60 + Number(h[2])) * 60000 : 0);
    if (!melhor || quando > melhor.quando) melhor = { quando, valor: r.valor };
  }
  return melhor?.valor ?? null;
}

/**
 * Quantas refeições o saldo paga pelo valor da última refeição do histórico (estimativa: o preço pode mudar
 * por refeição ou categoria). { quantidade, valor } ou null sem saldo lido ou sem valor no histórico.
 */
export function refeicoesNoSaldo(ru, historico) {
  if (!(typeof ru?.saldo === 'number' && Number.isFinite(ru.saldo))) return null;
  const valor = valorDaUltimaRefeicao(historico);
  if (valor == null) return null;
  // Em centavos, para R$ 3,00 ÷ R$ 0,10 não virar 29,999…
  const quantidade = Math.max(0, Math.floor(Math.round(ru.saldo * 100) / Math.round(valor * 100)));
  return { quantidade, valor };
}

/** "Dá para cerca de 7 refeições, pelo valor da sua última (R$ 1,00)". Null quando não há o que dizer. */
export function fraseRefeicoesNoSaldo(estimativa) {
  if (!estimativa) return null;
  const preco = formatarMoeda(estimativa.valor);
  if (estimativa.quantidade === 0) return `Não dá para uma refeição pelo valor da sua última (${preco})`;
  const n = estimativa.quantidade === 1 ? '1 refeição' : `${estimativa.quantidade} refeições`;
  return `Dá para cerca de ${n}, pelo valor da sua última (${preco})`;
}
