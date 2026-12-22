import { ler } from '../lib/armazenamento.js';
import { atualizarHorarios, atualizarProfessor } from '../lib/dados.js';
import { semanaDeAulas } from '../lib/dominio/academico.js';
import { gerarIcs } from '../lib/dominio/agenda.js';
import { diaMes, pausaDeAulas } from '../lib/dominio/calendario.js';
import { encontrosDaDisciplina, encontrosQueCabem, frasePlanoDeFaltas } from '../lib/dominio/faltasAnotadas.js';
import { DIAS, MESES, dataISO, deDataISO, diaDaSemana, formatarDataCurta, formatarHoraMin, rotuloAtualizado } from '../lib/dominio/formatos.js';
import { faltasDaDisciplina, faltasSemNumero, gradeDaSemana, textoDasFaltas } from '../lib/dominio/gradeCompleta.js';
import {
  MINUTOS_POUCOS,
  colunasDasAulas,
  contagemTexto,
  duracaoFalada,
  duracaoTexto,
  escalaDoDia,
  estadoDaAula,
  faseDoDia,
  minutosDoDia,
  ordenarAulas,
  proximaDepoisDoDia,
  rotuloContagem,
} from '../lib/dominio/horarioHoje.js';
import { aulasDoProfessor } from '../lib/dominio/professor.js';
import { lerTodasAnotacoes } from '../lib/faltasAnotadas.js';
import { sincronizarAgenda } from '../lib/push.js';
import {
  abrirFolha,
  anunciar,
  avisar,
  barraCompacta,
  botaoRedondo,
  cabecalho,
  cru,
  esqueleto,
  html,
  ic,
  montar,
  notaRodape,
  puxarParaAtualizar,
  remontar,
  vazio,
  vibrarLeve,
} from '../ui/componentes.js';
import { avisoSemEticket, faixaExpirada, faixaFalha, fraseDeFalha, expirado } from './comum.js';

/** Entrega o .ics pela folha de compartilhar do iPhone; sem ela, baixa pelo link. Nada sai do aparelho. */
async function entregarIcs(texto) {
  const nome = 'aulas-ufac-plus.ics';
  const blob = new Blob([texto], { type: 'text/calendar;charset=utf-8' });
  const file = new File([blob], nome, { type: 'text/calendar' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e?.name === 'AbortError') return false; // a pessoa fechou a folha
      /* NotAllowedError e afins: tenta o link */
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}

// ---------- Textos ----------

const hm = formatarHoraMin;
const nomeDoDia = (data) => DIAS[diaDaSemana(data) - 1];
const diaPorExtenso = (data) => `${nomeDoDia(data)}, ${data.getDate()} de ${MESES[data.getMonth()]}`;
const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Ter, 22 de dez" */
const diaCurto = (data) => maiuscula(formatarDataCurta(data));
/** "toda terça", "todo sábado" */
const repete = (diaSemana) => `${diaSemana >= 6 ? 'todo' : 'toda'} ${DIAS[diaSemana - 1].toLowerCase()}`;
const qtdAulas = (n) => `${n} ${n === 1 ? 'aula' : 'aulas'}`;
const semMovimento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
/** Quanto o texto do sistema está maior que o padrão (17 px), para a linha do tempo crescer junto (Dynamic Type). */
const escalaDaFonte = () => Math.min(2.2, Math.max(1, (parseFloat(getComputedStyle(document.documentElement).fontSize) || 17) / 17));

/**
 * 14 dias a partir de hoje: as pílulas mostram os 7 primeiros; os outros servem para achar a próxima aula até 7
 * dias depois de qualquer dia (uma aula por semana cai no mesmo dia da semana seguinte).
 */
const semanaLonga = (aulas, agora) => [
  ...semanaDeAulas(aulas, agora),
  ...semanaDeAulas(aulas, new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 7, agora.getHours(), agora.getMinutes())),
];

// Check desenhado do fim do dia (o da família do app não tem o círculo; mesma espessura e pontas redondas).
const SVG_CHECK = cru('<svg class="hr-check" viewBox="0 0 32 32" aria-hidden="true"><circle class="hr-check-circ" cx="16" cy="16" r="12"/><path class="hr-check-marca" d="M10.5 16.5l3.8 3.8 7.4-8"/></svg>');

/** Odômetro: cada dígito é uma coluna 0–9 deslocada até o valor (a transição de transform faz rolar). */
function odometro(texto) {
  return html`<span class="hr-odo" aria-hidden="true">${[...texto].map((c) =>
    /\d/.test(c)
      ? html`<span class="hr-odo-d"><span class="hr-odo-col" style="transform:translateY(-${c}em)">${cru('<span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span>')}</span></span>`
      : html`<span class="hr-odo-s">${c}</span>`)}</span>`;
}

/** Contagem do cartão: número no odômetro e unidade menor ("1 h 03 min", nunca "1h03", que parece hora). */
const contagemGrande = (min) => rotuloContagem(min).map((p) => html`${odometro(p.numero)}<span class="hr-uni">${p.unidade}</span>`);

/** Chave da fase: muda só quando o cartão Agora troca de conteúdo (não a cada minuto). */
const chaveDaFase = (f) =>
  [f.tipo, f.aula?.disciplina, f.aula?.inicioMin, f.proxima?.aula.disciplina, f.proxima?.indice].join('|');

