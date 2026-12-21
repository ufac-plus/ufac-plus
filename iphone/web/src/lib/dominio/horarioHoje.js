// Regras puras da aba Horários: em que fase o dia de hoje está, a escala da linha do tempo e os textos de
// contagem. Nada de DOM aqui, para testar com o relógio que quiser.
import { formatarHoraMin } from './formatos.js';

/** Até quantos minutos antes da aula o cartão Agora diz "Já está quase na hora". */
export const MINUTOS_POUCOS = 15;
/** Vão entre aulas acima disto é comprimido na linha do tempo ("livre por 9h20"). */
export const LIMITE_VAO = 90;

export const minutosDoDia = (agora) => agora.getHours() * 60 + agora.getMinutes();

/** Aulas em ordem de início (e de fim, no empate), sem mexer na lista original. */
export const ordenarAulas = (lista) => [...lista].sort((a, b) => a.inicioMin - b.inicioMin || a.fimMin - b.fimMin);

/** "42 min", "1h40", "2h". */
export function duracaoTexto(min) {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  return formatarHoraMin(m);
}

/**
 * Contagem regressiva em partes, com a unidade separada para não parecer hora do relógio ("1h03" se lê como
 * 1:03): [{numero:'42', unidade:'min'}], [{numero:'1', unidade:'h'}, {numero:'03', unidade:'min'}], [{'2','h'}].
 */
export function rotuloContagem(min) {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return [{ numero: String(m), unidade: 'min' }];
  const h = { numero: String(Math.floor(m / 60)), unidade: 'h' };
  return m % 60 ? [h, { numero: String(m % 60).padStart(2, '0'), unidade: 'min' }] : [h];
}

/** Contagem em texto, igual ao cartão Agora: "42 min", "1 h 03 min", "2 h". */
export const contagemTexto = (min) => rotuloContagem(min).map((p) => `${p.numero} ${p.unidade}`).join(' ');

/** Para o leitor de tela: "42 minutos", "1 hora e 5 minutos", "2 horas". */
export function duracaoFalada(min) {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  const horas = h ? `${h} ${h === 1 ? 'hora' : 'horas'}` : '';
  const minutos = r || !h ? `${r} ${r === 1 ? 'minuto' : 'minutos'}` : '';
  return [horas, minutos].filter(Boolean).join(' e ');
}

export const progressoDaAula = (aula, minutos) => {
  const total = aula.fimMin - aula.inicioMin;
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, (minutos - aula.inicioMin) / total));
};

/**
 * A primeira aula nos 7 dias depois do dia `indice` (a lista pode ter mais de 7 dias, como a de 14 da tela,
 * para achar a aula do mesmo dia da semana seguinte), ou null. Dias sem aula (feriado, recesso) já vêm com a
 * lista vazia, então são pulados sozinhos.
 */
export function proximaDepoisDoDia(semana, indice) {
  for (let i = indice + 1; i < semana.length && i <= indice + 7; i++) {
    const lista = ordenarAulas(semana[i].lista);
    if (lista.length) return { aula: lista[0], indice: i, data: semana[i].data };
  }
  return null;
}

/**
 * Fase de HOJE (semana[0]) para o cartão Agora:
 * - antes / poucos (falta ≤ 15 min): a primeira aula do dia ainda vai começar;
 * - intervalo: já houve aula hoje e há outra depois, com vão curto (até LIMITE_VAO); num vão longo (manhã e
 *   noite) a fase volta a ser antes/poucos, como na linha do tempo, que chama esse trecho de "livre";
 * - andamento: há aula agora (com progresso e quanto falta);
 * - fim: as aulas de hoje acabaram;
 * - feriado / recesso (dia sem aula do calendário, recesso, férias) / livre (dia sem aula na grade).
 * Nos quatro últimos, `proxima` é a próxima aula nos 7 dias seguintes, se `semana` tiver o 8º dia (ou null).
 */
