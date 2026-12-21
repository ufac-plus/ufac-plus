// Painel institucional das métricas anônimas (issue #25): GET /metricas/painel.
// A página não traz dado nenhum: pede a senha das métricas, guarda no navegador de quem olha (localStorage)
// e lê /metricas/resumo do mesmo endereço. Nada de fora (sem CDN, sem fonte externa); CSP com nonce por pedido
// e zero estilos inline (toda largura/posição dinâmica usa atributos SVG ou classes CSS).

/**
 * Números dos cartões, evolução diária, crescimento de logins e ritmo semanal.
 * Roda no navegador (vai para a página com toString), então não pode usar nada de fora desta função.
 */
export function numerosDoPainel(resumo) {
  const porDia = new Map((resumo.ativosPorDia || []).map((l) => [l.dia, l.n]));
  const loginsDiaMapa = new Map((resumo.loginsPorDia || []).map((l) => [l.dia, l.n]));
  const dias = [];
  const fim = new Date(`${resumo.periodo.ate}T00:00:00Z`);
  for (let d = new Date(`${resumo.periodo.de}T00:00:00Z`); d <= fim; d.setUTCDate(d.getUTCDate() + 1)) {
    const dia = d.toISOString().slice(0, 10);
    dias.push({ dia, n: porDia.get(dia) || 0 });
  }
  const ultimos7 = dias.slice(-7);
  const pico = dias.reduce((melhor, l) => (l.n > 0 && (!melhor || l.n > melhor.n) ? l : melhor), null);
  const pessoasDia = dias.reduce((s, l) => s + l.n, 0);
  const diasAtivos = dias.filter((l) => l.n > 0).length;
  const media7 = ultimos7.length ? ultimos7.reduce((s, l) => s + l.n, 0) / ultimos7.length : 0;
  const mediaPeriodo = dias.length ? pessoasDia / dias.length : 0;

  const mediaMovel7 = dias.map((_, i) => {
    const inicio = Math.max(0, i - 6);
    const fatia = dias.slice(inicio, i + 1);
    return fatia.reduce((s, x) => s + x.n, 0) / fatia.length;
  });

  const totalLogins = resumo.totalLogins || 0;
  const somaLoginsNoPeriodo = dias.reduce((s, l) => s + (loginsDiaMapa.get(l.dia) || 0), 0);
  const baseInicial =
    typeof resumo.loginsAntes === 'number'
      ? resumo.loginsAntes
      : Math.max(0, totalLogins - somaLoginsNoPeriodo);

  let acumulado = baseInicial;
  const novosLoginsPorDia = dias.map((l) => {
    const n = loginsDiaMapa.get(l.dia) || 0;
    acumulado += n;
    return { dia: l.dia, n, acumulado };
  });

  const taxaRecorrencia7Pct = totalLogins > 0 ? Math.min(100, (media7 / totalLogins) * 100) : 0;

  const picoDiaPeriodo = dias.reduce((m, l) => Math.max(m, l.n), 0);
  const ativosPeriodo = typeof resumo.ativosNoPeriodo === 'number' ? resumo.ativosNoPeriodo : picoDiaPeriodo;
  const ativosAnterior =
    typeof resumo.ativosAnterior === 'number' ? resumo.ativosAnterior : (resumo.usoAnteriorTotal || 0);
  const deAnterior = resumo.periodo?.deAnterior;
  const primeiroDia = resumo.primeiroDia || null;
  const janelaAnteriorCompleta = !primeiroDia || !deAnterior || primeiroDia <= deAnterior;
  const historicoAnteriorParcial = Boolean(
    ativosAnterior > 0 && primeiroDia && deAnterior && primeiroDia > deAnterior,
  );
  const variacaoUsoPct =
    ativosAnterior > 0 && janelaAnteriorCompleta
      ? ((ativosPeriodo - ativosAnterior) / ativosAnterior) * 100
      : null;

  const ordemSemana = [
    { indice: 1, rotulo: 'Seg' },
    { indice: 2, rotulo: 'Ter' },
    { indice: 3, rotulo: 'Qua' },
    { indice: 4, rotulo: 'Qui' },
    { indice: 5, rotulo: 'Sex' },
    { indice: 6, rotulo: 'Sáb' },
    { indice: 0, rotulo: 'Dom' },
  ];
  const acumSemana = new Map(ordemSemana.map((s) => [s.indice, { ...s, total: 0, diasContados: 0 }]));
  for (const l of dias) {
    const wd = new Date(`${l.dia}T12:00:00Z`).getUTCDay();
    const item = acumSemana.get(wd);
    if (item) {
      item.total += l.n;
      item.diasContados += 1;
    }
  }
  const porDiaSemana = ordemSemana.map((s) => {
    const item = acumSemana.get(s.indice);
    return {
      indice: item.indice,
      rotulo: item.rotulo,
      total: item.total,
      diasContados: item.diasContados,
      media: item.diasContados > 0 ? item.total / item.diasContados : 0,
    };
  });

  const letivos = porDiaSemana.filter((s) => s.indice >= 1 && s.indice <= 5);
  const fds = porDiaSemana.filter((s) => s.indice === 0 || s.indice === 6);
  const somaLetivosDias = letivos.reduce((s, x) => s + x.diasContados, 0);
  const somaFdsDias = fds.reduce((s, x) => s + x.diasContados, 0);
  const mediaDiasLetivos = somaLetivosDias > 0 ? letivos.reduce((s, x) => s + x.total, 0) / somaLetivosDias : 0;
  const mediaFimDeSemana = somaFdsDias > 0 ? fds.reduce((s, x) => s + x.total, 0) / somaFdsDias : 0;
  const razaoLetivoFds = mediaFimDeSemana > 0 ? mediaDiasLetivos / mediaFimDeSemana : null;

  return {
    dias,
    hoje: dias.at(-1)?.n || 0,
    ontem: dias.at(-2)?.n || 0,
    media7,
    mediaPeriodo,
    pessoasDia,
    ativosPeriodo,
    ativosAnterior,
    diasAtivos,
    pico,
    totalLogins,
    mediaMovel7,
    novosLoginsPorDia,
    novosLoginsPeriodo: somaLoginsNoPeriodo,
    taxaRecorrencia7Pct,
    variacaoUsoPct,
    historicoAnteriorParcial,
    porDiaSemana,
    mediaDiasLetivos,
    mediaFimDeSemana,
    razaoLetivoFds,
  };
}

/**
 * Agrupa cursos e seus respectivos períodos (ex.: "Bacharelado em Direito · 8º") em hierarquia Curso -> Semestres
 * e gera a distribuição contínua do 1º ao último período presente na UFAC. Autocontida para rodar no navegador.
 */