function textoDaFase(f) {
  switch (f.tipo) {
    case 'antes':
    case 'poucos':
      return `Próxima aula: ${f.aula.disciplina}, às ${hm(f.aula.inicioMin)}.`;
    case 'intervalo':
      return `Intervalo. Próxima aula: ${f.aula.disciplina}, às ${hm(f.aula.inicioMin)}.`;
    case 'andamento':
      return `Em andamento: ${f.aula.disciplina}, termina às ${hm(f.aula.fimMin)}.`;
    case 'fim':
      return 'Aulas de hoje concluídas.';
    case 'feriado':
      return `Hoje é feriado, ${f.nome}. Sem aulas.`;
    case 'recesso':
      return `${f.nome}. Sem aulas hoje.`;
    default:
      return 'Sem aula hoje.';
  }
}

// ---------- Faltas (a mesma conta da aba Notas) ----------

const faltasEmTexto = (s) => {
  const { texto, extra } = textoDasFaltas(s);
  return extra ? `${texto}, ${extra}` : texto;
};

/** "4 de 16 faltas · cabem mais 12" e a barra. Para o leitor de tela vai só o texto. */
function linhaDeFaltas(s) {
  const { texto, extra } = textoDasFaltas(s);
  const largura = Math.min(100, (s.faltas / (s.permitidas + 1)) * 100);
  return html`<span class="hr-faltas ${s.nivel}">
    <span class="hr-faltas-linha"><span>${texto}</span>${extra ? html`<span class="hr-faltas-extra"><span class="oculto-leitor">, </span>${extra}</span>` : ''}</span>
    <span class="hr-faltas-barra" aria-hidden="true"><i style="width:${largura.toFixed(1)}%"></i></span>
  </span>`;
}

// ---------- Cartão Agora (sempre sobre hoje) ----------

const RAIO = 50;
const CIRCUNFERENCIA = 2 * Math.PI * RAIO;

function botaoProxima(p) {
  if (!p) return html`<p class="hr-sub hr-nenhuma">Nenhuma aula nos próximos 7 dias.</p>`;
  // Daqui a 7 dias não há pílula para escolher: mostra a aula sem botão.
  if (p.indice > 6) {
    return html`<div class="hr-depois">
      <span class="cresce"><small>Próxima aula · ${diaCurto(p.data)}</small><b>${p.aula.disciplina}</b></span>
      <span class="hr-hh">${hm(p.aula.inicioMin)}</span>
    </div>`;
  }
  return html`<button class="hr-depois tocavel" data-acao="hr-ir" data-valor="${p.indice}"
      aria-label="Próxima aula: ${p.aula.disciplina}, ${diaPorExtenso(p.data).toLowerCase()}, às ${hm(p.aula.inicioMin)}. Mostrar o dia.">
    <span class="cresce"><small>Próxima aula · ${diaCurto(p.data)}</small><b>${p.aula.disciplina}</b></span>
    <span class="hr-hh">${hm(p.aula.inicioMin)}</span>${ic('seta')}
  </button>`;
}

function cartaoAgora(f, semana, faltasDe) {
  const a = f.aula;
  const s = a ? faltasDe(a) : null;
  const faltas = s ? linhaDeFaltas(s) : '';
  let dentro;
  if (f.tipo === 'antes' || f.tipo === 'poucos' || f.tipo === 'intervalo') {
    // Faltando pouco, o destaque vale também no intervalo (não só antes da primeira aula).
    const urgente = f.falta <= MINUTOS_POUCOS;
    dentro = html`
      <div class="hr-topo"><span class="hr-rot">${f.tipo === 'intervalo' ? 'Intervalo' : 'Próxima aula'}</span>
        ${urgente ? html`<span class="hr-selo acento">Quase na hora</span>` : html`<span class="hr-selo">Hoje · ${hm(a.inicioMin)}</span>`}</div>
      <div class="hr-contagem ${urgente ? 'respira' : ''}" aria-hidden="true">
        <span class="hr-pre">Começa em</span>
        <span class="hr-num">${contagemGrande(f.falta)}</span>
      </div>
      <p class="oculto-leitor">Começa em ${duracaoFalada(f.falta)}.</p>
      <div class="hr-disc">${a.disciplina}</div>
      <div class="hr-pe">${hm(a.inicioMin)} às ${hm(a.fimMin)} · ${duracaoTexto(a.fimMin - a.inicioMin)} de aula</div>
      ${faltas}`;
  } else if (f.tipo === 'andamento') {
    const partes = rotuloContagem(f.resta);
    // No anel cabe uma linha: a última unidade vai embaixo ("1 h 03" / "min").
    const numeros = partes.map((p, k) => html`${odometro(p.numero)}${k < partes.length - 1 ? html`<small class="hr-anel-uni">${p.unidade}</small>` : ''}`);
    dentro = html`
      <div class="hr-topo"><span class="hr-rot"><i class="hr-vivo" aria-hidden="true"></i>Em andamento</span>
        <span class="hr-selo">${hm(a.inicioMin)} às ${hm(a.fimMin)}</span></div>
      <div class="hr-anda">
        <div class="hr-anel" aria-hidden="true">
          <svg viewBox="0 0 120 120">
            <circle class="hr-anel-trilha" cx="60" cy="60" r="${RAIO}"/>
            <circle class="hr-anel-prog" cx="60" cy="60" r="${RAIO}" stroke-dasharray="${CIRCUNFERENCIA.toFixed(2)}" stroke-dashoffset="${(CIRCUNFERENCIA * (1 - f.progresso)).toFixed(2)}"/>
            <g class="hr-anel-giro" style="transform:rotate(${(f.progresso * 360).toFixed(1)}deg)"><circle class="hr-anel-ponta" cx="110" cy="60" r="7"/></g>
          </svg>
          <div class="hr-anel-centro"><small>faltam</small><span class="hr-anel-num">${numeros}</span><small>${partes[partes.length - 1].unidade}</small></div>
        </div>
        <div class="cresce">
          <div class="hr-disc">${a.disciplina}</div>
          <div class="hr-pe">Termina às ${hm(a.fimMin)}</div>
          <div class="hr-pe">${Math.round(f.progresso * 100)}% da aula</div>
        </div>
      </div>
      <p class="oculto-leitor">Faltam ${duracaoFalada(f.resta)}, ${Math.round(f.progresso * 100)}% da aula.</p>
      ${faltas}`;
  } else {
    let icone = ic('calendario');
    let titulo = 'Sem aula hoje';
    let sub = diaDaSemana(semana[0].data) >= 6 ? 'Bom fim de semana.' : 'Aproveite o dia.';
    if (f.tipo === 'fim') [icone, titulo, sub] = [SVG_CHECK, 'Aulas de hoje concluídas', 'Bom descanso.'];
    else if (f.tipo === 'feriado') [icone, titulo, sub] = [ic('calendario'), `Hoje é feriado · ${f.nome}`, f.teriaAula ? 'Sem aulas hoje.' : 'Aproveite o dia.'];
    else if (f.tipo === 'recesso') [icone, titulo, sub] = [ic('calendario'), f.nome, 'Sem aulas hoje.'];
    dentro = html`
      <div class="hr-calmo"><span class="hr-icone">${icone}</span><div class="cresce"><div class="hr-titulo">${titulo}</div><div class="hr-sub">${sub}</div></div></div>
      ${botaoProxima(f.proxima)}`;
  }
  return html`<h2 class="oculto-leitor">Agora</h2><div class="hr-agora-in ${f.tipo}" data-fase="${chaveDaFase(f)}">${dentro}</div>`;
}

