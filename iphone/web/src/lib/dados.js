// Repositórios: leem da Ufac (pelo Worker), guardam no IndexedDB e devolvem.
// Regra da Ufac: poucos pedidos, só ao abrir, ao voltar (no máximo a cada 15 min) ou ao puxar para atualizar.
import { enderecoDaUltimaPagina, lerPagina, marcarExpirado, pedir, tentarReentrar } from './api.js';
import { apagar, gravar, ler } from './armazenamento.js';
import { caminhos } from './config.js';
import { lerEticketCardapio, lerEticketInicio, lerHistoricoRecargas, lerHistoricoRefeicoes } from './extratores/eticket.js';
import { diagnosticoPagina, lerCargaHoraria, mensagemDoPortal, lerEnderecoComunicacoes, lerEnderecoMaisRelatorios, lerHorarios, lerIdentificacao, lerIdInterno, lerNotasDaDisciplina, lerSemestresDeNotas } from './extratores/portal.js';
import { lerAulasDoMes, lerDetalheTurma, lerMesesAgenda, lerNomeProfessor, lerTurmasProfessor } from './extratores/professor.js';
import { registrar, semParametros } from './registro.js';
import { cardapioPendente, cardapioValeEm, itensDoCardapio, textosParaAviso } from './dominio/refeicoes.js';
import { disciplinasComNovidade, juntarNovidades } from './dominio/novidadesNotas.js';
import { ehPeriodoEspecial } from './dominio/academico.js';

const agoraISO = () => new Date().toISOString();
const INTERVALO_MIN = 15 * 60 * 1000;

/** Erro com a frase que a pessoa vai ler. */
export class ErroLeitura extends Error {}

/** Erro de leitura que também vai para o registro, com a forma da página (sem o conteúdo) para o relato. */
function falhaDeLeitura(mensagem, o, pagina) {
  registrar('leitura', { o, ...(pagina != null ? diagnosticoPagina(pagina, enderecoDaUltimaPagina()) : {}) });
  return new ErroLeitura(mensagem);
}

export async function recente(chave, intervalo = INTERVALO_MIN) {
  const v = await ler(chave);
  return v?.lidoEm && Date.now() - new Date(v.lidoEm).getTime() < intervalo;
}

// ---------- RU ----------

// Sem eTICKET (entrou só com o Portal): nada é pedido às páginas logadas, nem login automático.
const semEticket = async () => (await ler('semEticket')) === true;

export async function atualizarRu() {
  if (await semEticket()) return null;
  const html = await lerPagina('eticket', caminhos.eticketInicio);
  if (html === null) return null;
  const dados = lerEticketInicio(html);
  if (!dados) throw falhaDeLeitura('Não consegui ler o saldo no eTICKET.', 'saldo', html);
  const ru = { ...dados, lidoEm: agoraISO() };
  await gravar('ru', ru);
  return ru;
}

export async function atualizarCardapio({ forcar = false } = {}) {
  const atual = await ler('cardapio');
  if (!forcar && !cardapioPendente(atual, new Date())) return atual;
  // Sem eTICKET, vai direto à página pública do cardápio (não pede login).
  const html = (await semEticket()) ? null : await lerPagina('eticket', caminhos.eticketCardapio);
  let textos = html === null ? null : lerEticketCardapio(html);
  let fonte = 'logada';
  if (!textos) {
    // Sessão do eTICKET caída ou página em outro formato: tenta a página pública (às vezes ela já tem o cardápio).
    const publica = await pedir('eticket', caminhos.eticketCardapioPublico).catch(() => null);
    textos = publica && publica.status < 400 ? lerEticketCardapio(await publica.resposta.text()) : null;
    fonte = 'publica';
  }
  if (!textos) {
    if (html === null) return atual;
    throw falhaDeLeitura('Não consegui ler o cardápio no eTICKET.', 'cardápio', html);
  }
  // A página pública diz "Indisponível" mesmo com cardápio publicado: ela não apaga o que a logada já trouxe hoje.
  if (fonte === 'publica' && cardapioValeEm(atual, new Date())) {
    for (const [id, t] of Object.entries(atual.textos ?? {})) {
      if (itensDoCardapio(t).length && !itensDoCardapio(textos[id]).length) textos[id] = t;
    }
  }
  // Guarda os textos do último dia anterior: num dia novo, texto igual ao de ontem lido cedo pode ser o de ontem.
  const anterior = atual && !cardapioValeEm(atual, new Date()) ? { lidoEm: atual.lidoEm, textos: atual.textos } : atual?.anterior;
  const c = { lidoEm: agoraISO(), textos, fonte, ...(anterior ? { anterior } : {}) };
  c.aviso = textosParaAviso(c); // já limpo para a notificação do service worker
  await gravar('cardapio', c);
  return c;
}

