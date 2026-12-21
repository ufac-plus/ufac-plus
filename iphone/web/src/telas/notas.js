import { apagar, ler } from '../lib/armazenamento.js';
import { atualizarNotas, atualizarSemestre, listaDeSemestres, precisaLer, semestreEmCache } from '../lib/dados.js';
import { exameDaDisciplina, formatarNota, semestreCurto, situacaoApresentavel, situacaoFaltas, totalDaNota } from '../lib/dominio/academico.js';
import { encontrosDaDisciplina, encontrosQueCabem, faltasCombinadas, faltasQueCabem, frasePlanoDeFaltas, sugestaoDeFaltas, totalAnotado } from '../lib/dominio/faltasAnotadas.js';
import { juntarNovidades, temNovidade } from '../lib/dominio/novidadesNotas.js';
import { dataISO, deDataISO, formatarDataCurta, formatarPercentual, rotuloAtualizado } from '../lib/dominio/formatos.js';
import { anotacoesDe, anotarFalta, lerAnotacoes, lerTodasAnotacoes, MAXIMO_POR_DIA, removerFalta } from '../lib/faltasAnotadas.js';
import { abrirFolha, anunciar, avisar, barraCompacta, botaoRedondo, cabecalho, cru, html, ic, montar, notaRodape, remontar, puxarParaAtualizar, vazio } from '../ui/componentes.js';
import { expirado, faixaExpirada, faixaFalha, fraseDeFalha } from './comum.js';

/**
 * Faltas do portal juntas com as anotadas pelo aluno (professores que fazem a chamada no papel e só lançam no fim).
 * Vale o maior dos dois números, para nunca contar a mesma falta duas vezes.
 */
function blocoFaltas(d, i, anotacoes, podeAnotar, aulas) {
  const c = faltasCombinadas(d.faltas, anotacoes);
  const botao = podeAnotar
    ? html`<button class="botao claro pequeno tocavel anotar-falta" data-acao="anotar" data-valor="${i}" aria-label="${c?.anotadas ? 'Anotar ou ver faltas anotadas' : 'Anotar falta'} em ${d.disciplina}">${ic('mais')}<span>${c?.anotadas ? 'Faltas anotadas' : 'Anotar falta'}</span></button>`
    : '';
  if (!c) return botao ? html`<div style="margin-top:10px">${botao}</div>` : '';
  const s = situacaoFaltas(String(c.consideradas), { cargaHoraria: d.cargaHoraria });
  const largura = Math.min(100, (s.faltas / (s.permitidas + 1)) * 100);
  const texto = s.nivel === 'limite' ? `${s.faltas} faltas: passou do limite de ${s.permitidas}` : `${s.faltas} de ${s.permitidas} faltas permitidas`;
  // Sem a carga horária da turma, o limite é o de uma disciplina de 72 h: deixar claro que é estimativa.
  const detalhe = s.estimado
    ? 'Estimativa: não consegui ler a carga horária desta disciplina.'
    : `Frequência ${s.frequencia}% · carga de ${s.cargaHoraria} h · a ${s.permitidas + 1}ª falta reprova`;
  // Planejador (só no semestre atual): quantas faltas ainda cabem e, pelos Horários, quantos dias de aula isso dá.
  // Disciplina já encerrada no portal (aprovado, reprovado, dispensa…): não há mais faltas a planejar.
  const encerrada = /aprovad|reprovad|dispens|aproveitad|trancad|cancelad/i.test(String(d.situacao ?? ''));
  const restantes = podeAnotar && !encerrada ? faltasQueCabem(s) : null;
  const plano = frasePlanoDeFaltas(restantes, encontrosQueCabem(restantes, encontrosDaDisciplina(aulas, d.disciplina, new Date())));
  const origem = !c.anotadas
    ? ''
    : html`<div class="origem-faltas">
        <span>No portal: <strong>${c.portal ?? '—'}</strong></span><span>Anotadas por você: <strong>${c.anotadas}</strong></span>
        <div class="apoio">${c.origem === 'anotadas'
          ? 'Contando as suas anotações até o professor lançar no portal.'
          : 'O portal já tem estas faltas: as suas anotações não somam.'}</div>
      </div>`;
  return html`<div style="margin-top:10px"><div class="linha"><span class="apoio cresce">${texto}</span>${s.nivel !== 'tranquilo' ? html`<span class="selo ${s.nivel === 'limite' ? 'perigo' : ''}">${s.nivel === 'limite' ? 'Passou do limite' : 'Perto do limite'}</span>` : ''}</div>
    <div class="barra-faltas ${s.nivel}" role="meter" aria-valuemin="0" aria-valuemax="${s.permitidas + 1}" aria-valuenow="${s.faltas}" aria-valuetext="${s.faltas} faltas de ${s.permitidas} permitidas${s.estimado ? ', estimativa' : `, frequência ${s.frequencia}%`}" aria-label="Faltas"><div style="width:${largura}%"></div></div>
    <div class="apoio" style="margin-top:6px">${detalhe}</div>
    ${plano ? html`<div class="plano-faltas" style="margin-top:8px"><div>${plano}</div><div class="apoio">É uma estimativa: vale o que o professor lançar no portal.</div></div>` : ''}
    ${origem}
    ${botao ? html`<div style="margin-top:10px">${botao}</div>` : ''}</div>`;
}