// ---------- Pílulas dos dias ----------

function rotuloDaPilula(d, i) {
  const n = d.lista.length;
  const extra = d.feriado ? `feriado, ${d.feriado}` : d.semAula ? `sem aula, ${d.semAula}` : n ? qtdAulas(n) : 'sem aula';
  return `${diaPorExtenso(d.data)}${i === 0 ? ', hoje' : ''}, ${extra}`;
}

function pilulas(semana, sel) {
  return html`<div class="hr-dias" role="tablist" aria-label="Dias da semana" style="--i:${sel}">
    <span class="hr-selecao ${sel === 0 ? 'no-hoje' : ''}" aria-hidden="true"></span>
    ${semana.map((d, i) => html`
      <button class="hr-pilula ${i === 0 ? 'hoje' : ''}" role="tab" id="hr-aba-${i}" aria-controls="hr-painel"
          aria-selected="${String(i === sel)}" tabindex="${i === sel ? 0 : -1}" aria-label="${rotuloDaPilula(d, i)}" data-acao="hr-dia" data-valor="${i}">
        <span class="hr-sem" aria-hidden="true">${nomeDoDia(d.data).slice(0, 3).toUpperCase()}</span>
        <span class="hr-dnum" aria-hidden="true">${d.data.getDate()}</span>
        <span class="hr-pontos" aria-hidden="true">${d.semAula && d.teriaAula
          ? cru('<i class="hr-traco"></i>')
          : cru('<i></i>'.repeat(Math.min(4, d.lista.length)))}</span>
      </button>`)}
  </div>`;
}

// ---------- Linha do tempo do dia escolhido ----------

function vazioDoDia(semana, i) {
  const d = semana[i];
  const fds = diaDaSemana(d.data) >= 6;
  // Hoje o cartão Agora já mostra a próxima aula: aqui não repete.
  const p = i > 0 ? proximaDepoisDoDia(semana, i) : null;
  const proxima = p ? html`<div class="hr-vazio-prox">Próxima aula: ${p.aula.disciplina}, ${formatarDataCurta(p.data)} às ${hm(p.aula.inicioMin)}.</div>` : '';
  if (d.feriado) {
    return html`<div class="cartao hr-vazio feriado"><span class="hr-vazio-ic">${ic('calendario')}</span><div class="hr-vazio-titulo">Feriado · ${d.feriado}</div><div class="apoio">Sem aulas neste dia.</div>${proxima}</div>`;
  }
  if (d.semAula) {
    return html`<div class="cartao hr-vazio feriado"><span class="hr-vazio-ic">${ic('calendario')}</span><div class="hr-vazio-titulo">${d.semAula}</div><div class="apoio">Sem aulas neste dia.</div>${proxima}</div>`;
  }
  return html`<div class="cartao hr-vazio"><span class="hr-vazio-ic">${fds ? ic('calendario') : ic('horarios')}</span><div class="hr-vazio-titulo">${fds ? 'Fim de semana livre' : 'Sem aula neste dia'}</div>${proxima}</div>`;
}