export function agruparCursosEPeriodos(mapaCurso = {}, mapaCursoPeriodo = {}, totalReferencia = 0) {
  const mapa = new Map();

  for (const [curso, qtd] of Object.entries(mapaCurso || {})) {
    const n = Number(qtd) || 0;
    if (curso && n > 0) {
      let reg = mapa.get(curso);
      if (!reg) {
        reg = { nome: curso, totalDireto: 0, porPeriodo: new Map() };
        mapa.set(curso, reg);
      }
      reg.totalDireto += n;
    }
  }

  const totaisPorPeriodo = new Map();
  for (const [chave, qtd] of Object.entries(mapaCursoPeriodo || {})) {
    const n = Number(qtd) || 0;
    if (n <= 0) continue;
    const m = String(chave).match(/^(.*) · (\d{1,2})º$/);
    if (!m) continue;
    const nomeCurso = m[1].trim();
    const p = Number.parseInt(m[2], 10);
    if (!nomeCurso || !Number.isInteger(p) || p < 1 || p > 20) continue;
    let reg = mapa.get(nomeCurso);
    if (!reg) {
      reg = { nome: nomeCurso, totalDireto: 0, porPeriodo: new Map() };
      mapa.set(nomeCurso, reg);
    }
    reg.porPeriodo.set(p, (reg.porPeriodo.get(p) || 0) + n);
    totaisPorPeriodo.set(p, (totaisPorPeriodo.get(p) || 0) + n);
  }

  const cursos = [];
  for (const reg of mapa.values()) {
    const somaComPeriodo = [...reg.porPeriodo.values()].reduce((s, x) => s + x, 0);
    const total = Math.max(reg.totalDireto, somaComPeriodo);
    if (total <= 0) continue;
    const periodos = [...reg.porPeriodo.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([periodo, n]) => ({
        periodo,
        rotulo: `${periodo}º`,
        n,
        pctCurso: total > 0 ? (n / total) * 100 : 0,
      }));
    const semPeriodo = Math.max(0, total - somaComPeriodo);
    const periodoLider = periodos.reduce(
      (melhor, item) => (!melhor || item.n > melhor.n ? item : melhor),
      null,
    );
    cursos.push({
      nome: reg.nome,
      total,
      somaComPeriodo,
      semPeriodo,
      periodoLider,
      periodos,
    });
  }

  cursos.sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'));
  const somaCursos = cursos.reduce((s, c) => s + c.total, 0);
  const baseTotal = Math.max(Number(totalReferencia) || 0, somaCursos);
  for (const c of cursos) c.pctTotal = baseTotal > 0 ? (c.total / baseTotal) * 100 : 0;

  const totalComPeriodo = [...totaisPorPeriodo.values()].reduce((s, x) => s + x, 0);
  const maiorPeriodo = totaisPorPeriodo.size ? Math.max(...totaisPorPeriodo.keys()) : 0;
  const maxEscala = maiorPeriodo > 0 ? Math.min(20, Math.max(8, maiorPeriodo)) : 0;
  const porPeriodo = [];
  for (let p = 1; p <= maxEscala; p++) {
    const n = totaisPorPeriodo.get(p) || 0;
    porPeriodo.push({
      periodo: p,
      rotulo: `${p}º`,
      n,
      pct: totalComPeriodo > 0 ? (n / totalComPeriodo) * 100 : 0,
    });
  }

  let nIng = 0;
  let nMeio = 0;
  let nFim = 0;
  for (const [p, v] of totaisPorPeriodo.entries()) {
    if (p >= 1 && p <= 2) nIng += v;
    else if (p >= 3 && p <= 6) nMeio += v;
    else if (p >= 7 && p <= 20) nFim += v;
  }
  const ing = { n: nIng, pct: totalComPeriodo > 0 ? (nIng / totalComPeriodo) * 100 : 0 };
  const meio = { n: nMeio, pct: totalComPeriodo > 0 ? (nMeio / totalComPeriodo) * 100 : 0 };
  const fim = { n: nFim, pct: totalComPeriodo > 0 ? (nFim / totalComPeriodo) * 100 : 0 };

  return {
    cursos,
    totalCursos: cursos.length,
    somaCursos,
    totalComPeriodo,
    semCurso: Math.max(0, baseTotal - somaCursos),
    porPeriodo,
    faixas: {
      ingressantes: { rotulo: 'Ingressantes (1º e 2º)', ...ing },
      intermediarios: { rotulo: 'Meio do curso (3º ao 6º)', ...meio },
      concluintes: { rotulo: 'Finais (7º+)', ...fim },
    },
  };
}

/**
 * Agrupa as 13 áreas do app em 3 frentes institucionais compreensíveis para a Reitoria.
 * Autocontida para rodar no navegador.
 */