const rotuloFaltas = (n) => (n === 1 ? '1 falta' : `${n} faltas`);

/**
 * Folha para anotar uma falta (dia + quantas horas-aula) e ver ou apagar as já anotadas.
 * A quantidade começa pela sugestão do quadro de horários; o portal lança uma falta por hora-aula.
 */
function folhaAnotar(d, semestre, aulas, aoMudar) {
  const hoje = dataISO(new Date());
  let data = hoje;
  let tocouQuantidade = false;
  const sugestao = () => sugestaoDeFaltas(aulas, d.disciplina, deDataISO(data));
  let quantidade = sugestao() ?? 2;

  const dica = () => {
    const sug = sugestao();
    return sug != null
      ? `Pelos seus horários, a aula desse dia tem ${sug === 1 ? '1 hora-aula' : `${sug} horas-aula`}.`
      : 'Não achei aula desta disciplina nesse dia nos seus horários. O portal conta uma falta por hora-aula.';
  };
  const listaAnotadas = (lista) => (lista.length
    ? html`<h3 class="rotulo" style="margin-top:20px">Anotadas por você · ${rotuloFaltas(totalAnotado(lista))}</h3>
      <div class="lista-anotadas">${[...lista].reverse().map((a) => html`<div class="item-anotada">
        <span class="cresce">${formatarDataCurta(deDataISO(a.data))}</span><span class="apoio">${rotuloFaltas(a.quantidade)}</span>
        <button class="botao-redondo claro tocavel" data-f="remover" data-data="${a.data}" aria-label="Apagar a falta de ${formatarDataCurta(deDataISO(a.data))}">${ic('fechar')}</button>
      </div>`)}</div>`
    : html`<p class="apoio" style="margin-top:16px">Use quando o professor faz a chamada no papel e só lança no portal no fim do semestre. Fica só neste celular.</p>`);

  const { folha, fechar } = abrirFolha(html`
    <h2>Anotar falta</h2>
    <div class="apoio">${d.disciplina}</div>
    <div class="campo" style="margin-top:16px"><label for="falta-data">Dia</label>
      <input id="falta-data" type="date" value="${hoje}" max="${hoje}"></div>
    <div class="campo" style="margin-top:14px"><span class="rotulo-campo" id="falta-qtd-rotulo">Faltas nesse dia</span>
      <div class="passo-faltas" role="group" aria-labelledby="falta-qtd-rotulo">
        <button class="botao-redondo claro tocavel" data-f="menos" aria-label="Menos uma">−</button>
        <output class="passo-valor" aria-live="polite">${quantidade}</output>
        <button class="botao-redondo claro tocavel" data-f="mais" aria-label="Mais uma">${ic('mais')}</button>
      </div>
      <div class="apoio dica-faltas">${dica()}</div></div>
    <button class="botao largo tocavel" data-f="anotar" style="margin-top:16px">Anotar</button>
    <div class="anotadas"></div>
    <button class="botao largo claro tocavel" data-fechar style="margin-top:14px">Fechar</button>`);

  const valor = folha.querySelector('.passo-valor');
  const desenharQuantidade = () => {
    valor.textContent = quantidade;
    folha.querySelector('[data-f="menos"]').disabled = quantidade <= 1;
    folha.querySelector('[data-f="mais"]').disabled = quantidade >= MAXIMO_POR_DIA;
  };
  const desenharLista = async () => remontar(folha.querySelector('.anotadas'), listaAnotadas(await lerAnotacoes(semestre, d.disciplina)));
  desenharQuantidade();
  desenharLista();

  folha.querySelector('#falta-data').addEventListener('change', (e) => {
    data = e.target.value || hoje;
    if (!tocouQuantidade) quantidade = sugestao() ?? quantidade;
    remontar(folha.querySelector('.dica-faltas'), dica());
    desenharQuantidade();
  });
  folha.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fechar]')) return fechar();
    const alvo = e.target.closest('[data-f]');
    if (!alvo) return;
    const f = alvo.dataset.f;
    if (f === 'menos' || f === 'mais') {
      tocouQuantidade = true;
      quantidade = Math.min(MAXIMO_POR_DIA, Math.max(1, quantidade + (f === 'mais' ? 1 : -1)));
      desenharQuantidade();
    } else if (f === 'anotar') {
      if (data > hoje) return avisar('Só dá para anotar faltas de hoje ou de dias que já passaram.');
      await anotarFalta(semestre, d.disciplina, { data, quantidade });
      await aoMudar();
      fechar();
      avisar(`${rotuloFaltas(quantidade)} anotada${quantidade === 1 ? '' : 's'} em ${formatarDataCurta(deDataISO(data))}`, { ok: true });
    } else if (f === 'remover') {
      await removerFalta(semestre, d.disciplina, alvo.dataset.data);
      await desenharLista();
      await aoMudar();
      anunciar('Falta apagada');
    }
  });
}