function linhaDoTempo(semana, i, agora, f, faltasDe) {
  const d = semana[i];
  const lista = ordenarAulas(d.lista);
  const titulo = i === 0 ? `Hoje · ${diaCurto(d.data)}` : i === 1 ? `Amanhã · ${diaCurto(d.data)}` : diaCurto(d.data);
  const resumo = lista.length ? `${qtdAulas(lista.length)} · ${hm(lista[0].inicioMin)} às ${hm(Math.max(...lista.map((a) => a.fimMin)))}` : '';
  const topo = html`<div class="hr-dia-topo"><h2>${titulo}</h2>${resumo ? html`<span class="apoio">${resumo}</span>` : ''}</div>`;
  // Hoje sem aula: o cartão Agora já diz isso e mostra a próxima aula; aqui não repete o cartão vazio.
  if (!lista.length && i === 0) return html`${topo}<p class="apoio hr-vazio-hoje">Toque em outro dia para ver as aulas.</p>`;
  if (!lista.length) return html`${topo}${vazioDoDia(semana, i)}`;

  const ehHoje = i === 0;
  const m = minutosDoDia(agora);
  const esc = escalaDaFonte();
  // Hoje, o que já acabou encolhe, para a aula de agora (e a linha do agora) aparecer sem rolar.
  const e = escalaDoDia(lista, { pxMin: 1.7 * esc, vaoMinPx: 30 * esc, vaoLongoPx: 64 * esc, aulaMinPx: 64 * esc, passadoAte: ehHoje ? m : null });
  const yAgora = ehHoje && m >= e.inicio && m <= e.fim ? e.y(m) : null;
  const proxima = ehHoje && (f.tipo === 'antes' || f.tipo === 'poucos' || f.tipo === 'intervalo') ? f.aula : null;

  const cartoes = colunasDasAulas(lista).map(({ aula: a, coluna, colunas }) => {
    const k = lista.indexOf(a);
    const estado = ehHoje ? estadoDaAula(a, m) : 'futura';
    const ehProxima = a === proxima;
    const p = estado === 'agora' ? (m - a.inicioMin) / Math.max(1, a.fimMin - a.inicioMin) : 0;
    let selo = '';
    let falado = '';
    if (estado === 'agora') {
      selo = html`<span class="selo hr-selo-agora"><i class="hr-vivo" aria-hidden="true"></i>Agora</span>`;
      falado = `, em andamento, faltam ${duracaoFalada(a.fimMin - m)}`;
    } else if (ehProxima) {
      selo = html`<span class="selo">em ${contagemTexto(a.inicioMin - m)}</span>`;
      falado = `, começa em ${duracaoFalada(a.inicioMin - m)}`;
    } else if (estado === 'passada') {
      selo = html`<span class="selo neutro">Concluída</span>`;
      falado = ', concluída';
    }
    const y0 = e.y(a.inicioMin);
    const y1 = e.y(a.fimMin);
    const alto = Math.max(36, y1 - y0 - 4);
    // Cartão baixo demais para selo, 2 linhas de nome e horário: vira compacto (o estado segue no aria-label).
    const compacto = alto < (estado === 'agora' ? 128 : selo ? 108 : 88) * esc;
    // As faltas só entram onde cabe mais uma linha; no cartão baixo ficam no aria-label e no detalhe.
    const s = faltasDe(a);
    const mostraFaltas = s && !compacto && alto >= ((estado === 'agora' ? 128 : selo ? 108 : 88) + 20) * esc;
    if (s) falado += `, ${faltasEmTexto(s)}`;
    const posicao = `top:${(y0 + 2).toFixed(1)}px;height:${alto.toFixed(1)}px;--col:${coluna};--cols:${colunas}`;
    return html`
      <span class="hr-no ${estado}" aria-hidden="true" style="top:${y0.toFixed(1)}px"></span>
      <div class="hr-item" role="listitem" style="${posicao}">
        <button class="hr-aula tocavel ${estado} ${compacto ? 'compacto' : ''} ${ehProxima ? 'proxima' : ''} ${ehProxima && f.falta <= MINUTOS_POUCOS ? 'logo' : ''}" data-acao="hr-aula" data-valor="${i}:${k}"
            aria-label="${a.disciplina}, das ${hm(a.inicioMin)} às ${hm(a.fimMin)}${falado}. Abre os detalhes." style="--p:${p.toFixed(3)}">
          ${estado === 'agora' ? html`<span class="hr-preenche" aria-hidden="true"></span>` : ''}
          <span class="hr-aula-dentro" aria-hidden="true">
            ${selo}
            <span class="hr-aula-nome">${a.disciplina}</span>
            <span class="hr-aula-meta">${hm(a.inicioMin)} – ${hm(a.fimMin)} · ${duracaoTexto(a.fimMin - a.inicioMin)}</span>
            ${mostraFaltas ? html`<span class="hr-aula-faltas ${s.nivel}">${s.nivel === 'limite' ? `${s.faltas} faltas · limite ${s.permitidas}` : textoDasFaltas(s).texto}</span>` : ''}
            ${estado === 'agora' ? html`<span class="hr-aula-pe"><span class="hr-barra"><i></i></span><span class="hr-resta">faltam ${contagemTexto(a.fimMin - m)}</span></span>` : ''}
          </span>
        </button>
      </div>`;
  });

  const vaos = e.vaos.map((v) => {
    const ativo = ehHoje && m >= v.de && m < v.ate;
    // Vão em curso: a linha do agora passa por ele. No curto não cabe rótulo sem ser riscado (o chip da hora e o
    // cartão Agora já contam quanto falta); no longo, o rótulo vai para a metade longe da linha.
    if (ativo && !v.longo) return html`<div class="hr-vao ativo" aria-hidden="true" style="top:${v.y0.toFixed(1)}px;height:${(v.y1 - v.y0).toFixed(1)}px"></div>`;
    const lado = ativo ? (e.y(m) - v.y0 < (v.y1 - v.y0) / 2 ? 'embaixo' : 'em-cima') : '';
    const texto = v.longo
      ? (ativo ? `livre · próxima em ${contagemTexto(v.ate - m)}` : `livre por ${duracaoTexto(v.ate - v.de)}`)
      : `intervalo de ${duracaoTexto(v.ate - v.de)}`;
    return html`<div class="hr-vao ${v.longo ? 'longo' : ''} ${ativo ? 'ativo' : ''} ${lado}" aria-hidden="true" style="top:${v.y0.toFixed(1)}px;height:${(v.y1 - v.y0).toFixed(1)}px"><span>${texto}</span></div>`;
  });

  const horas = e.horas.map((h) => html`<div class="hr-hora ${yAgora != null && Math.abs(h.y - yAgora) < 20 ? 'some' : ''}" aria-hidden="true" style="top:${h.y.toFixed(1)}px">${hm(h.min)}</div>`);

  const fixoTopo = ehHoje && m < e.inicio;
  const fixoBase = ehHoje && m > e.fim;
  return html`
    ${topo}
    ${fixoTopo ? html`<div class="hr-fixo"><span class="hr-fixo-ponto" aria-hidden="true"></span><span class="hr-fixo-hora">Agora ${hm(m)}</span><span>antes das aulas</span></div>` : ''}
    <div class="hr-linha" role="list" aria-label="Aulas de ${nomeDoDia(d.data).toLowerCase()}" style="height:${e.altura.toFixed(1)}px">
      <div class="hr-trilho" aria-hidden="true"></div>
      ${horas}${vaos}${cartoes}
      ${yAgora != null ? html`<div class="hr-agora-linha" aria-hidden="true" style="transform:translateY(${yAgora.toFixed(1)}px)"><span class="hr-agora-fio"></span><span class="hr-agora-ponto"></span><span class="hr-agora-hora">${hm(m)}</span></div>` : ''}
    </div>
    ${fixoBase ? html`<div class="hr-fixo base"><span class="hr-fixo-ponto" aria-hidden="true"></span><span class="hr-fixo-hora">Agora ${hm(m)}</span><span>aulas encerradas</span></div>` : ''}`;
}