export function faseDoDia(semana, agora) {
  const hoje = semana[0];
  const m = minutosDoDia(agora);
  const proxima = () => proximaDepoisDoDia(semana, 0);
  if (hoje.semAula) {
    return hoje.feriado
      ? { tipo: 'feriado', nome: hoje.feriado, teriaAula: !!hoje.teriaAula, proxima: proxima() }
      : { tipo: 'recesso', nome: hoje.semAula, teriaAula: !!hoje.teriaAula, proxima: proxima() };
  }
  const lista = ordenarAulas(hoje.lista);
  if (!lista.length) return { tipo: 'livre', proxima: proxima() };
  // Aulas sobrepostas (possível no professor): vale a que termina primeiro, a mais urgente.
  const emCurso = lista.filter((a) => a.inicioMin <= m && m < a.fimMin).sort((a, b) => a.fimMin - b.fimMin);
  if (emCurso.length) {
    const aula = emCurso[0];
    return { tipo: 'andamento', aula, resta: aula.fimMin - m, progresso: progressoDaAula(aula, m) };
  }
  const seguinte = lista.find((a) => a.inicioMin > m);
  if (!seguinte) return { tipo: 'fim', proxima: proxima() };
  const falta = seguinte.inicioMin - m;
  const anterior = [...lista].reverse().find((a) => a.fimMin <= m) ?? null;
  if (anterior && seguinte.inicioMin - anterior.fimMin <= LIMITE_VAO) return { tipo: 'intervalo', aula: seguinte, falta, anterior };
  return { tipo: falta <= MINUTOS_POUCOS ? 'poucos' : 'antes', aula: seguinte, falta, anterior };
}

/** Estado de uma aula de hoje na linha do tempo. */
export function estadoDaAula(aula, minutos) {
  if (aula.fimMin <= minutos) return 'passada';
  if (aula.inicioMin <= minutos) return 'agora';
  return 'futura';
}

/**
 * Colunas para aulas que se sobrepõem (professor com duas turmas no mesmo horário): cada aula ganha
 * { coluna, colunas } dentro do seu grupo de sobreposição. Sem sobreposição, todas ficam com 1 coluna.
 * Devolve na ordem de `ordenarAulas`.
 */
export function colunasDasAulas(lista) {
  const ordem = ordenarAulas(lista);
  const saida = [];
  let grupo = [];
  let fimDoGrupo = -Infinity;
  let fins = []; // fim da última aula de cada coluna do grupo
  const fechar = () => {
    for (const g of grupo) g.colunas = fins.length;
    grupo = [];
    fins = [];
  };
  for (const aula of ordem) {
    if (aula.inicioMin >= fimDoGrupo) fechar();
    let coluna = fins.findIndex((f) => f <= aula.inicioMin);
    if (coluna < 0) coluna = fins.length;
    fins[coluna] = aula.fimMin;
    const item = { aula, coluna, colunas: 1 };
    grupo.push(item);
    saida.push(item);
    fimDoGrupo = Math.max(fimDoGrupo, aula.fimMin);
  }
  fechar();
  return saida;
}

/**
 * Escala da linha do tempo por trechos: aulas e intervalos curtos são proporcionais (pxMin por minuto);
 * vãos acima de LIMITE_VAO viram um trecho fixo (vaoLongoPx). Cada aula tem altura mínima (aulaMinPx), mesmo
 * colada na seguinte, para um cartão não invadir o outro. Com `passadoAte` (minutos de hoje), o que já acabou
 * fica só com a altura mínima, para a aula de agora não ficar abaixo da dobra.
 * Devolve { inicio, fim, altura, y(min), vaos: [{ de, ate, y0, y1, longo }], horas: [{ min, y }] }.
 */