/** "(50.00%)" do portal vira "50%"; "(12,50%)" fica "12,5%". */
const pesoCurto = (peso) => {
  const p = String(peso).replace(/[()]/g, '').trim();
  return p.includes('%') ? formatarPercentual(p) : `(${p})`;
};

/** Nota mínima no exame, com a regra citada. Só fala da nota: aprovação e reprovação quem diz é o portal. */
function blocoExame(d, atual) {
  const e = exameDaDisciplina(d, { atual });
  if (!e) return '';
  return html`<div class="exame-necessario">
    <div class="forte">Para passar, você precisa de pelo menos ${formatarNota(e.necessaria)} no exame</div>
    <div class="apoio">Média parcial ${formatarNota(e.mediaParcial, 2)}. Média final = (média parcial + exame) ÷ 2, e passa quem chega a 5, com 75% de frequência (Regimento Geral da Ufac, arts. 319 e 320).</div>
  </div>`;
}

/** Esqueleto no formato de uma disciplina (nome, média à direita, barra de faltas): sem salto quando os dados chegam. */
function esqueletoDisciplinas() {
  return html`${[0, 1].map(() => html`<div class="cartao" aria-busy="true" aria-label="Carregando">
    <div class="linha"><div class="cresce"><div class="esqueleto" style="height:18px;width:70%"></div><div class="esqueleto" style="height:12px;width:35%;margin-top:8px"></div></div><div class="esqueleto" style="height:28px;width:44px"></div></div>
    <div class="esqueleto" style="height:8px;width:100%;margin-top:16px"></div></div>`)}`;
}

/** Pílula do cabeçalho que abre a lista de semestres. Com um semestre só, fica o texto de sempre. */
function seletorSemestre(semestres, s) {
  if (semestres.length < 2) return s.semestre;
  // O nome acessível começa pelo texto visível (WCAG 2.5.3): o Controle por Voz acha "2º / 2026".
  const curto = semestreCurto(s.semestre);
  return html`<button class="pilula-semestre tocavel" data-acao="semestres" aria-haspopup="dialog" aria-label="${curto}, trocar semestre"><span>${curto}</span>${ic('seta')}</button>`;
}