// ---------- Folha de detalhe ----------

const fmtData = (iso) => {
  const d = deDataISO(iso);
  return d ? `${d.getDate()} de ${MESES[d.getMonth()].slice(0, 3)}` : '';
};

/** Faltas no detalhe da aula: a barra e o planejador das Notas, ou por que ainda não há número. */
const SEM_NUMERO = {
  abrir: 'Abra a aba Notas para as faltas aparecerem aqui.',
  ausente: 'Não achei esta disciplina nas suas Notas.',
  naoLancadas: 'O portal ainda não informa faltas desta disciplina.',
};

function faltasNoDetalhe(s, disciplina, aulas, motivo) {
  if (!s) {
    return html`<div class="hr-folha-faltas"><div class="rotulo">Faltas</div><div class="apoio">${SEM_NUMERO[motivo]}</div></div>`;
  }
  const plano = frasePlanoDeFaltas(s.restantes, encontrosQueCabem(s.restantes, encontrosDaDisciplina(aulas, disciplina, new Date())));
  return html`<div class="hr-folha-faltas"><div class="rotulo">Faltas</div>${linhaDeFaltas(s)}${plano ? html`<div class="apoio">${plano} É uma estimativa.</div>` : ''}</div>`;
}

function abrirDetalhe(aula, d, ehHoje, agora, professor, faltas) {
  const m = minutosDoDia(agora);
  // No professor a disciplina vem como "Disciplina · Turma" (aulasDoProfessor): a turma ganha linha própria.
  const corte = professor ? aula.disciplina.lastIndexOf(' · ') : -1;
  const titulo = corte > 0 ? aula.disciplina.slice(0, corte) : aula.disciplina;
  const turma = corte > 0 ? aula.disciplina.slice(corte + 3) : '';
  let estado = '';
  if (ehHoje) {
    const e = estadoDaAula(aula, m);
    if (e === 'agora') estado = html`<span class="selo hr-selo-agora"><i class="hr-vivo" aria-hidden="true"></i>Em andamento · faltam ${contagemTexto(aula.fimMin - m)}</span>`;
    else if (e === 'futura') estado = html`<span class="selo">Começa em ${contagemTexto(aula.inicioMin - m)}</span>`;
    else estado = html`<span class="selo neutro">Concluída</span>`;
  }
  const periodo = aula.valeDe || aula.valeAte
    ? [aula.valeDe ? `de ${fmtData(aula.valeDe)}` : '', aula.valeAte ? `até ${fmtData(aula.valeAte)}` : ''].filter(Boolean).join(' ')
    : '';
  const { folha, fechar } = abrirFolha(html`<div class="pilha hr-folha">
    <div>
      <h2>${titulo}</h2>
      <div class="apoio">${nomeDoDia(d.data)}, ${d.data.getDate()} de ${MESES[d.data.getMonth()].slice(0, 3)} · ${hm(aula.inicioMin)} às ${hm(aula.fimMin)}</div>
    </div>
    ${estado ? html`<div>${estado}</div>` : ''}
    <div class="grade3" style="margin:0">
      <div><div class="rotulo">Horário</div><div class="valor">${hm(aula.inicioMin)} às ${hm(aula.fimMin)}</div></div>
      <div><div class="rotulo">Duração</div><div class="valor">${duracaoTexto(aula.fimMin - aula.inicioMin)}</div></div>
      <div><div class="rotulo">Repete</div><div class="valor">${repete(aula.diaSemana)}</div></div>
      ${turma ? html`<div><div class="rotulo">Turma</div><div class="valor">${turma}</div></div>` : ''}
      ${periodo ? html`<div><div class="rotulo">Período</div><div class="valor">${periodo}</div></div>` : ''}
    </div>
    ${faltas}
    ${notaRodape('O portal não informa a sala das aulas.')}
    <button class="botao largo claro" data-hr-fechar>Fechar</button>
  </div>`);
  folha.querySelector('[data-hr-fechar]').addEventListener('click', fechar);
}