export function agruparAreasPorEixo(mapaAreas = {}, pessoasDia = 0) {
  const eixos = [
    {
      id: 'ru',
      titulo: 'Restaurante Universitário',
      itens: [
        ['ru', 'Aba RU'],
        ['qr', 'QR do RU'],
        ['historico', 'Histórico do RU'],
        ['recarga', 'Recarga'],
      ],
    },
    {
      id: 'academico',
      titulo: 'Vida Acadêmica',
      itens: [
        ['inicio', 'Início'],
        ['notas', 'Notas'],
        ['horarios', 'Horários'],
        ['relatorios', 'Relatórios'],
        ['classroom', 'Classroom'],
        ['turmas', 'Turmas'],
      ],
    },
    {
      id: 'campus',
      titulo: 'Campus e Oportunidades',
      itens: [
        ['biblioteca', 'Biblioteca'],
        ['editais', 'Editais'],
        ['mapa', 'Mapa do campus'],
      ],
    },
  ];

  const base = Math.max(0, Number(pessoasDia) || 0);
  const resultadoEixos = eixos.map((eixo) => {
    const areas = eixo.itens
      .map(([chave, rotulo]) => {
        const n = Number(mapaAreas?.[chave]) || 0;
        return { chave, rotulo, n, pct: base > 0 ? Math.min(100, (n / base) * 100) : 0 };
      })
      .filter((a) => a.n > 0)
      .sort((a, b) => b.n - a.n || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
    const picoEixo = areas.length ? areas[0].n : 0;
    return {
      id: eixo.id,
      titulo: eixo.titulo,
      areas,
      picoEixo,
      pctAlcance: base > 0 ? Math.min(100, (picoEixo / base) * 100) : 0,
    };
  });

  const maxArea = Math.max(0, ...resultadoEixos.flatMap((e) => e.areas.map((a) => a.n)));
  return {
    eixos: resultadoEixos,
    maxArea,
    alcanceRuPct: resultadoEixos[0].pctAlcance,
    alcanceAcademicoPct: resultadoEixos[1].pctAlcance,
  };
}

const CSS = `
:root{
  --bg:#F3F5F9;--surface:#FFFFFF;--surfaceSub:#F8FAFC;--text:#0E1726;--muted:#536074;
  --border:#E3E8F0;--chrome:#E6EBF2;--primary:#0B4FA8;--primaryStrong:#083B82;
  --onPrimaryMuted:#D3E1F7;--accent:#F2A516;--accentInk:#8A5300;--accentBg:#FFF4DB;
  --verde:#1F7A44;--verdeBg:#E1F4E8;--barra:#0B4FA8;--barra2:#2E7AD9;--barra3:#6FA8EB;
  --barra4:#94A3B8;--barra5:#CBD5E1;--barraSec:#64748B;--barraFundo:#E7EEF8;
  --perigo:#B42318;--perigoFundo:#FDE8E6;--grid:#E9EEF5;
}
@media (prefers-color-scheme:dark){:root{
  --bg:#0A0F1A;--surface:#141B2A;--surfaceSub:#101624;--text:#E9EEF6;--muted:#9AA6BA;
  --border:#232D40;--chrome:#1A2233;--primary:#16438C;--primaryStrong:#1E3A8A;
  --onPrimaryMuted:#C6D7F4;--accent:#F5B23A;--accentInk:#F8C76A;--accentBg:#3A2A0A;
  --verde:#7BD69E;--verdeBg:#163323;--barra:#7CB0FF;--barra2:#5592F5;--barra3:#3B73D1;
  --barra4:#94A3B8;--barra5:#475569;--barraSec:#94A3B8;--barraFundo:#1B2740;
  --perigo:#FF9C8F;--perigoFundo:#3A1714;--grid:#1E293B;
}}
*{box-sizing:border-box}
body{
  margin:0;background:var(--bg);color:var(--text);
  font:15px/1.45 "Plus Jakarta Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,system-ui,sans-serif;
  -webkit-font-smoothing:antialiased;
}
main{max-width:1140px;margin:0 auto;padding:24px 20px 56px}
header.topo{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;justify-content:space-between;margin-bottom:20px}
.marca{display:flex;align-items:center;gap:12px}
.logo-svg{width:40px;height:40px;flex:none;border-radius:12px;background:var(--primary);padding:7px;color:#fff}
.logo-borla{fill:var(--accent)}
h1{font-size:24px;font-weight:800;letter-spacing:-.02em;margin:0}
.sub-linha{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:4px}
.sub{color:var(--muted);font-size:13px}
.selo-lgpd{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:600;color:var(--verde);background:var(--verdeBg);padding:3px 9px;border-radius:999px}
.acoes{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.seletor{display:flex;background:var(--chrome);border-radius:12px;padding:3px;gap:2px}
.seletor button{border:0;background:transparent;color:var(--muted);font-family:inherit;font-weight:600;font-size:13px;padding:7px 11px;border-radius:9px;cursor:pointer;min-height:36px;transition:background-color .15s,color .15s}
.seletor button[aria-pressed=true]{background:var(--surface);color:var(--text);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.botao{border:1px solid var(--border);background:var(--surface);color:var(--text);font-family:inherit;font-weight:600;font-size:13px;padding:8px 13px;border-radius:12px;cursor:pointer;min-height:40px;transition:background-color .15s,border-color .15s}
.botao:hover{border-color:var(--muted)}
.botao[aria-pressed=true]{background:var(--primary);border-color:var(--primary);color:#fff}
.botao.primario{background:var(--primary);border-color:var(--primary);color:#fff}
.botao.primario:hover{background:var(--primaryStrong)}
.botao.pequeno{min-height:32px;padding:5px 10px;font-size:12px;border-radius:9px}

.banner-reuniao{display:none;background:var(--surface);border:1px solid var(--border);border-left:4px solid var(--primary);border-radius:14px;padding:12px 16px;margin-bottom:16px;justify-content:space-between;align-items:center;gap:12px}
.banner-reuniao strong{font-size:14px}
.banner-reuniao span{font-size:13px;color:var(--muted)}
.modo-reuniao .banner-reuniao{display:flex}
.modo-reuniao .so-operacional,.modo-reuniao .busca-cursos{display:none!important}

.secao{margin-top:26px}
.secao-topo{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;justify-content:space-between;margin-bottom:12px}
.secao-titulo{font-size:18px;font-weight:800;letter-spacing:-.015em;margin:0}
.secao-desc{font-size:13px;color:var(--muted);margin:2px 0 0}

.cartao{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:18px}
.cartoes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
@media (max-width:920px){.cartoes{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:520px){.cartoes{grid-template-columns:1fr}}
.destaque{background:var(--primary);border-color:var(--primary);color:#fff}
.destaque .rotulo,.destaque .nota{color:var(--onPrimaryMuted)}
.rotulo{font-size:13px;font-weight:600;color:var(--muted)}
.valor{font-size:32px;font-weight:800;line-height:1.12;margin:6px 0 4px;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.nota{font-size:12.5px;color:var(--muted);line-height:1.4}
.delta{display:inline-flex;align-items:center;font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;margin-bottom:4px;font-variant-numeric:tabular-nums}
.delta.pos{background:var(--verdeBg);color:var(--verde)}
.delta.neg{background:var(--perigoFundo);color:var(--perigo)}

.grade-evolucao{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:14px;align-items:stretch}
.pilha-lateral{display:grid;gap:14px;grid-template-rows:1fr 1fr}
.grade-academica{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.35fr);gap:14px;align-items:start}
.grade-final{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:14px;align-items:start}
@media (max-width:900px){
  .grade-evolucao,.grade-academica,.grade-final{grid-template-columns:1fr}
  .pilha-lateral{grid-template-rows:auto}
}

.cartao-cabeca{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start;justify-content:space-between;margin-bottom:8px}
.cartao h2,.cartao h3{font-size:16px;font-weight:700;margin:0;letter-spacing:-.01em}
.legenda{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--muted);align-items:center}
.leg-item{display:inline-flex;align-items:center;gap:5px}
.amostra{width:10px;height:10px;border-radius:3px;display:inline-block}
.amostra.azul{background:var(--barra)}
.amostra.ambar{background:var(--accent)}
.amostra.sec{background:var(--barraSec)}
.amostra.linha-mm{width:14px;height:3px;border-radius:2px;background:var(--accent)}

.grafico svg{display:block;width:100%;height:auto;overflow:visible}
.svg-eixo{fill:var(--muted);font-size:11px;font-variant-numeric:tabular-nums}
.svg-valor{fill:var(--text);font-size:11px;font-weight:700;font-variant-numeric:tabular-nums}
.svg-grid{stroke:var(--grid);stroke-width:1}
.svg-coluna{fill:var(--barra);cursor:pointer;transition:opacity .15s}
.svg-coluna:hover,.svg-coluna:focus-visible{opacity:.82;outline:none}
.svg-coluna.hoje{fill:var(--accent)}
.svg-coluna.fds{fill:var(--barraSec);opacity:.55}
.svg-mm{fill:none;stroke:var(--accent);stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.svg-pico-ponto{fill:var(--surface);stroke:var(--primary);stroke-width:2.2}
.svg-area{fill:var(--barra);fill-opacity:.12}
.svg-linha-acum{fill:none;stroke:var(--barra);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.svg-ponto-acum{fill:var(--barra)}
.leitura-dia{margin-top:8px;padding:8px 12px;border-radius:10px;background:var(--surfaceSub);border:1px solid var(--border);font-size:13px;font-weight:600;color:var(--text);font-variant-numeric:tabular-nums;min-height:36px;display:flex;align-items:center}

.faixas{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:10px 0 12px}
@media (max-width:520px){.faixas{grid-template-columns:1fr}}
.faixa-box{background:var(--surfaceSub);border:1px solid var(--border);border-radius:12px;padding:10px}
.faixa-box .f-rot{font-size:12px;color:var(--muted);font-weight:600}
.faixa-box .f-val{font-size:20px;font-weight:800;font-variant-numeric:tabular-nums;margin-top:2px}
.faixa-box .f-pct{font-size:12px;color:var(--muted);font-weight:600;margin-left:5px}

.svg-trilho{width:100%;height:8px;display:block}
.svg-trilho-10{width:100%;height:10px;display:block}
.svg-trilho-12{width:100%;height:12px;display:block}
.svg-fundo{fill:var(--barraFundo)}
.svg-seg-1{fill:var(--barra)}
.svg-seg-2{fill:var(--barra2)}
.svg-seg-3{fill:var(--barra3)}
.svg-seg-4{fill:var(--accent)}
.svg-seg-5{fill:var(--verde)}
.svg-seg-6{fill:var(--barra4)}

.busca-cursos{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0 12px}
.busca-cursos input{flex:1;min-width:180px;font:inherit;font-size:13px;padding:8px 12px;border-radius:10px;border:1px solid var(--border);background:var(--surfaceSub);color:var(--text)}
.cursos-lista{display:grid;gap:10px;margin-top:10px}
details.curso-item{border:1px solid var(--border);border-radius:14px;background:var(--surfaceSub);overflow:hidden}
details.curso-item[open]{background:var(--surface)}
details.curso-item summary{list-style:none;cursor:pointer;padding:12px 14px;display:grid;gap:7px}
details.curso-item summary::-webkit-details-marker{display:none}
.curso-topo{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.curso-nome{font-weight:700;font-size:14px;overflow-wrap:anywhere}
.curso-num{font-weight:800;font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap}
.curso-num small{font-weight:500;color:var(--muted);margin-left:5px}
.curso-meta{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;color:var(--muted)}
.curso-seta{font-size:11px;font-weight:700;color:var(--primary)}
details.curso-item[open] .curso-seta{opacity:.75}
.curso-corpo{border-top:1px solid var(--border);padding:12px 14px;background:var(--surface);display:grid;gap:8px}
.semestres-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:8px}
.semestre-cel{background:var(--surfaceSub);border:1px solid var(--border);border-radius:10px;padding:8px 10px;display:grid;gap:5px}
.semestre-topo{display:flex;justify-content:space-between;align-items:baseline;gap:6px;font-size:13px}
.semestre-topo strong{font-weight:700}
.semestre-topo span{font-variant-numeric:tabular-nums;font-weight:700}
.semestre-topo small{color:var(--muted);font-weight:500;margin-left:4px}

.eixo-bloco{margin-top:14px;padding-top:12px;border-top:1px solid var(--border)}
.eixo-bloco:first-of-type{margin-top:10px;padding-top:0;border-top:0}
.eixo-nome{font-size:13px;font-weight:700;color:var(--muted);margin-bottom:8px}
.lista{list-style:none;margin:0;padding:0;display:grid;gap:9px}
.item .topo{display:flex;justify-content:space-between;gap:12px;font-size:13.5px;margin-bottom:4px}
.item .nome{overflow-wrap:anywhere}
.item .num{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.item .num small{font-weight:500;color:var(--muted);margin-left:6px}

.pilulas{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.pilula{background:var(--surfaceSub);border:1px solid var(--border);border-radius:10px;padding:6px 10px;font-size:12.5px;font-weight:600;font-variant-numeric:tabular-nums}
.pilula strong{color:var(--primary);margin-left:4px}

.comp-bloco{margin-top:14px;padding-top:14px;border-top:1px solid var(--border)}
.comp-bloco:first-of-type{margin-top:8px;padding-top:0;border-top:0}
.comp-titulo{font-size:13px;font-weight:700;margin-bottom:7px}
.comp-legenda{display:flex;flex-wrap:wrap;gap:12px;margin-top:7px;font-size:12.5px;font-variant-numeric:tabular-nums}

details.tecnico{margin-top:16px;border-top:1px solid var(--border);padding-top:12px}
details.tecnico summary{cursor:pointer;font-size:13px;font-weight:600;color:var(--muted)}
details.tecnico .lista{margin-top:10px}

.vazio{color:var(--muted);font-size:14px;margin:10px 0 0}
.entrar{max-width:400px;margin:12vh auto 0}
.entrar label{display:block;font-size:13px;font-weight:600;margin:16px 0 6px}
.entrar input{width:100%;font:inherit;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-height:44px}
.entrar .botao{width:100%;margin-top:12px}
.erro{background:var(--perigoFundo);color:var(--perigo);border-radius:12px;padding:10px 12px;font-size:14px;margin-top:12px}
.rodape{color:var(--muted);font-size:12.5px;margin-top:24px;line-height:1.55;border-top:1px solid var(--border);padding-top:16px}
.esquecer{margin-top:12px}
.esqueleto{height:108px;border-radius:18px;background:linear-gradient(90deg,var(--chrome),var(--surface),var(--chrome));background-size:200% 100%;animation:brilho 1.2s ease-in-out infinite}
.esqueleto.alto{height:240px;margin-top:14px}
@keyframes brilho{from{background-position:200% 0}to{background-position:-200% 0}}
@media (prefers-reduced-motion:reduce){.esqueleto{animation:none}}
[hidden]{display:none!important}

@media print{
  body{background:#fff;color:#0E1726}
  main{max-width:none;padding:0}
  .acoes,.busca-cursos,.so-operacional,.esquecer,#entrada{display:none!important}
  .banner-reuniao{display:flex!important;border-color:#CBD5E1}
  .cartao,.destaque{background:#fff!important;color:#0E1726!important;border:1px solid #CBD5E1!important;break-inside:avoid}
  .destaque .rotulo,.destaque .nota{color:#475569!important}
  details.curso-item{break-inside:avoid}
  details.curso-item .curso-corpo{display:grid!important}
}
`;

// Script da página. Monta tudo com textContent e elementos SVG (zero .style.* e zero style= por causa da CSP).
const SCRIPT = `
const __name = (f) => f;
const numerosDoPainel = ${numerosDoPainel.toString()};
const agruparCursosEPeriodos = ${agruparCursosEPeriodos.toString()};
const agruparAreasPorEixo = ${agruparAreasPorEixo.toString()};
const CHAVE = 'ufacplus_metricas_senha';
const PLATAFORMAS = { android: 'Android', iphone: 'iPhone (Web App)' };
const PERFIS = { aluno: 'Alunos', professor: 'Professores' };
let dias = 30;
let modoAcademico = 'login';
let modoReuniao = false;
let filtroCurso = '';
let expandirTodos = false;
let ultimoResumo = null;

const $ = (id) => document.getElementById(id);
function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto != null) e.textContent = texto;
  return e;
}
function svgEl(tag, attrs, texto) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (texto != null) e.textContent = texto;
  return e;
}
const num = (n, casas = 0) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: 0 });
const dataCurta = (dia) => new Date(dia + 'T12:00:00Z').toLocaleDateString('pt-BR', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).replace(/\\./g, '');
const dataSemDiaSemana = (dia) => new Date(dia + 'T12:00:00Z').toLocaleDateString('pt-BR', { timeZone: 'UTC', day: 'numeric', month: 'short' }).replace(/\\./g, '');

function barraSvg(proporcao, classePreenchimento, altura, larguraTotal = 200) {
  const svg = svgEl('svg', { viewBox: '0 0 ' + larguraTotal + ' ' + altura, preserveAspectRatio: 'none', class: altura >= 10 ? 'svg-trilho-10' : 'svg-trilho', 'aria-hidden': 'true' });
  const r = Math.min(4, altura / 2);
  svg.append(svgEl('rect', { x: 0, y: 0, width: larguraTotal, height: altura, rx: r, class: 'svg-fundo' }));
  const w = proporcao > 0 ? Math.max(4, Math.min(larguraTotal, proporcao * larguraTotal)) : 0;
  if (w > 0) svg.append(svgEl('rect', { x: 0, y: 0, width: w, height: altura, rx: r, class: classePreenchimento || 'svg-seg-1' }));
  return svg;
}

function barraSegmentadaSvg(segmentos, totalEscala, altura = 10, larguraTotal = 240) {
  const svg = svgEl('svg', { viewBox: '0 0 ' + larguraTotal + ' ' + altura, preserveAspectRatio: 'none', class: altura >= 12 ? 'svg-trilho-12' : 'svg-trilho-10', 'aria-hidden': 'true' });
  const r = Math.min(5, altura / 2);
  svg.append(svgEl('rect', { x: 0, y: 0, width: larguraTotal, height: altura, rx: r, class: 'svg-fundo' }));
  if (totalEscala <= 0) return svg;
  let x = 0;
  const classes = ['svg-seg-1', 'svg-seg-2', 'svg-seg-3', 'svg-seg-4', 'svg-seg-5', 'svg-seg-6'];
  segmentos.forEach((seg, idx) => {
    if (seg.valor <= 0) return;
    const w = (seg.valor / totalEscala) * larguraTotal;
    svg.append(svgEl('rect', { x: x.toFixed(2), y: 0, width: Math.max(1.5, w).toFixed(2), height: altura, rx: 1.5, class: seg.classe || classes[idx % classes.length] }));
    x += w;
  });
  return svg;
}

function mostrarEntrada(mensagem) {
  $('painel').hidden = true;
  $('entrada').hidden = false;
  $('erroEntrada').hidden = !mensagem;
  $('erroEntrada').textContent = mensagem || '';
  $('senha').value = '';
  $('senha').focus();
}

async function carregar() {
  const senha = localStorage.getItem(CHAVE);
  if (!senha) return mostrarEntrada();
  $('entrada').hidden = true;
  $('painel').hidden = false;
  $('erroPainel').hidden = true;
  $('conteudo').hidden = true;
  $('carregando').hidden = false;
  let r;
  try {
    r = await fetch('/metricas/resumo?dias=' + dias, { headers: { Authorization: 'Bearer ' + senha }, cache: 'no-store' });
  } catch {
    return falha('Não consegui falar com o servidor agora. Confira a internet e toque em Atualizar.');
  }
  if (r.status === 401) {
    localStorage.removeItem(CHAVE);
    return mostrarEntrada('Senha errada. Tente de novo.');
  }
  if (!r.ok) return falha('O servidor não respondeu direito agora. Tente de novo em instantes.');
  ultimoResumo = await r.json();
  try {
    desenhar(ultimoResumo);
  } catch {
    return falha('Não foi possível exibir os gráficos agora. Toque em Atualizar.');
  }
}

function falha(texto) {
  $('carregando').hidden = true;
  $('erroPainel').hidden = false;
  $('erroPainel').textContent = texto;
}

function cartaoKpi(rotulo, valor, nota, opts = {}) {
  const c = el('div', 'cartao' + (opts.destaque ? ' destaque' : ''));
  c.append(el('div', 'rotulo', rotulo), el('div', 'valor', valor));
  if (opts.delta != null) {
    const sinal = opts.delta >= 0 ? '+' : '';
    c.append(el('span', 'delta ' + (opts.delta >= 0 ? 'pos' : 'neg'), sinal + num(opts.delta, 1) + '% vs. período anterior'));
  }
  c.append(el('div', 'nota', nota));
  return c;
}

function graficoDiario(n) {
  const lista = n.dias;
  const loginsMapa = new Map(n.novosLoginsPorDia.map((l) => [l.dia, l.n]));
  const L = 660, A = 210, M = { e: 34, d: 10, t: 14, b: 26 };
  const svg = svgEl('svg', { viewBox: '0 0 ' + L + ' ' + A, role: 'img', 'aria-label': 'Usuários ativos por dia de ' + dataCurta(lista[0].dia) + ' até hoje' });
  const max = Math.max(1, ...lista.map((l) => l.n), ...n.mediaMovel7);
  const passo = (L - M.e - M.d) / lista.length;
  const alt = A - M.t - M.b;

  for (const f of [0, 0.5, 1]) {
    const y = M.t + alt * (1 - f);
    svg.append(svgEl('line', { x1: M.e, x2: L - M.d, y1: y, y2: y, class: 'svg-grid' }));
    svg.append(svgEl('text', { x: M.e - 6, y: y + 4, 'text-anchor': 'end', class: 'svg-eixo' }, num(Math.round(max * f))));
  }

  const lerDia = (i) => {
    const l = lista[i];
    const logins = loginsMapa.get(l.dia) || 0;
    const mm = n.mediaMovel7[i] || 0;
    return dataCurta(l.dia) + ' · ' + num(l.n) + (l.n === 1 ? ' usuário ativo' : ' usuários ativos') + (logins ? ' · +' + num(logins) + ' novos usuários' : '') + ' · média 7d: ' + num(mm, 1);
  };

  lista.forEach((l, i) => {
    const h = (l.n / max) * alt;
    const ehHoje = i === lista.length - 1;
    const r = svgEl('rect', {
      x: (M.e + i * passo + passo * 0.16).toFixed(2),
      y: (M.t + alt - h).toFixed(2),
      width: Math.max(2, passo * 0.68).toFixed(2),
      height: Math.max(h, l.n ? 2 : 0).toFixed(2),
      rx: Math.min(4, passo * 0.25).toFixed(2),
      class: 'svg-coluna' + (ehHoje ? ' hoje' : ''),
      tabindex: '0',
      role: 'button',
      'aria-label': lerDia(i),
    });
    r.append(svgEl('title', {}, lerDia(i)));
    const selecionar = () => { $('diaEscolhido').textContent = lerDia(i); };
    r.addEventListener('click', selecionar);
    r.addEventListener('focus', selecionar);
    r.addEventListener('mouseenter', selecionar);
    svg.append(r);
  });

  if (lista.length > 1) {
    const pts = n.mediaMovel7.map((v, i) => (M.e + i * passo + passo * 0.5).toFixed(2) + ',' + (M.t + alt - (v / max) * alt).toFixed(2)).join(' ');
    svg.append(svgEl('polyline', { points: pts, class: 'svg-mm' }));
  }

  if (n.pico) {
    const idxPico = lista.findIndex((l) => l.dia === n.pico.dia);
    if (idxPico >= 0) {
      const px = M.e + idxPico * passo + passo * 0.5;
      const py = M.t + alt - (n.pico.n / max) * alt;
      svg.append(svgEl('circle', { cx: px.toFixed(2), cy: py.toFixed(2), r: 4, class: 'svg-pico-ponto' }));
    }
  }

  svg.append(svgEl('text', { x: M.e, y: A - 6, class: 'svg-eixo' }, dataSemDiaSemana(lista[0].dia)));
  if (lista.length > 6) {
    const meio = Math.floor(lista.length / 2);
    svg.append(svgEl('text', { x: (M.e + meio * passo).toFixed(2), y: A - 6, 'text-anchor': 'middle', class: 'svg-eixo' }, dataSemDiaSemana(lista[meio].dia)));
  }
  svg.append(svgEl('text', { x: L - M.d, y: A - 6, 'text-anchor': 'end', class: 'svg-eixo' }, 'Hoje'));
  return svg;
}

function graficoCrescimento(serie) {
  const L = 380, A = 126, M = { e: 32, d: 14, t: 16, b: 22 };
  const svg = svgEl('svg', { viewBox: '0 0 ' + L + ' ' + A, role: 'img', 'aria-label': 'Crescimento acumulado de usuários únicos' });
  const alt = A - M.t - M.b;
  const min = Math.min(...serie.map((s) => s.acumulado));
  const max = Math.max(min + 1, ...serie.map((s) => s.acumulado));
  const base = Math.max(0, Math.floor(min * 0.9));
  const span = Math.max(1, max - base);
  const passo = serie.length > 1 ? (L - M.e - M.d) / (serie.length - 1) : 0;

  for (const f of [0, 1]) {
    const y = M.t + alt * (1 - f);
    svg.append(svgEl('line', { x1: M.e, x2: L - M.d, y1: y, y2: y, class: 'svg-grid' }));
    svg.append(svgEl('text', { x: M.e - 6, y: y + 4, 'text-anchor': 'end', class: 'svg-eixo' }, num(Math.round(base + span * f))));
  }

  if (serie.length > 1) {
    const coords = serie.map((s, i) => ({
      x: M.e + i * passo,
      y: M.t + alt - ((s.acumulado - base) / span) * alt,
    }));
    const linha = coords.map((c) => c.x.toFixed(1) + ',' + c.y.toFixed(1)).join(' ');
    const areaD = 'M ' + coords[0].x.toFixed(1) + ',' + (M.t + alt) + ' L ' + coords.map((c) => c.x.toFixed(1) + ',' + c.y.toFixed(1)).join(' L ') + ' L ' + coords.at(-1).x.toFixed(1) + ',' + (M.t + alt) + ' Z';
    svg.append(svgEl('path', { d: areaD, class: 'svg-area' }));
    svg.append(svgEl('polyline', { points: linha, class: 'svg-linha-acum' }));
    const ult = coords.at(-1);
    svg.append(svgEl('circle', { cx: ult.x.toFixed(1), cy: ult.y.toFixed(1), r: 3.5, class: 'svg-ponto-acum' }));
    svg.append(svgEl('text', { x: ult.x.toFixed(1), y: Math.max(11, ult.y - 7).toFixed(1), 'text-anchor': 'end', class: 'svg-valor' }, num(serie.at(-1).acumulado)));
  }

  svg.append(svgEl('text', { x: M.e, y: A - 5, class: 'svg-eixo' }, dataSemDiaSemana(serie[0].dia)));
  svg.append(svgEl('text', { x: L - M.d, y: A - 5, 'text-anchor': 'end', class: 'svg-eixo' }, 'Hoje'));
  return svg;
}

function graficoSemana(porDiaSemana) {
  const L = 380, A = 126, M = { e: 8, d: 8, t: 18, b: 22 };
  const svg = svgEl('svg', { viewBox: '0 0 ' + L + ' ' + A, role: 'img', 'aria-label': 'Média de usuários por dia da semana' });
  const max = Math.max(1, ...porDiaSemana.map((s) => s.media));
  const passo = (L - M.e - M.d) / porDiaSemana.length;
  const alt = A - M.t - M.b;

  svg.append(svgEl('line', { x1: M.e, x2: L - M.d, y1: M.t + alt, y2: M.t + alt, class: 'svg-grid' }));
  porDiaSemana.forEach((s, i) => {
    const h = (s.media / max) * alt;
    const x = M.e + i * passo + passo * 0.2;
    const w = passo * 0.6;
    const y = M.t + alt - h;
    const fds = s.indice === 0 || s.indice === 6;
    svg.append(svgEl('rect', { x: x.toFixed(1), y: y.toFixed(1), width: w.toFixed(1), height: Math.max(h, s.media > 0 ? 2 : 0).toFixed(1), rx: 4, class: 'svg-coluna' + (fds ? ' fds' : '') }));
    if (s.media > 0) {
      svg.append(svgEl('text', { x: (x + w / 2).toFixed(1), y: Math.max(11, y - 5).toFixed(1), 'text-anchor': 'middle', class: 'svg-valor' }, num(s.media, 1)));
    }
    svg.append(svgEl('text', { x: (x + w / 2).toFixed(1), y: A - 5, 'text-anchor': 'middle', class: 'svg-eixo' }, s.rotulo));
  });
  return svg;
}

function graficoPeriodosUfac(porPeriodo) {
  const L = 440, A = 166, M = { e: 8, d: 8, t: 20, b: 24 };
  const svg = svgEl('svg', { viewBox: '0 0 ' + L + ' ' + A, role: 'img', 'aria-label': 'Distribuição por semestre na UFAC' });
  const max = Math.max(1, ...porPeriodo.map((p) => p.n));
  const passo = (L - M.e - M.d) / porPeriodo.length;
  const alt = A - M.t - M.b;

  svg.append(svgEl('line', { x1: M.e, x2: L - M.d, y1: M.t + alt, y2: M.t + alt, class: 'svg-grid' }));
  porPeriodo.forEach((p, i) => {
    const h = (p.n / max) * alt;
    const x = M.e + i * passo + passo * 0.18;
    const w = passo * 0.64;
    const y = M.t + alt - h;
    svg.append(svgEl('rect', { x: x.toFixed(1), y: y.toFixed(1), width: w.toFixed(1), height: Math.max(h, p.n > 0 ? 2 : 0).toFixed(1), rx: 4, class: 'svg-coluna' }));
    if (p.n > 0) {
      svg.append(svgEl('text', { x: (x + w / 2).toFixed(1), y: Math.max(12, y - 5).toFixed(1), 'text-anchor': 'middle', class: 'svg-valor' }, num(p.n)));
    }
    svg.append(svgEl('text', { x: (x + w / 2).toFixed(1), y: A - 6, 'text-anchor': 'middle', class: 'svg-eixo' }, p.rotulo));
  });
  return svg;
}

function renderizarSecaoAcademica(resumo) {
  const container = $('secaoAcademica');
  const ehLogin = modoAcademico === 'login';
  const mapaCurso = ehLogin ? (resumo.loginsPor?.curso || {}) : (resumo.usoPor?.curso || {});
  const mapaCP = ehLogin ? (resumo.loginsPor?.curso_periodo || {}) : (resumo.usoPor?.curso_periodo || {});
  const refTotal = ehLogin ? (resumo.totalLogins || 0) : numerosDoPainel(resumo).ativosPeriodo;
  const acad = agruparCursosEPeriodos(mapaCurso, mapaCP, refTotal);

  const esq = el('section', 'cartao grafico');
  esq.append(el('h3', null, 'Distribuição por semestre na UFAC'));
  esq.append(el('div', 'nota', ehLogin ? 'Contas únicas por período informado (1 usuário por conta).' : 'Usuários únicos ativos na janela selecionada por período.'));

  if (!acad.porPeriodo.length) {
    esq.append(el('p', 'vazio', 'Ainda sem registros com período informado.'));
  } else {
    const f = acad.faixas;
    const barraFaixas = el('div', 'grafico');
    barraFaixas.append(barraSegmentadaSvg([
      { valor: f.ingressantes.n, classe: 'svg-seg-3' },
      { valor: f.intermediarios.n, classe: 'svg-seg-1' },
      { valor: f.concluintes.n, classe: 'svg-seg-4' },
    ], acad.totalComPeriodo, 10));
    const caixas = el('div', 'faixas');
    for (const item of [f.ingressantes, f.intermediarios, f.concluintes]) {
      const box = el('div', 'faixa-box');
      const v = el('div', 'f-val', num(item.n));
      v.append(el('span', 'f-pct', num(item.pct, 0) + '%'));
      box.append(el('div', 'f-rot', item.rotulo), v);
      caixas.append(box);
    }
    esq.append(barraFaixas, caixas, graficoPeriodosUfac(acad.porPeriodo));
  }

  const dir = el('section', 'cartao');
  const topoDir = el('div', 'cartao-cabeca');
  const titulos = el('div');
  titulos.append(
    el('h3', null, 'Divisão por semestre dentro de cada curso'),
    el('div', 'nota', acad.totalCursos + (acad.totalCursos === 1 ? ' curso registrado · ' : ' cursos registrados · ') + (ehLogin ? 'usuários únicos desde o início.' : 'usuários ativos nos últimos ' + dias + ' dias.')),
  );
  topoDir.append(titulos);

  if (acad.cursos.length > 2) {
    const btnExp = el('button', 'botao pequeno so-operacional', expandirTodos ? 'Recolher' : 'Expandir todos');
    btnExp.type = 'button';
    btnExp.addEventListener('click', () => {
      expandirTodos = !expandirTodos;
      renderizarSecaoAcademica(resumo);
    });
    topoDir.append(btnExp);
  }
  dir.append(topoDir);

  if (!acad.cursos.length) {
    dir.append(el('p', 'vazio', 'Ainda sem cursos registrados.'));
  } else {
    if (acad.cursos.length > 5) {
      const busca = el('div', 'busca-cursos');
      const input = el('input');
      input.type = 'search';
      input.placeholder = 'Filtrar curso por nome…';
      input.value = filtroCurso;
      input.setAttribute('aria-label', 'Filtrar curso por nome');
      input.addEventListener('input', (e) => {
        filtroCurso = e.target.value;
        atualizarListaCursos();
      });
      busca.append(input);
      dir.append(busca);
    }

    const listaCursos = el('div', 'cursos-lista');
    const maxCurso = acad.cursos[0].total;

    const atualizarListaCursos = () => {
      const termo = filtroCurso.trim().toLowerCase();
      const filtrados = termo ? acad.cursos.filter((c) => c.nome.toLowerCase().includes(termo)) : acad.cursos;
      listaCursos.replaceChildren();
      if (!filtrados.length) {
        listaCursos.append(el('p', 'vazio', 'Nenhum curso encontrado para "' + filtroCurso + '".'));
        return;
      }
      filtrados.forEach((c, idx) => {
        const det = el('details', 'curso-item');
        if (modoReuniao || expandirTodos || (!termo && idx < 4) || termo) det.open = true;

        const sum = el('summary');
        const topo = el('div', 'curso-topo');
        topo.append(el('span', 'curso-nome', (idx + 1) + '. ' + c.nome));
        const val = el('span', 'curso-num', num(c.total));
        val.append(el('small', null, num(c.pctTotal, 1) + '%'));
        topo.append(val);

        const segs = c.periodos.length
          ? c.periodos.map((p, pi) => ({ valor: p.n, classe: ['svg-seg-1', 'svg-seg-2', 'svg-seg-3', 'svg-seg-4', 'svg-seg-5', 'svg-seg-6'][pi % 6] }))
          : [{ valor: c.total, classe: 'svg-seg-1' }];
        if (c.semPeriodo > 0 && c.periodos.length) segs.push({ valor: c.semPeriodo, classe: 'svg-seg-6' });

        const meta = el('div', 'curso-meta');
        const resumoPeriodos = c.periodoLider
          ? c.periodoLider.rotulo + ' lidera (' + num(c.periodoLider.n) + ') · ' + c.periodos.length + (c.periodos.length === 1 ? ' período' : ' períodos')
          : 'Sem período informado';
        meta.append(el('span', null, resumoPeriodos), el('span', 'curso-seta', 'Ver semestres'));
        sum.append(topo, barraSegmentadaSvg(segs, maxCurso, 8), meta);
        det.append(sum);

        const corpo = el('div', 'curso-corpo');
        if (c.periodos.length) {
          const grade = el('div', 'semestres-grade');
          const maxP = Math.max(...c.periodos.map((p) => p.n));
          for (const p of c.periodos) {
            const cel = el('div', 'semestre-cel');
            const st = el('div', 'semestre-topo');
            const sv = el('span', null, num(p.n));
            sv.append(el('small', null, num(p.pctCurso, 0) + '%'));
            st.append(el('strong', null, p.rotulo + ' período'), sv);
            cel.append(st, barraSvg(p.n / maxP, 'svg-seg-1', 6, 160));
            grade.append(cel);
          }
          corpo.append(grade);
          if (c.semPeriodo > 0) {
            corpo.append(el('div', 'nota', 'Sem período informado neste curso: ' + num(c.semPeriodo) + '.'));
          }
        } else {
          corpo.append(el('div', 'nota', 'Os registros deste curso ainda não trouxeram o número do período.'));
        }
        det.append(corpo);
        listaCursos.append(det);
      });
    };

    atualizarListaCursos();
    dir.append(listaCursos);

    if (acad.semCurso > 0) {
      dir.append(el('p', 'nota', 'Outros ' + num(acad.semCurso) + ' registros sem curso informado (professores ou uso exclusivo do RU).'));
    }
  }

  container.replaceChildren(esq, dir);
}

function blocoSegmento(titulo, mapa, rotulos, classesCores) {
  const box = el('div', 'comp-bloco');
  box.append(el('div', 'comp-titulo', titulo));
  const entradas = Object.entries(mapa || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (!entradas.length) {
    box.append(el('div', 'vazio', 'Ainda sem dados.'));
    return box;
  }
  const total = entradas.reduce((s, [, v]) => s + v, 0);
  const segs = entradas.map(([k, v], i) => ({ valor: v, classe: classesCores[i % classesCores.length], nome: rotulos[k] || k }));
  box.append(barraSegmentadaSvg(segs, total, 12));
  const leg = el('div', 'comp-legenda');
  segs.forEach((s) => {
    const item = el('span', 'leg-item');
    const dot = el('i', 'amostra ' + (s.classe === 'svg-seg-1' ? 'azul' : s.classe === 'svg-seg-4' ? 'ambar' : 'sec'));
    item.append(dot, document.createTextNode(s.nome + ': ' + num(s.valor) + ' (' + num((s.valor / total) * 100, 1) + '%)'));
    leg.append(item);
  });
  box.append(leg);
  return box;
}

function desenhar(resumo) {
  const n = numerosDoPainel(resumo);
  const acadLogins = agruparCursosEPeriodos(resumo.loginsPor?.curso || {}, resumo.loginsPor?.curso_periodo || {}, n.totalLogins);
  const lider = acadLogins.cursos[0];
  const alunos = resumo.loginsPor?.perfil?.aluno || 0;
  const profs = resumo.loginsPor?.perfil?.professor || 0;

  $('periodo').textContent =
    'De ' + dataCurta(resumo.periodo.de) + ' a ' + dataCurta(resumo.periodo.ate) +
    ' · Horário do Acre · atualizado às ' +
    new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');

  const notaLogins =
    (n.novosLoginsPeriodo > 0 ? '+' + num(n.novosLoginsPeriodo) + ' novas contas nos últimos ' + dias + ' dias' : 'Contas únicas acumuladas') +
    (resumo.primeiroDia ? ' · desde ' + dataSemDiaSemana(resumo.primeiroDia) : '');

  const notaMedia7 =
    num(n.taxaRecorrencia7Pct, 1) + '% dos usuários ativos/dia' +
    (n.pico ? ' · pico: ' + num(n.pico.n) + ' em ' + dataSemDiaSemana(n.pico.dia) : '');

  const notaAlcance =
    (lider ? 'Líder: ' + lider.nome + ' (' + num(lider.pctTotal, 0) + '%)' : 'Sem cursos ainda') +
    ' · Alunos: ' + num(alunos) + (profs ? ' · Prof.: ' + num(profs) : '');

  const notaUso =
    'Contas únicas em ' + dias + ' dias · Ontem: ' + num(n.ontem) + ' · Hoje: ' + num(n.hoje) +
    (n.historicoAnteriorParcial ? ' · período anterior parcial' : '');

  $('cartoes').replaceChildren(
    cartaoKpi('Usuários únicos', num(n.totalLogins), notaLogins, { destaque: true }),
    cartaoKpi('Média diária · 7 dias', num(n.media7, 1), notaMedia7),
    cartaoKpi('Alcance na UFAC', num(acadLogins.totalCursos) + (acadLogins.totalCursos === 1 ? ' curso' : ' cursos'), notaAlcance),
    cartaoKpi('Ativos no período', num(n.ativosPeriodo), notaUso, { delta: n.variacaoUsoPct }),
  );

  // Seção 2: Evolução
  const principal = el('section', 'cartao grafico');
  const cab = el('div', 'cartao-cabeca');
  const tit = el('div');
  tit.append(
    el('h2', null, n.pico ? 'Pico de ' + num(n.pico.n) + ' usuários ativos em ' + dataCurta(n.pico.dia) : 'Usuários ativos por dia'),
    el('div', 'nota', 'Média de ' + num(n.mediaPeriodo, 1) + ' pessoas/dia em ' + n.diasAtivos + ' dias com atividade.'),
  );
  const leg = el('div', 'legenda');
  const l1 = el('span', 'leg-item'); l1.append(el('i', 'amostra azul'), document.createTextNode('Dia fechado'));
  const l2 = el('span', 'leg-item'); l2.append(el('i', 'amostra ambar'), document.createTextNode('Hoje (parcial)'));
  const l3 = el('span', 'leg-item'); l3.append(el('i', 'amostra linha-mm'), document.createTextNode('Média 7d'));
  leg.append(l1, l2, l3);
  cab.append(tit, leg);

  const leitura = el('div', 'leitura-dia', 'Passe o mouse ou toque em uma coluna para inspecionar o dia.');
  leitura.id = 'diaEscolhido';
  principal.replaceChildren(cab, graficoDiario(n), leitura);

  const lateral = el('div', 'pilha-lateral');
  const cardCresc = el('section', 'cartao grafico');
  cardCresc.append(
    el('h3', null, 'Crescimento de usuários'),
    el('div', 'nota', '+' + num(n.novosLoginsPeriodo) + (n.novosLoginsPeriodo === 1 ? ' novo usuário' : ' novos usuários') + ' nos últimos ' + dias + ' dias.'),
    graficoCrescimento(n.novosLoginsPorDia),
  );

  const cardSem = el('section', 'cartao grafico');
  const subSem = n.razaoLetivoFds != null
    ? 'Dias letivos: ' + num(n.mediaDiasLetivos, 1) + '/dia vs. ' + num(n.mediaFimDeSemana, 1) + ' no fim de semana (' + num(n.razaoLetivoFds, 1) + '×).'
    : 'Média de ' + num(n.mediaDiasLetivos, 1) + ' pessoas/dia de segunda a sexta.';
  cardSem.append(el('h3', null, 'Ritmo na semana'), el('div', 'nota', subSem), graficoSemana(n.porDiaSemana));

  lateral.replaceChildren(cardCresc, cardSem);
  $('evolucao').replaceChildren(principal, lateral);

  // Seção 3: Alcance acadêmico
  renderizarSecaoAcademica(resumo);

  // Seção 4: Funcionalidades e comunidade
  const u = resumo.usoPor || {}, l = resumo.loginsPor || {};
  const areasAgr = agruparAreasPorEixo(u.area || {}, n.ativosPeriodo);
  const cardAreas = el('section', 'cartao');
  cardAreas.append(
    el('h3', null, 'Funcionalidades mais abertas'),
    el('div', 'nota', 'Usuários únicos que abriram cada área sobre os ' + num(n.ativosPeriodo) + ' ativos nos últimos ' + dias + ' dias.'),
  );
  const pilulas = el('div', 'pilulas');
  const pRu = el('span', 'pilula', 'Alcance do RU'); pRu.append(el('strong', null, num(areasAgr.alcanceRuPct, 0) + '%'));
  const pAc = el('span', 'pilula', 'Alcance acadêmico'); pAc.append(el('strong', null, num(areasAgr.alcanceAcademicoPct, 0) + '%'));
  pilulas.append(pRu, pAc);
  cardAreas.append(pilulas);

  const temAreas = areasAgr.eixos.some((e) => e.areas.length > 0);
  if (!temAreas) {
    cardAreas.append(el('p', 'vazio', 'Ainda sem uso de áreas registrado neste período.'));
  } else {
    for (const eixo of areasAgr.eixos) {
      if (!eixo.areas.length) continue;
      const bloco = el('div', 'eixo-bloco');
      bloco.append(el('div', 'eixo-nome', eixo.titulo));
      const ul = el('ul', 'lista');
      for (const a of eixo.areas) {
        const li = el('li', 'item');
        const topo = el('div', 'topo');
        const val = el('span', 'num', num(a.n));
        val.append(el('small', null, num(a.pct, 0) + '%'));
        topo.append(el('span', 'nome', a.rotulo), val);
        li.append(topo, barraSvg(areasAgr.maxArea > 0 ? a.n / areasAgr.maxArea : 0, 'svg-seg-1', 7, 200));
        ul.append(li);
      }
      bloco.append(ul);
      cardAreas.append(bloco);
    }
  }

  const cardCom = el('section', 'cartao');
  cardCom.append(
    el('h3', null, 'Composição da comunidade'),
    el('div', 'nota', 'Contas únicas identificadas (' + num(n.totalLogins) + ' usuários).'),
    blocoSegmento('Plataforma (Android vs. iPhone)', l.plataforma, PLATAFORMAS, ['svg-seg-1', 'svg-seg-4']),
    blocoSegmento('Vínculo com a UFAC', l.perfil, PERFIS, ['svg-seg-1', 'svg-seg-4']),
  );

  const detTec = el('details', 'tecnico so-operacional');
  detTec.append(el('summary', null, 'Versões do app em uso (detalhe técnico)'));
  const versoes = Object.entries(u.versao || {}).sort((a, b) => b[1] - a[1]);
  if (!versoes.length) {
    detTec.append(el('p', 'vazio', 'Sem dados de versão no período.'));
  } else {
    const ulV = el('ul', 'lista');
    const maxV = versoes[0][1];
    const totV = versoes.reduce((s, [, v]) => s + v, 0);
    for (const [nomeV, qtdV] of versoes) {
      const li = el('li', 'item');
      const topo = el('div', 'topo');
      const sv = el('span', 'num', num(qtdV));
      sv.append(el('small', null, num((qtdV / totV) * 100, 0) + '%'));
      topo.append(el('span', 'nome', nomeV), sv);
      li.append(topo, barraSvg(qtdV / maxV, 'svg-seg-6', 7, 200));
      ulV.append(li);
    }
    detTec.append(ulV);
  }
  cardCom.append(detTec);
  $('utilidade').replaceChildren(cardAreas, cardCom);

  $('carregando').hidden = true;
  $('conteudo').hidden = false;
}

$('formEntrada').addEventListener('submit', (e) => {
  e.preventDefault();
  const s = $('senha').value.trim();
  if (!s) return mostrarEntrada('Digite a senha das métricas.');
  localStorage.setItem(CHAVE, s);
  carregar();
});
for (const b of document.querySelectorAll('[data-dias]')) {
  b.addEventListener('click', () => {
    dias = Number(b.dataset.dias);
    for (const o of document.querySelectorAll('[data-dias]')) o.setAttribute('aria-pressed', String(o === b));
    carregar();
  });
}
for (const b of document.querySelectorAll('[data-acad]')) {
  b.addEventListener('click', () => {
    modoAcademico = b.dataset.acad;
    for (const o of document.querySelectorAll('[data-acad]')) o.setAttribute('aria-pressed', String(o === b));
    if (ultimoResumo) renderizarSecaoAcademica(ultimoResumo);
  });
}
$('modoReuniao').addEventListener('click', () => {
  modoReuniao = !modoReuniao;
  $('modoReuniao').setAttribute('aria-pressed', String(modoReuniao));
  $('appMain').classList.toggle('modo-reuniao', modoReuniao);
  if (ultimoResumo) renderizarSecaoAcademica(ultimoResumo);
});
$('imprimir').addEventListener('click', () => window.print());
$('atualizar').addEventListener('click', carregar);
$('esquecer').addEventListener('click', () => {
  localStorage.removeItem(CHAVE);
  mostrarEntrada();
});
carregar();
`;

const HTML = (nonce) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light dark">
<title>MaisUfac · Métricas</title>
<style nonce="${nonce}">${CSS}</style>
</head>
<body>
<main id="appMain">
  <section id="entrada" class="entrar cartao" hidden>
    <h1>MaisUfac · Métricas</h1>
    <div class="sub">Estatísticas anônimas de uso do app. Só contadores agregados: nenhum nome, CPF ou matrícula.</div>
    <form id="formEntrada">
      <label for="senha">Senha das métricas</label>
      <input id="senha" type="password" autocomplete="current-password" required>
      <button class="botao primario" type="submit">Entrar</button>
    </form>
    <div id="erroEntrada" class="erro" role="alert" hidden></div>
    <p class="rodape">A senha fica só neste navegador. Para tirá-la, use "Esquecer senha" no painel.</p>
  </section>

  <div id="painel" hidden>
    <header class="topo">
      <div class="marca">
        <svg class="logo-svg" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M12 3 2 8.2 12 13.4l8.4-4.4V15h1.6V8.2L12 3Zm-6.2 8.6V16c0 2.1 2.8 3.8 6.2 3.8s6.2-1.7 6.2-3.8v-4.4L12 14.9 5.8 11.6Z"/>
          <circle class="logo-borla" cx="21.2" cy="16.5" r="1.5"/>
        </svg>
        <div>
          <h1>MaisUfac · Métricas</h1>
          <div class="sub-linha">
            <span class="sub" id="periodo">Carregando…</span>
            <span class="selo-lgpd">Dados anônimos agregados (LGPD)</span>
          </div>
        </div>
      </div>
      <div class="acoes">
        <div class="seletor" role="group" aria-label="Janela de tempo">
          <button type="button" data-dias="7" aria-pressed="false">7 dias</button>
          <button type="button" data-dias="30" aria-pressed="true">30 dias</button>
          <button type="button" data-dias="90" aria-pressed="false">90 dias</button>
          <button type="button" data-dias="365" aria-pressed="false">365 dias</button>
        </div>
        <button class="botao" id="modoReuniao" type="button" aria-pressed="false">Modo reunião</button>
        <button class="botao" id="imprimir" type="button">Imprimir / PDF</button>
        <button class="botao" id="atualizar" type="button">Atualizar</button>
      </div>
    </header>

    <div class="banner-reuniao">
      <strong>Relatório Institucional de Adoção · Universidade Federal do Acre (UFAC)</strong>
      <span>Aplicativo independente MaisUfac (Android e iPhone)</span>
    </div>

    <div id="erroPainel" class="erro" role="alert" hidden></div>
    <div id="carregando">
      <div class="cartoes"><div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div></div>
      <div class="esqueleto alto"></div>
    </div>

    <div id="conteudo" hidden>
      <section aria-label="Resumo executivo">
        <div class="cartoes" id="cartoes"></div>
      </section>

      <section class="secao" aria-label="Evolução de uso e crescimento">
        <div class="secao-topo">
          <div>
            <h2 class="secao-titulo">Evolução de uso e crescimento</h2>
            <p class="secao-desc">Uso diário com média móvel de 7 dias, crescimento da base instalada e ritmo semanal.</p>
          </div>
        </div>
        <div class="grade-evolucao" id="evolucao"></div>
      </section>

      <section class="secao" aria-label="Alcance acadêmico por curso e período">
        <div class="secao-topo">
          <div>
            <h2 class="secao-titulo">Alcance acadêmico por curso e período</h2>
            <p class="secao-desc">Divisão por semestre de cada curso e distribuição geral dos períodos na UFAC.</p>
          </div>
          <div class="seletor" role="group" aria-label="Métrica acadêmica">
            <button type="button" data-acad="login" aria-pressed="true">Todos os usuários</button>
            <button type="button" data-acad="dia" aria-pressed="false">Ativos no período</button>
          </div>
        </div>
        <div class="grade-academica" id="secaoAcademica"></div>
      </section>

      <section class="secao" aria-label="Utilidade no dia a dia e perfil da comunidade">
        <div class="secao-topo">
          <div>
            <h2 class="secao-titulo">Utilidade no dia a dia e comunidade</h2>
            <p class="secao-desc">Áreas do aplicativo mais acessadas pelos estudantes e distribuição por plataforma e vínculo.</p>
          </div>
        </div>
        <div class="grade-final" id="utilidade"></div>
      </section>

      <footer class="rodape">
        <strong>Governança e privacidade (LGPD):</strong> cada pessoa conta uma única vez por conta (mesmo reinstalando ou trocando de aparelho) graças a um código anônimo irreversível derivado localmente no celular (PBKDF2-SHA256) e assinado com chave secreta separada por dimensão no servidor (HMAC-SHA256), no fuso de Rio Branco (UTC-5). O servidor não cruza curso/período com áreas abertas, plataforma ou dias de uso, e nenhum nome, CPF, matrícula, nota, saldo ou endereço IP é coletado ou armazenado.
        <br><button class="botao pequeno esquecer so-operacional" id="esquecer" type="button">Esquecer senha neste navegador</button>
      </footer>
    </div>
  </div>
</main>
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>`;

export function paginaDoPainel() {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  return new Response(HTML(nonce), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