export async function atualizarHistorico() {
  if (await semEticket()) return null;
  const [credito, refeicoes] = await Promise.all([
    lerPagina('eticket', caminhos.eticketHistorico),
    lerPagina('eticket', caminhos.eticketHistoricoRefeicoes),
  ]);
  if (credito === null || refeicoes === null) return null;
  const h = { lidoEm: agoraISO(), recargas: lerHistoricoRecargas(credito) ?? [], refeicoes: lerHistoricoRefeicoes(refeicoes) ?? [] };
  await gravar('historico', h);
  return h;
}

// ---------- Portal do Aluno ----------

export async function idInterno() {
  const salvo = await ler('idInterno');
  if (salvo) return salvo;
  const html = await lerPagina('portal', caminhos.portalInicio);
  if (html === null) return null;
  const id = lerIdInterno(html);
  if (!id) {
    // Guarda só a forma da página (sem dados pessoais) para o "Relatar um problema".
    await gravar('diagnosticoPortal', { ...diagnosticoPagina(html, enderecoDaUltimaPagina()), em: agoraISO() });
    throw falhaDeLeitura('Não consegui ler seus dados no Portal.', 'número interno', html);
  }
  await gravar('idInterno', id);
  await apagar('diagnosticoPortal');
  const comunicacoes = lerEnderecoComunicacoes(html);
  if (comunicacoes) await gravar('urlComunicacoes', comunicacoes);
  return id;
}

export async function atualizarIdentificacao() {
  const id = await idInterno();
  if (!id) return null;
  const html = await lerPagina('portal', caminhos.relatorios(id));
  if (html === null) return null;
  const d = lerIdentificacao(html);
  if (!d) throw falhaDeLeitura('Não consegui ler sua identificação no Portal.', 'identificação', html);
  const ident = { ...d.identificacao, matricula: d.matricula, lidoEm: agoraISO() };
  await gravar('identificacao', ident);
  const mais = lerEnderecoMaisRelatorios(html);
  if (mais) await gravar('urlMaisRelatorios', mais);
  return ident;
}

/**
 * O quadro sem parâmetros mostra o "Período de Matrícula", que no fim do semestre já é o seguinte (em 15/12/2026,
 * "DPLE / 2027": "Nenhum horário encontrado!" com aula naquela noite). Pede o mesmo quadro com as turmas do
 * semestre mais recente da página de Notas. Só quando o quadro veio vazio: 2 pedidos a mais.
 */
async function horariosDasTurmasAtuais(id) {
  const notas = await lerPagina('portal', caminhos.notas(id));
  if (notas === null) return null;
  const turmas = [...new Set((lerSemestresDeNotas(notas)?.[0]?.disciplinas ?? [])
    .map((d) => (d.urlTurma ? new URL(d.urlTurma).searchParams.get('turma') : null))
    .filter((t) => t && /^\d+$/.test(t)))];
  if (!turmas.length) return [];
  const html = await lerPagina('portal', caminhos.horarios(id, turmas), { xhr: true });
  if (html === null) return null;
  const aulas = lerHorarios(html);
  if (!aulas) throw falhaDeLeitura('Não consegui ler seus horários no Portal.', 'horários', html);
  return aulas;
}

export async function atualizarHorarios() {
  const id = await idInterno();
  if (!id) return null;
  const html = await lerPagina('portal', caminhos.horarios(id), { xhr: true });
  if (html === null) return null;
  let aulas = lerHorarios(html);
  if (!aulas) throw falhaDeLeitura('Não consegui ler seus horários no Portal.', 'horários', html);
  if (!aulas.length) {
    const doSemestre = await horariosDasTurmasAtuais(id);
    if (doSemestre === null) return null;
    aulas = doSemestre;
  }
  const h = { aulas, lidoEm: agoraISO() };
  await gravar('horarios', h);
  return h;
}

const caminhoNoWorker = (url) => {
  const u = new URL(url);
  return u.pathname + u.search;
};

// ---------- Notas por semestre ----------
// Tudo fica na chave 'notas': semestre/disciplinas/lidoEm são o semestre atual (como sempre foi, e é o que
// as outras telas leem); `semestres` é a lista da página (com os endereços de cada disciplina) e
// `anteriores` guarda, por nome, os semestres já encerrados que a pessoa abriu.

const VALIDADE_ATUAL = 6 * 3600 * 1000;