// ---------- Grade completa ----------

const horariosTexto = (d) => d.horarios.map((h) => `${hm(h.inicioMin)} às ${hm(h.fimMin)}`).join(' · ');

function linhaDaGrade(d, faltasDe, motivoDe) {
  // Turma que ainda vai começar não tem faltas a mostrar.
  const s = d.comecaEm ? null : faltasDe(d);
  const motivo = s || d.comecaEm ? '' : motivoDe(d);
  const semNumero = { naoLancadas: 'Faltas ainda não lançadas', ausente: 'Não achei nas suas Notas' }[motivo];
  return html`<span class="gr-aula">
    <span class="gr-nome">${d.disciplina}</span><span class="oculto-leitor">, </span>
    <span class="gr-hora">${horariosTexto(d)}</span>
    ${d.comecaEm ? html`<span class="oculto-leitor">, </span><span class="gr-hora">a partir de ${fmtData(d.comecaEm)}</span>` : ''}
    ${s ? html`<span class="oculto-leitor">, </span>${linhaDeFaltas(s)}` : semNumero ? html`<span class="oculto-leitor">, </span><span class="gr-hora">${semNumero}</span>` : ''}
  </span>`;
}

/** A semana normal inteira numa folha; tocar num dia fecha e mostra esse dia na agenda. */
function abrirGrade({ aulas, agora, faltasDe, motivoDe, notas, aoEscolherDia, aoAbrirNotas }) {
  const grade = gradeDaSemana(aulas, agora);
  const pausa = pausaDeAulas(agora);
  const convite = grade.some((d) => d.disciplinas.some((x) => !x.comecaEm && motivoDe(x) === 'abrir'));
  const semAulas = grade.every((d) => !d.disciplinas.length);
  const { folha, fechar } = abrirFolha(html`<div class="pilha gr-folha">
    <div class="linha gr-topo">
      <div class="cresce"><h2>Grade completa</h2><div class="apoio">${notas?.lidoEm ? rotuloAtualizado(notas.lidoEm, agora).replace('Atualizado', 'Faltas atualizadas') : 'Sua semana normal de aulas'}</div></div>
      <button class="botao-redondo claro tocavel" data-gr="fechar" aria-label="Fechar">${ic('fechar')}</button>
    </div>
    ${pausa ? html`<div class="gr-aviso">${ic('calendario')}<span>${pausa.nome} ${pausa.inicio > agora ? `a partir de ${diaMes(pausa.inicio)}` : 'em curso'}. As aulas voltam em ${diaMes(pausa.volta)}.</span></div>` : ''}
    ${semAulas
      ? html`<p class="apoio">Nenhuma aula no seu quadro de horários agora.</p>`
      : html`<ul class="gr-dias" role="list">${grade.map((d) => html`<li>
          <button class="gr-dia tocavel ${d.hoje ? 'hoje' : ''}" data-gr="dia" data-valor="${d.diaSemana}">
            <span class="gr-quando"><span aria-hidden="true">${d.nome.slice(0, 3)}</span><span class="oculto-leitor">${d.nome}</span>${d.hoje ? html`<span class="oculto-leitor">, </span><small>Hoje</small>` : ''}<span class="oculto-leitor">: </span></span>
            <span class="gr-aulas">${d.disciplinas.length ? d.disciplinas.map((x, k) => html`${k ? html`<span class="oculto-leitor">; </span>` : ''}${linhaDaGrade(x, faltasDe, motivoDe)}`) : html`<span class="gr-hora">Sem aula</span>`}</span>
          </button></li>`)}</ul>`}
    ${convite ? html`<button class="botao largo claro tocavel" data-gr="notas">${ic('abaNotas')} Abrir Notas para ver as faltas</button>` : ''}
  </div>`);
  folha.addEventListener('click', (e) => {
    const alvo = e.target.closest('[data-gr]');
    if (!alvo) return;
    fechar();
    if (alvo.dataset.gr === 'dia') aoEscolherDia(Number(alvo.dataset.valor));
    if (alvo.dataset.gr === 'notas') aoAbrirNotas();
  });
}

// ---------- Tela ----------

