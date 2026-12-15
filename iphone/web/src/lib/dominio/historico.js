// Gastos do RU por mês (#18). Porte de gastosPorMes em android/lib/data/historico.dart: só soma o que o
// histórico do eTICKET já mostra, sem nenhum pedido novo à Ufac.
import { MESES } from './formatos.js';

/** "01/10/2026" (como o eTICKET escreve) vira data; o que não for data vira null. */
export function lerDataEticket(texto) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(texto ?? '').trim());
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const data = new Date(Number(m[3]), mes - 1, dia);
  return data.getDate() === dia && data.getMonth() === mes - 1 ? data : null;
}

/** "Novembro de 2026". */
export const formatarMesAno = (d) => `${MESES[d.getMonth()][0].toUpperCase()}${MESES[d.getMonth()].slice(1)} de ${d.getFullYear()}`;

// Em centavos, para 0,10 + 0,20 não virar 0,30000000000000004.
const centavos = (valor) => (typeof valor === 'number' && Number.isFinite(valor) ? Math.round(valor * 100) : 0);

/**
 * Um item por mês com refeição ou recarga, do mais recente ao mais antigo:
 * { inicio (1º dia do mês), refeicoes, gastoRefeicoes, recargas, recarregado } (valores em reais).
 * Linha sem data dd/mm/aaaa fica de fora; sem valor, conta na quantidade mas não soma.
 */
export function gastosPorMes(historico) {
  const meses = new Map();
  const doMes = (texto) => {
    const d = lerDataEticket(texto);
    if (!d) return null;
    const chave = d.getFullYear() * 12 + d.getMonth();
    if (!meses.has(chave)) meses.set(chave, { inicio: new Date(d.getFullYear(), d.getMonth(), 1), refeicoes: 0, gasto: 0, recargas: 0, recarregado: 0 });
    return meses.get(chave);
  };
  for (const r of historico?.refeicoes ?? []) {
    const m = doMes(r?.data);
    if (!m) continue;
    m.refeicoes++;
    m.gasto += centavos(r.valor);
  }
  for (const r of historico?.recargas ?? []) {
    const m = doMes(r?.data);
    if (!m) continue;
    m.recargas++;
    m.recarregado += centavos(r.valor);
  }
  return [...meses.values()]
    .sort((a, b) => b.inicio - a.inicio)
    .map(({ inicio, refeicoes, gasto, recargas, recarregado }) => ({ inicio, refeicoes, gastoRefeicoes: gasto / 100, recargas, recarregado: recarregado / 100 }));
}