/** Folha com todos os semestres da página, o mais recente no topo. Resolve o nome escolhido (ou null). */
function escolherSemestre(semestres, visto) {
  return new Promise((resolve) => {
    let escolha = null;
    const { folha, fechar } = abrirFolha(html`
      <h2>Semestre</h2>
      <div class="lista-semestres">
        ${semestres.map((s) => html`<button class="item-semestre tocavel" data-semestre="${s.semestre}" ${s.semestre === visto ? cru('aria-current="true"') : ''}>
          <span class="cresce">${semestreCurto(s.semestre)}</span>
          ${s.atual ? html`<span class="selo">Atual</span>` : ''}
          ${s.semestre === visto ? html`<span class="visto-marca">${ic('check')}</span>` : ''}
        </button>`)}
      </div>
      <button class="botao largo claro tocavel" data-fechar style="margin-top:14px">Fechar</button>`, { aoFechar: () => resolve(escolha) });
    folha.addEventListener('click', (e) => {
      const item = e.target.closest('[data-semestre]');
      if (item) escolha = item.dataset.semestre;
      if (item || e.target.closest('[data-fechar]')) fechar();
    });
  });
}

export default async function notas(tela, { ir, acoes }) {
  let falha = '';
  let aberta = null;
  let escolhido = null; // null = semestre atual
  // Semestres sendo lidos agora (null = o atual): o atual e um anterior podem correr juntos.
  const lendo = new Set();
  // Notas novas desde a última leitura: destacadas nesta visita e apagadas do aviso da Início (a pessoa já viu).
  let destacadas = (await ler('novidadesNotas')) ?? null;
  await apagar('novidadesNotas');
  async function verNovidades() {
    if (!tela.isConnected) return; // saiu de Notas antes de a leitura terminar: a faixa da Início avisa
    const novas = await ler('novidadesNotas');
    if (!novas) return;
    destacadas = juntarNovidades(destacadas, novas.semestre, novas.disciplinas);
    await apagar('novidadesNotas');
    if (novas.disciplinas.length) anunciar(novas.disciplinas.length === 1 ? `Nota nova em ${novas.disciplinas[0]}` : `Notas novas em ${novas.disciplinas.length} disciplinas`);
  }

  async function desenhar() {
    const cache = await ler('notas');
    const semestres = listaDeSemestres(cache);
    const n = semestreEmCache(cache, escolhido);
    const vazioAinda = escolhido ? { semestre: escolhido, atual: false } : null;
    const s = n ?? vazioAinda;
    const anotadas = await lerTodasAnotacoes();
    const aulas = (await ler('horarios'))?.aulas ?? [];
    remontar(tela.querySelector('.pilha'), html`
      ${cabecalho({ titulo: 'Notas', sub: s ? html`${seletorSemestre(semestres, s)}${n?.lidoEm ? ` · ${rotuloAtualizado(n.lidoEm)}` : ''}` : 'Semestre atual', acoes: botaoRedondo('menu', 'Menu', 'menu') })}
      ${(await expirado('portal')) ? faixaExpirada('portal') : ''}
      ${falha ? faixaFalha(falha) : ''}
      ${!n
        ? lendo.has(escolhido) ? esqueletoDisciplinas() : html`<div class="cartao">${vazio('notas', escolhido ? 'Ainda não li as notas deste semestre' : 'Ainda não li suas notas', 'Puxe para baixo para tentar de novo.')}</div>`
        : n.disciplinas.length === 0
          ? html`<div class="cartao">${vazio('notas', 'Nenhuma disciplina neste semestre')}</div>`
          : n.disciplinas.map((d, i) => html`
            <section class="cartao">
              <button class="linha tocavel" style="width:100%;text-align:left" data-acao="abrir" data-valor="${i}" aria-expanded="${aberta === i}">
                <div class="cresce"><div class="forte">${d.disciplina}</div><div class="apoio">${situacaoApresentavel(d.situacao)}</div>${n.atual && destacadas?.semestre === n.semestre && temNovidade(destacadas, d.disciplina) ? html`<div style="margin-top:6px"><span class="selo">Nota nova</span></div>` : ''}</div>
                <div style="text-align:right"><div class="rotulo">Média</div><div class="media-valor">${d.media || '—'}</div></div>
              </button>
              ${blocoFaltas(d, i, anotacoesDe(anotadas, n.semestre, d.disciplina), n.atual, aulas)}
              ${aberta === i
                ? html`<table class="tabela-notas">${d.notas.map((nota) => html`<tr><td>${nota.rotulo}${nota.peso ? html` <span class="apoio">${pesoCurto(nota.peso)}</span>` : ''}</td><td>${totalDaNota(nota) || '—'}</td></tr>`)}
                    ${d.resumo.map((r) => html`<tr class="${/m[ée]dia final/i.test(r.rotulo) ? 'final' : ''}"><td>${r.rotulo}</td><td>${r.valor || '—'}</td></tr>`)}</table>
                    ${!d.notas.length && !d.resumo.length ? html`<div class="apoio" style="margin-top:8px">O portal ainda não publicou o quadro de notas.</div>` : ''}
                    ${blocoExame(d, n.atual)}`
                : ''}
            </section>`)}
      ${n ? notaRodape('É preciso ter 75% de frequência. As faltas permitidas dependem da carga horária de cada disciplina: 16 numa de 72 h, 8 numa de 36 h. Se o professor ainda não lançou as faltas no portal, anote as suas: vale o maior número, sem contar duas vezes.') : ''}
    `);
  }

  montar(tela, html`<div class="pilha entra"></div>`);
  barraCompacta(tela, 'Notas');
  acoes.menu = () => ir('menu');
  acoes['entrar-portal'] = () => ir('login/portal');
  acoes.abrir = (el) => {
    const i = Number(el.dataset.valor);
    aberta = aberta === i ? null : i;
    desenhar();
  };
  acoes.anotar = async (el) => {
    const n = semestreEmCache(await ler('notas'), escolhido);
    const d = n?.disciplinas[Number(el.dataset.valor)];
    if (!d) return;
    folhaAnotar(d, n.semestre, (await ler('horarios'))?.aulas, desenhar);
  };
  acoes.semestres = async () => {
    const antes = await ler('notas');
    const nome = await escolherSemestre(listaDeSemestres(antes), escolhido ?? antes?.semestre);
    if (!nome) return;
    const cache = await ler('notas');
    const novo = nome === cache?.semestre ? null : nome;
    if (novo === escolhido) return;
    escolhido = novo;
    aberta = null;
    falha = '';
    anunciar(`Mostrando ${semestreCurto(nome)}`);
    // Semestre encerrado já lido: abre do cache, sem pedir nada à Ufac.
    if (precisaLer(cache, escolhido) && escolhido) await atualizar();
    else await desenhar();
  };

  if (!(await ler('notas'))) lendo.add(null);
  await desenhar();

  async function atualizar() {
    const alvo = escolhido;
    falha = '';
    lendo.add(alvo);
    await desenhar();
    try {
      if (alvo) await atualizarSemestre(alvo);
      else {
        await atualizarNotas();
        await verNovidades();
      }
    } catch (e) {
      // A pessoa pode ter trocado de semestre enquanto este era lido: a frase é só do que está na tela.
      if (alvo === escolhido) falha = fraseDeFalha(e, 'o Portal', semestreEmCache(await ler('notas'), alvo)?.lidoEm);
    }
    lendo.delete(alvo);
    await desenhar();
  }
  // Voltar ao app (forcar: false) relê só o semestre atual, porque um encerrado não muda. "Tentar de novo"
  // (forcar: true) e puxar para atualizar releem o que está na tela.
  tela.addEventListener('atualizar', (e) => (e.detail?.forcar || !escolhido) && atualizar());
  puxarParaAtualizar(tela, atualizar);
  if (precisaLer(await ler('notas'), null)) await atualizar();
}