export default async function horarios(tela, { ir, perfil, acoes }) {
  let falha = '';
  let aulasAtuais = null; // guardadas no desenho, para o toque gerar o .ics sem esperar (o Safari exige o toque "quente")
  let semanaAtual = null;
  let notasAtuais = null; // Notas salvas e faltas anotadas, só do aluno: nenhum pedido novo ao portal
  let anotacoesAtuais = {};
  const faltasDe = (turma) => faltasDaDisciplina(notasAtuais, anotacoesAtuais, turma);
  const motivoDe = (turma) => (professor ? '' : faltasSemNumero(notasAtuais, turma));
  const lerFaltas = async () => {
    if (!professor) [notasAtuais, anotacoesAtuais] = await Promise.all([ler('notas'), lerTodasAnotacoes()]);
  };
  let sel = 0; // índice do dia escolhido em semanaAtual (0 = hoje)
  let diaDoDesenho = ''; // quando vira o dia (meia-noite), redesenha tudo
  let chaveAnunciada = '';
  const professor = perfil === 'professor';

  const pegar = (seletor) => tela.querySelector(seletor);

  async function desenhar(carregando = false) {
    const agora = new Date();
    const dados = professor ? await ler('professor') : await ler('horarios');
    // Sem nada lido ainda, null (e não []), para cair no esqueleto/vazio e não afirmar "sem aula".
    const aulas = professor ? (dados ? aulasDoProfessor(dados.turmas ?? []) : null) : dados?.aulas;
    aulasAtuais = aulas;
    await lerFaltas();
    const hojeISO = dataISO(agora);
    if (hojeISO !== diaDoDesenho) sel = 0; // virou o dia: a semana recomeça em hoje
    diaDoDesenho = hojeISO;
    // Cada dia da semana a partir de hoje, com a data real (para respeitar o período da turma), os feriados e o
    // recesso e as férias do calendário acadêmico.
    semanaAtual = aulas ? semanaLonga(aulas, agora) : null;
    const f = semanaAtual ? faseDoDia(semanaAtual, agora) : null;
    if (f) chaveAnunciada = chaveDaFase(f);

    remontar(tela.querySelector('.pilha'), html`
      ${cabecalho({
        titulo: 'Horários',
        sub: dados ? rotuloAtualizado(dados.lidoEm, agora) : 'Semana',
        acoes: html`${aulas ? html`<button class="botao-pilula vidro tocavel hr-btn-hoje" data-acao="hr-hoje" aria-label="Voltar para hoje" ${sel === 0 ? cru('hidden') : ''}>${ic('voltar')}Hoje</button>` : ''}${botaoRedondo('menu', 'Menu', 'menu')}`,
      })}
      ${professor ? '' : await avisoSemEticket()}
      ${(await expirado(professor ? 'professor' : 'portal')) && !dados ? faixaExpirada('portal') : ''}
      ${falha ? faixaFalha(falha) : ''}
      ${!aulas
        ? html`<div class="cartao">${carregando ? esqueleto(4) : vazio('horarios', 'Ainda não li seus horários', 'Puxe para baixo para tentar de novo.')}</div>`
        : html`
          <section class="cartao tingido hr-agora">${cartaoAgora(f, semanaAtual, faltasDe)}</section>
          <button class="botao claro largo tocavel" data-acao="hr-grade" aria-haspopup="dialog">${ic('quadroSemana')} Ver grade completa</button>
          <div class="hr-dias-faixa">${pilulas(semanaAtual.slice(0, 7), sel)}</div>
          <section class="hr-palco" id="hr-painel" role="tabpanel" aria-labelledby="hr-aba-${sel}">
            <div class="hr-dia">${linhaDoTempo(semanaAtual, sel, agora, f, faltasDe)}</div>
          </section>`}
      ${aulas?.length ? html`<button class="botao claro largo tocavel" data-acao="agenda">${ic('calendario')} Adicionar ao Calendário</button>` : ''}
      ${aulas ? notaRodape('O portal não informa a sala das aulas.') : ''}
    `);
  }

  /** A cada minuto: só o que é vivo (cartão Agora e a linha do tempo de hoje), sem refazer a tela. */
  function atualizarVivo() {
    if (!aulasAtuais || !semanaAtual) return;
    const agora = new Date();
    if (dataISO(agora) !== diaDoDesenho) {
      desenhar();
      return;
    }
    semanaAtual = semanaLonga(aulasAtuais, agora);
    const f = faseDoDia(semanaAtual, agora);
    const cartao = pegar('.hr-agora');
    const chave = chaveDaFase(f);
    if (cartao) {
      if (chave !== chaveAnunciada) {
        // Mudou a fase: conteúdo novo entra com um leve movimento, e o leitor de tela ouve só isto.
        montar(cartao, cartaoAgora(f, semanaAtual, faltasDe));
        cartao.querySelector('.hr-agora-in')?.classList.add('hr-troca');
        anunciar(textoDaFase(f));
        chaveAnunciada = chave;
      } else {
        remontar(cartao, cartaoAgora(f, semanaAtual, faltasDe)); // mexe só nos números, no anel e nas classes
      }
    }
    if (sel === 0) {
      const dia = pegar('.hr-dia');
      if (dia) remontar(dia, linhaDoTempo(semanaAtual, 0, agora, f, faltasDe));
    }
  }

  /** Troca o dia escolhido sem redesenhar a tela: pílulas, botão Hoje e o painel. */
  function escolherDia(i, { foco = false } = {}) {
    if (!semanaAtual || i < 0 || i > 6 || i === sel) return;
    const direcao = i > sel ? 1 : -1;
    sel = i;
    const agora = new Date();
    const f = faseDoDia(semanaAtual, agora);
    const faixa = pegar('.hr-dias-faixa');
    if (faixa) remontar(faixa, pilulas(semanaAtual.slice(0, 7), sel));
    const hoje = pegar('.hr-btn-hoje');
    if (hoje) hoje.hidden = sel === 0;
    pegar('.hr-palco')?.setAttribute('aria-labelledby', `hr-aba-${sel}`);
    const dia = pegar('.hr-dia');
    if (dia) {
      montar(dia, linhaDoTempo(semanaAtual, sel, agora, f, faltasDe));
      // Desliza do lado para onde se foi (fade só, com movimento reduzido).
      const quadros = semMovimento()
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 0, transform: `translateX(${direcao * 28}px)` }, { opacity: 1, transform: 'none' }];
      dia.animate?.(quadros, { duration: semMovimento() ? 150 : 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    }
    if (foco) pegar(`#hr-aba-${sel}`)?.focus({ preventScroll: true });
  }

  montar(tela, html`<div class="pilha entra"></div>`);
  barraCompacta(tela, 'Horários');
  acoes.menu = () => ir('menu');
  acoes['entrar-portal'] = () => ir('login/portal');
  acoes.agenda = async () => {
    const { texto, eventos, prazoPadrao } = gerarIcs(aulasAtuais ?? []);
    if (!eventos) return avisar('Não há aulas para adicionar ao Calendário.');
    if (!(await entregarIcs(texto))) return;
    // Sem o fim do período no portal, as aulas repetem por 4 meses.
    if (prazoPadrao) avisar('As aulas se repetem por 4 meses, porque o portal não informa o fim do período.');
  };
  acoes['hr-dia'] = (el) => escolherDia(Number(el.dataset.valor), { foco: true });
  acoes['hr-hoje'] = () => escolherDia(0, { foco: true });
  const irParaDia = (i) => {
    escolherDia(i);
    pegar('.hr-dias-faixa')?.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'start' });
    pegar(`#hr-aba-${sel}`)?.focus({ preventScroll: true });
  };
  acoes['hr-ir'] = (el) => irParaDia(Number(el.dataset.valor));
  acoes['hr-grade'] = async () => {
    await lerFaltas(); // as Notas podem ter terminado de ler depois que esta tela foi desenhada
    if (!aulasAtuais || !tela.isConnected || document.querySelector('.folha')) return;
    abrirGrade({ aulas: aulasAtuais, agora: new Date(), faltasDe, motivoDe, notas: notasAtuais,
      // Pelo dia da semana, na hora do toque: o dia pode ter virado com a folha aberta.
      aoEscolherDia: (diaSemana) => irParaDia(semanaAtual.findIndex((d) => diaDaSemana(d.data) === diaSemana)),
      aoAbrirNotas: () => ir('notas') });
  };
  acoes['hr-aula'] = async (el) => {
    await lerFaltas();
    if (!tela.isConnected || document.querySelector('.folha')) return;
    const [i, k] = el.dataset.valor.split(':').map(Number);
    const d = semanaAtual?.[i];
    const aula = d && ordenarAulas(d.lista)[k];
    if (!aula) return;
    const faltas = professor ? '' : faltasNoDetalhe(faltasDe(aula), aula.disciplina, aulasAtuais, motivoDe(aula));
    abrirDetalhe(aula, d, i === 0, new Date(), professor, faltas);
  };

  // Pílulas como abas: setas trocam o dia, Home volta para hoje, End vai ao último.
  tela.addEventListener('keydown', (e) => {
    if (!e.target.closest?.('.hr-dias')) return;
    const alvo = { ArrowRight: sel + 1, ArrowLeft: sel - 1, Home: 0, End: 6 }[e.key];
    if (alvo === undefined) return;
    e.preventDefault();
    escolherDia(Math.max(0, Math.min(6, alvo)), { foco: true });
  });

  // Deslizar na horizontal sobre a linha do tempo troca de dia. Não começa rente à borda esquerda (é o gesto de
  // voltar do iOS) e não bloqueia a rolagem vertical: só decide no fim do toque.
  let toque = null;
  tela.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    toque = e.touches.length === 1 && t.clientX >= 24 && e.target.closest?.('.hr-palco') ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  // Segundo dedo (pinça para ampliar): não é troca de dia.
  tela.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) toque = null;
  }, { passive: true });
  tela.addEventListener('touchend', (e) => {
    if (!toque) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - toque.x;
    const dy = t.clientY - toque.y;
    toque = null;
    // |dy| até 70: acima disso pode ser o puxar para atualizar (80 px), e os dois não podem disparar juntos.
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.3 || Math.abs(dy) > 70) return;
    const alvo = sel + (dx < 0 ? 1 : -1);
    if (alvo < 0 || alvo > 6) return;
    vibrarLeve();
    escolherDia(alvo);
  });

  const tem = professor ? await ler('professor') : await ler('horarios');
  await desenhar(!tem);

  // Relógio: acorda na virada de cada minuto; para com o app em segundo plano e quando a tela sai.
  let relogio = 0;
  const parar = () => {
    clearTimeout(relogio);
    document.removeEventListener('visibilitychange', aoMudarVisibilidade);
  };
  const agendar = () => {
    clearTimeout(relogio);
    if (document.hidden) return;
    relogio = setTimeout(tique, 60000 - (Date.now() % 60000) + 50);
  };
  function tique() {
    if (!tela.isConnected) return parar();
    atualizarVivo();
    agendar();
  }
  function aoMudarVisibilidade() {
    if (!tela.isConnected) return parar();
    if (document.hidden) return clearTimeout(relogio);
    atualizarVivo(); // pode ter passado muito tempo: recalcula já
    agendar();
  }
  document.addEventListener('visibilitychange', aoMudarVisibilidade);
  agendar();

  async function atualizar() {
    falha = '';
    try {
      await (professor ? atualizarProfessor() : atualizarHorarios());
      sincronizarAgenda().catch(() => {});
    } catch (e) {
      falha = fraseDeFalha(e, 'o Portal', (await ler(professor ? 'professor' : 'horarios'))?.lidoEm);
    }
    await desenhar();
  }
  tela.addEventListener('atualizar', atualizar);
  puxarParaAtualizar(tela, atualizar);
  if (!tem) await atualizar();
}