/** Semestres para o seletor, o mais recente primeiro. Cache antigo (sem a lista) tem só o atual. */
export function listaDeSemestres(cache) {
  if (!cache?.semestre) return [];
  const nomes = cache.semestres?.length ? cache.semestres.map((s) => s.semestre) : [cache.semestre];
  return nomes.map((semestre) => ({ semestre, atual: semestre === cache.semestre }));
}

/** O semestre escolhido, do cache (null = o atual). Null se ainda não foi lido. */
export function semestreEmCache(cache, nome) {
  if (!cache?.semestre) return null;
  if (!nome || nome === cache.semestre) return { semestre: cache.semestre, disciplinas: cache.disciplinas, lidoEm: cache.lidoEm, atual: true };
  const s = cache.anteriores?.[nome];
  return s ? { ...s, atual: false } : null;
}

/** O atual relê com mais de 6 h; um semestre encerrado não muda, então só é lido se nunca foi. */
export function precisaLer(cache, nome, agora = Date.now()) {
  const s = semestreEmCache(cache, nome);
  if (!s) return true;
  if (!s.atual) return false;
  return !s.lidoEm || agora - new Date(s.lidoEm).getTime() > VALIDADE_ATUAL;
}

/** Quadro e carga horária de cada disciplina, uma por vez para não sobrecarregar o portal. Null se a sessão caiu. */
async function lerDisciplinas(lista, anteriores = []) {
  const disciplinas = [];
  for (const d of lista) {
    let n = { disciplina: d.disciplina, situacao: d.situacao, notas: [], resumo: [], media: '', faltas: '', cargaHoraria: null };
    if (d.urlNotas) {
      const pagina = await lerPagina('portal', caminhoNoWorker(d.urlNotas), { xhr: true });
      if (pagina === null) return null;
      n = lerNotasDaDisciplina(pagina, d);
    }
    const anterior = anteriores.find((a) => a.disciplina === d.disciplina);
    n.cargaHoraria = anterior?.cargaHoraria ?? null;
    if (n.cargaHoraria == null && d.urlTurma) {
      const turma = await lerPagina('portal', caminhoNoWorker(d.urlTurma));
      if (turma) n.cargaHoraria = lerCargaHoraria(turma);
    }
    disciplinas.push(n);
  }
  return disciplinas;
}

// O atual e um anterior podem ser lidos ao mesmo tempo: cada um lê e grava "notas" na sua vez,
// senão a gravação de um sobrescreve a do outro com a versão antiga.
let filaNotas = Promise.resolve();
function mudarNotas(mudar) {
  const vez = filaNotas.then(async () => {
    const novo = mudar(await ler('notas'));
    await gravar('notas', novo);
    return novo;
  });
  filaNotas = vez.catch(() => {});
  return vez;
}

/** Semestre atual. A lista dos semestres anteriores vem desta mesma página, sem pedido a mais. */
export async function atualizarNotas() {
  const id = await idInterno();
  if (!id) return null;
  const html = await lerPagina('portal', caminhos.notas(id));
  if (html === null) return null;
  const semestres = lerSemestresDeNotas(html);
  if (!semestres) throw falhaDeLeitura('Não consegui ler suas notas no Portal.', 'notas', html);
  const [lista] = semestres;
  const salvo = await ler('notas');
  const disciplinas = await lerDisciplinas(lista.disciplinas, salvo?.disciplinas ?? []);
  if (!disciplinas) return null;
  let novas = [];
  const notas = await mudarNotas((agora) => {
    // Nota nova desde a última leitura (a primeira leitura e um semestre novo nunca contam).
    novas = disciplinasComNovidade(agora, { semestre: lista.semestre, disciplinas });
    // Pode ter ganhado um semestre anterior enquanto este era lido.
    const anteriores = { ...(agora?.anteriores ?? {}) };
    delete anteriores[lista.semestre];
    return { semestre: lista.semestre, disciplinas, lidoEm: agoraISO(), semestres, anteriores };
  });
  // Fica até a pessoa abrir Notas: a Início mostra a faixa e Notas destaca a disciplina.
  const pendentes = await ler('novidadesNotas');
  if (novas.length || (pendentes && pendentes.semestre !== lista.semestre)) {
    await gravar('novidadesNotas', juntarNovidades(pendentes, lista.semestre, novas));
  }
  return notas;
}