export function escalaDoDia(lista, { pxMin = 1.7, vaoMinPx = 30, vaoLongoPx = 64, aulaMinPx = 60, margemMin = 20, passadoAte = null } = {}) {
  const ordem = ordenarAulas(lista).map((a) => ({ inicio: a.inicioMin, fim: Math.max(a.fimMin, a.inicioMin) }));
  if (!ordem.length) return null;
  // Blocos de aulas que se tocam ou se sobrepõem: dentro de um bloco o tempo é contínuo.
  const blocos = [];
  for (const a of ordem) {
    const ultimo = blocos[blocos.length - 1];
    if (ultimo && a.inicio <= ultimo.fim) {
      ultimo.fim = Math.max(ultimo.fim, a.fim);
      ultimo.aulas.push(a);
    } else blocos.push({ inicio: a.inicio, fim: a.fim, aulas: [a] });
  }
  const inicio = Math.max(0, Math.floor((blocos[0].inicio - margemMin) / 60) * 60);
  const fim = Math.min(24 * 60, Math.ceil((blocos[blocos.length - 1].fim + margemMin) / 60) * 60);
  const nos = [[inicio, 0]]; // pares [minuto, y] em ordem: y(min) interpola entre eles
  const vaos = [];
  const encolhidos = []; // trechos [de, ate] fora de escala (passado comprimido): sem horas cheias dentro
  let y = (blocos[0].inicio - inicio) * pxMin;
  blocos.forEach((b, k) => {
    if (k > 0) {
      const anterior = blocos[k - 1];
      const vao = b.inicio - anterior.fim;
      const longo = vao > LIMITE_VAO;
      const y0 = y;
      y += longo ? vaoLongoPx : Math.max(vao * pxMin, vaoMinPx);
      vaos.push({ de: anterior.fim, ate: b.inicio, y0, y1: y, longo });
    }
    // Nós em cada início e fim de aula do bloco; cada trecho cresce o bastante para as aulas que terminam nele.
    const tempos = [...new Set(b.aulas.flatMap((a) => [a.inicio, a.fim]))].sort((p, q) => p - q);
    const yDoTempo = new Map([[tempos[0], y]]);
    nos.push([tempos[0], y]);
    if (tempos.length === 1) {
      y += aulaMinPx; // aula sem duração
      nos.push([tempos[0], y]);
    }
    for (let t = 1; t < tempos.length; t++) {
      const [t0, t1] = [tempos[t - 1], tempos[t]];
      const encolhe = passadoAte != null && t1 <= passadoAte;
      let h = encolhe ? 0 : (t1 - t0) * pxMin;
      for (const a of b.aulas) if (a.fim === t1) h = Math.max(h, aulaMinPx - (y - yDoTempo.get(a.inicio)));
      if (encolhe) encolhidos.push([t0, t1]);
      y += h;
      yDoTempo.set(t1, y);
      nos.push([t1, y]);
    }
  });
  y += (fim - blocos[blocos.length - 1].fim) * pxMin;
  nos.push([fim, y]);
  const altura = y;
  const yDe = (min) => {
    if (min <= inicio) return 0;
    for (let k = 1; k < nos.length; k++) {
      const [ta, ya] = nos[k - 1];
      const [tb, yb] = nos[k];
      if (min <= tb) return tb === ta ? yb : ya + ((min - ta) / (tb - ta)) * (yb - ya);
    }
    return altura;
  };
  // Horas cheias, menos as que caem num trecho fora de escala (vão comprimido ou passado encolhido) e as que
  // ficariam encavaladas na anterior.
  const horas = [];
  const foraDeEscala = (t) => vaos.some((v) => v.longo && t > v.de && t < v.ate) || encolhidos.some(([de, ate]) => t > de && t < ate);
  for (let t = inicio; t <= fim; t += 60) {
    if (foraDeEscala(t)) continue;
    const yh = yDe(t);
    if (horas.length && yh - horas[horas.length - 1].y < 18) continue;
    horas.push({ min: t, y: yh });
  }
  return { inicio, fim, altura, y: yDe, vaos, horas };
}