/** Um semestre já encerrado, só quando a pessoa o escolhe (ou puxa para atualizar nele). */
export async function atualizarSemestre(nome) {
  const salvo = await ler('notas');
  if (!salvo || nome === salvo.semestre) return atualizarNotas().then((n) => n && semestreEmCache(n, null));
  const lista = salvo.semestres?.find((s) => s.semestre === nome);
  if (!lista) throw new ErroLeitura(`Não encontrei o ${nome} no Portal.`);
  const disciplinas = await lerDisciplinas(lista.disciplinas, salvo.anteriores?.[nome]?.disciplinas ?? []);
  if (!disciplinas) return null;
  const s = { semestre: nome, disciplinas, lidoEm: agoraISO() };
  await mudarNotas((agora) => {
    const base = agora ?? salvo;
    return { ...base, anteriores: { ...(base.anteriores ?? {}), [nome]: s } };
  });
  return { ...s, atual: false };
}

// Relatórios presos ao "Período de Matrícula": no período especial (DPLE) o Portal pode não gerá-los.
const RELATORIOS_DA_MATRICULA = new Set(['atestadoMatricula', 'comprovanteMatricula', 'solicitacaoMatricula']);

async function fraseDoPdfQueFalhou(acao, mensagem) {
  if (mensagem) return `O Portal não gerou o PDF: “${mensagem}”`;
  const ident = await ler('identificacao');
  if (RELATORIOS_DA_MATRICULA.has(acao) && ehPeriodoEspecial(ident?.semestre)) {
    return `O Portal não gerou este PDF. Ele já está no período de matrícula ${ident.semestre}, e você pode não ter matrícula nele.`;
  }
  return 'O Portal não gerou o PDF agora. Tente de novo.';
}

/** PDF de um relatório, como Blob. Null se a sessão do portal caiu. */
export async function baixarRelatorio(acao) {
  const id = await idInterno();
  if (!id) return null;
  let r = await pedir('portal', caminhos.relatorio(acao, id), { accept: 'application/pdf' });
  // Sessão caída: entra sozinho (se a pessoa deixou) e pede o PDF uma vez mais.
  if (r.estado === 'naLogin' && (await tentarReentrar('portal'))) r = await pedir('portal', caminhos.relatorio(acao, id), { accept: 'application/pdf' });
  if (r.estado === 'naLogin' || r.estado === 'trocarSenha') {
    await marcarExpirado('portal', true);
    return null;
  }
  const tipo = r.resposta.headers.get('Content-Type') ?? '';
  if (!tipo.includes('pdf')) {
    const pagina = tipo.includes('html') ? await r.resposta.text().catch(() => '') : '';
    const mensagem = mensagemDoPortal(pagina);
    // Só a forma da resposta vai para o registro; a mensagem do Portal fica na tela de quem pediu.
    registrar('leitura', { o: 'PDF', relatorio: acao, status: r.status, tipo, foiPara: semParametros(r.urlFinal), comMensagem: !!mensagem });
    throw new ErroLeitura(await fraseDoPdfQueFalhou(acao, mensagem));
  }
  return r.resposta.blob();
}

// ---------- Portal do Professor ----------

export async function atualizarProfessor() {
  const htmlFreq = await lerPagina('professor', caminhos.professorTurmasFrequencia);
  if (htmlFreq === null) return null;
  const turmas = lerTurmasProfessor(htmlFreq);
  if (!turmas) throw falhaDeLeitura('Não consegui ler suas turmas no Portal do Professor.', 'turmas do professor', htmlFreq);
  const htmlNotas = await lerPagina('professor', caminhos.professorTurmasNotas);
  const notas = htmlNotas ? lerTurmasProfessor(htmlNotas) ?? [] : [];
  const agora = new Date();
  const completas = [];
  for (const t of turmas) {
    t.situacaoNotas = notas.find((n) => n.id === t.id)?.situacaoFrequencia ?? null;
    const detalheHtml = await lerPagina('professor', caminhos.professorTurma(t.id));
    const detalhe = detalheHtml ? lerDetalheTurma(detalheHtml) : null;
    let aulasDoMes = null;
    const agendaHtml = await lerPagina('professor', caminhos.professorAgenda(t.id));
    const mes = agendaHtml ? lerMesesAgenda(agendaHtml).find((m) => m.ano === agora.getFullYear() && m.mes === agora.getMonth() + 1) : null;
    if (mes) {
      const aulasHtml = await lerPagina('professor', caminhos.professorAulasDoMes(t.id, mes.anoMes, mes.indice), { xhr: true });
      aulasDoMes = aulasHtml ? lerAulasDoMes(aulasHtml, mes) : null;
    }
    completas.push({ turma: t, detalhe, aulasDoMes });
  }
  const p = { nome: lerNomeProfessor(htmlFreq), semestre: turmas[0]?.periodo ?? '', turmas: completas, lidoEm: agoraISO() };
  await gravar('professor', p);
  return p;
}
