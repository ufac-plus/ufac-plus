import { SemConexao } from '../lib/api.js';
import { gravar, ler } from '../lib/armazenamento.js';
import { metricas } from '../lib/metricas.js';
import { atualizarCardapio, atualizarHorarios, atualizarIdentificacao, atualizarRu, recente } from '../lib/dados.js';
import { atualizarClassroom, classroomDisponivel, conectado, conectar, ErroClassroom } from '../lib/classroom.js';
import { iniciais, primeiroNome, proximaAula, semestreParaMostrar } from '../lib/dominio/academico.js';
import { atividadesDaSemana } from '../lib/dominio/classroom.js';
import { avisoFeriado } from '../lib/dominio/feriados.js';
import { avisoCalendario } from '../lib/dominio/calendario.js';
import { textoNovidades } from '../lib/dominio/novidadesNotas.js';
import { formatarData, formatarHoraMin, formatarPrazoCurto, rotuloAtualizado } from '../lib/dominio/formatos.js';
import { AVISO_REPETIDO, cardapioValeEm, itensDoCardapio, proximaRefeicao, refeicaoRepetida } from '../lib/dominio/refeicoes.js';
import { atualizarSelo, lerPrefs, sincronizarAgenda } from '../lib/push.js';
import { abreFora, anunciar, avisar, barraCompacta, botaoRedondo, cabecalho, cru, esqueleto, faixa, html, ic, montar, puxarParaAtualizar, remontar, vazio, vibrarLeve } from '../ui/componentes.js';
import { carteirinha } from '../ui/icones.js';
import { cartaoSaldo, escolherFoto, expirado, semEticket, faixaExpirada, faixaDeFalhas, fotoOuIniciais, fraseDeFalha, soletrar } from './comum.js';
import { abrirQr } from './qr.js';
import { montarCapivara } from '../ui/capivara.js';
import { URL_MAPA_CAMPUS } from '../lib/config.js';
import { gravarCartoes, lerCartoes } from '../lib/cartoesInicio.js';
import { adicionarCartao, CARTOES, cartoesDisponiveis, cartoesVisiveis, moverCartao, PADRAO, removerCartao } from '../lib/dominio/inicioCartoes.js';
import { mostrarCarteira, urlDaCarteira } from './carteira.js';

/** Atalho de uma função que antes ficava só no Menu (Biblioteca, Editais, Calendário, Mapa). */
function atalhoInicio(id, acao, href = '') {
  const c = CARTOES[id];
  const dentro = html`<span class="icone">${ic(c.icone)}</span><span class="cresce"><span class="titulo">${c.nome}</span><span class="apoio sub">${c.apoio}</span></span>`;
  return href
    ? html`<a class="cartao item tocavel" href="${href}" target="_blank" rel="noopener">${dentro}<span class="seta">${ic('abrir')}</span>${abreFora}</a>`
    : html`<button class="cartao item tocavel" data-acao="${acao}">${dentro}<span class="seta">${ic('seta')}</span></button>`;
}

/** Carteira de estudante: convite para guardar, ou a miniatura com "Mostrar carteira". */
function cartaoCarteira(carteira) {
  if (!carteira) {
    return html`<section class="cartao" aria-labelledby="rotulo-carteira">
      <div class="item" style="padding:0;min-height:0;margin-bottom:12px"><span class="icone">${ic('carteira')}</span><span class="cresce"><h2 class="titulo" id="rotulo-carteira" style="margin:0">Carteira de estudante</h2><span class="apoio sub">Escaneie ou escolha uma foto ou PDF. Fica só neste iPhone.</span></span></div>
      <button class="botao largo claro tocavel" data-acao="carteira-adicionar">${ic('mais')} Adicionar carteira de estudante</button>
    </section>`;
  }
  return html`<section class="cartao" aria-labelledby="rotulo-carteira">
    <div class="linha carteira-linha">
      ${carteira.pdf
        ? html`<span class="carteira-mini desenhada" aria-hidden="true">${cru(carteirinha())}</span>`
        : html`<span class="carteira-mini" aria-hidden="true"><img src="${carteira.url}" alt=""></span>`}
      <div class="cresce"><h2 class="titulo-item" id="rotulo-carteira" style="margin:0">Carteira de estudante</h2><div class="apoio">Fica só neste iPhone</div></div>
      <button class="botao-redondo claro tocavel" data-acao="carteira-adicionar" aria-label="Trocar ou apagar a carteira">${ic('engrenagem')}</button>
    </div>
    <button class="botao largo tocavel" style="margin-top:12px" data-acao="carteira-mostrar">${ic('olho')} Mostrar carteira</button>
  </section>`;
}

export default async function inicio(tela, { ir, acoes, parametro }) {
  // Uma falha por sistema: a do sistema com sessão vencida dá lugar à faixa "Entrar de novo".
  let falhas = {};
  let carregando = true;
  let editando = parametro === 'personalizar';
  let cartoesSalvos = [];
  let arraste = null;
  let desenharPendente = false;

  async function falhaVisivel() {
    const vencidos = (await ler('expirados')) ?? [];
    const sistemaDe = { 'o Portal': 'portal', 'o eTICKET': 'eticket' };
    // Todas as falhas numa faixa só (antes só a primeira aparecia, e o Portal fora do ar parecia pedir login).
    return faixaDeFalhas(Object.entries(falhas).filter(([nome]) => !vencidos.includes(sistemaDe[nome])).map(([, texto]) => texto));
  }

  async function desenhar() {
    if (arraste) {
      desenharPendente = true;
      return;
    }
    desenharPendente = false;
    const agora = new Date();
    const [ident, ru, horarios, cardapio, classroom, prefs, novidades, historico, notasSalvas, cartoes, carteira] = await Promise.all([
      ler('identificacao'), ler('ru'), ler('horarios'), ler('cardapio'), ler('classroom'), lerPrefs(), ler('novidadesNotas'), ler('historico'), ler('notas'), lerCartoes(), urlDaCarteira(),
    ]);
    // Página do Portal que o app não reconheceu: oferece mandar a forma dela (sem dados pessoais) para corrigir.
    const diagnostico = !ident ? await ler('diagnosticoPortal') : null;
    const feriado = prefs.feriados ? avisoFeriado(agora) : null;
    const calendario = prefs.calendario ? avisoCalendario(agora) : null;
    const notaNova = prefs.novidadesNotas !== false ? textoNovidades(novidades) : null;
    const aula = horarios ? proximaAula(horarios.aulas, agora) : null;
    const refeicao = proximaRefeicao(agora);
    // Depois do jantar é o café de amanhã: a página do eTICKET não tem data, então nunca mostra o café de hoje como o de amanhã.
    const itens = !refeicao.amanha && cardapioValeEm(cardapio, agora) ? itensDoCardapio(cardapio.textos[refeicao.id]) : [];
    const repetida = itens.length > 0 && refeicaoRepetida(cardapio, refeicao.id);
    const atividades = classroom ? atividadesDaSemana(classroom.atividades, agora) : [];
    const nome = ident?.nome ?? '';
    const semRu = await semEticket();

    const vencidos = [];
    if (await expirado('portal')) vencidos.push('portal');
    if (await expirado('eticket')) vencidos.push('eticket');

    // Cada cartão é uma peça; a Início desenha na ordem que a pessoa escolheu (Personalizar Início).
    const pecas = {
      saldo: () => cartaoSaldo({ ru, semRu, carregando, agora, avisarSaldo: prefs.saldoBaixo !== false, historico }),
      aula: () => html`<section class="cartao" aria-labelledby="rotulo-aula">
        <h2 class="rotulo" id="rotulo-aula" style="margin-bottom:6px">Próxima aula</h2>
        ${aula
          ? html`<span class="selo">${aula.rotulo}</span><div class="titulo-item" style="margin-top:8px">${aula.aula.disciplina}</div><div class="apoio">${formatarHoraMin(aula.aula.inicioMin)} – ${formatarHoraMin(aula.aula.fimMin)}</div>`
          : horarios
            ? vazio('horarios', 'Sem aula nos próximos dias')
            : esqueleto(2)}
      </section>`,
      refeicao: () => html`<button class="cartao item tocavel" data-acao="refeicao">
        <span class="icone verde">${ic('ru')}</span>
        <span class="cresce">
          <span class="rotulo" style="display:block">Próxima refeição</span>
          <span class="titulo" style="display:block">${refeicao.amanha ? 'Amanhã · ' : ''}${refeicao.nome} · ${formatarHoraMin(refeicao.inicioMin)}</span>
          <span class="apoio sub">${itens.length ? itens.join(', ') : `O cardápio do ${refeicao.minusculo}${refeicao.amanha ? ' de amanhã' : ''} ainda não saiu`}</span>
          ${repetida ? html`<span class="apoio" style="display:block">${AVISO_REPETIDO}</span>` : ''}
        </span>
        <span class="seta">${ic('seta')}</span>
      </button>`,
      classroom: () => html`<section class="cartao" aria-labelledby="rotulo-classroom">
            <div class="linha" style="margin-bottom:6px;align-items:baseline">
              <div class="cresce"><h2 class="titulo-cartao" id="rotulo-classroom" style="margin:0">Classroom</h2><div class="apoio">Atividades da semana</div></div>
              ${classroom ? html`<span class="apoio">${rotuloAtualizado(classroom.lidoEm, agora)}</span>` : ''}
            </div>
            ${atividades.length
              ? html`<div class="lista" style="margin:0 -16px">${atividades.slice(0, 5).map((a) => html`
                  <a class="item tocavel" href="${a.link ?? 'https://classroom.google.com/'}" target="_blank" rel="noopener">
                    <span class="icone ${a.situacao === 'atrasada' ? 'perigo' : ''}">${ic('quadro')}</span>
                    <span class="cresce"><span class="titulo">${a.titulo}</span><span class="apoio sub">${a.situacao === 'atrasada' ? 'Atrasada · ' : ''}${formatarPrazoCurto(new Date(a.prazo), agora)}${a.turma ? ` · ${a.turma}` : ''}</span></span>
                    ${abreFora}
                  </a>`)}</div>`
              : classroom
                ? vazio('check', 'Nada para entregar nesta semana')
                : vazio('quadro', 'Veja aqui o que vence no Classroom', 'Só leitura: o app não entrega nem altera nada.')}
            ${conectado()
              ? html`<a class="botao largo claro tocavel" style="margin-top:8px" href="https://classroom.google.com/" target="_blank" rel="noopener">${ic('abrir')} Abrir o Classroom${abreFora}</a>`
              : html`<button class="botao largo claro tocavel" style="margin-top:8px" data-acao="classroom">${ic('quadro')} ${classroom ? 'Conectar o Classroom de novo' : 'Conectar o Classroom'}</button>
                <div class="nota-rodape" style="margin-top:6px">Use a conta @sou.ufac.br. Você autoriza uma vez; o app só lê.</div>`}
          </section>`,
      carteira: () => cartaoCarteira(carteira),
      biblioteca: () => atalhoInicio('biblioteca', 'ir-biblioteca'),
      editais: () => atalhoInicio('editais', 'ir-editais'),
      calendario: () => atalhoInicio('calendario', 'ir-calendario'),
      mapa: () => atalhoInicio('mapa', '', URL_MAPA_CAMPUS),
    };
    const recursos = { classroom: classroomDisponivel() };
    cartoesSalvos = cartoes;
    const ordem = cartoesVisiveis(cartoes, recursos);
    const disponiveis = editando ? cartoesDisponiveis(cartoes, recursos) : [];
    const igualAoPadrao = JSON.stringify(ordem) === JSON.stringify(cartoesVisiveis([...PADRAO], recursos));
    const pilha = tela.querySelector('.pilha');
    pilha?.classList.toggle('editando-inicio', editando);

    remontar(pilha, html`
      ${cabecalho({
        sobre: formatarData(agora),
        titulo: nome ? `Olá, ${primeiroNome(nome)}` : 'Olá',
        acoes: editando
          ? html`<button class="botao-pilula tocavel" data-acao="concluir-personalizar">${ic('check')} Concluir</button>`
          : html`${botaoRedondo('sino', 'Avisos e notificações', 'avisos')}${botaoRedondo('menu', 'Menu', 'menu')}`,
      })}
      ${vencidos.length ? faixaExpirada(vencidos) : ''}
      ${metricas.avisoPendente
        ? faixa({
            icone: 'info',
            titulo: 'Estatísticas anônimas de uso',
            texto: 'O MaisUfac quer contar o uso, sem identificar você: uma vez por dia vão curso, período, versão e quais áreas foram abertas. Nunca nome, CPF, matrícula, notas ou saldo.',
            acao: 'metricas-sim',
            rotuloAcao: 'Entendi',
            acao2: 'metricas-nao',
            rotuloAcao2: 'Desligar',
          })
        : ''}
      ${feriado ? faixa({ icone: 'calendario', titulo: feriado.titulo, texto: feriado.texto, compacta: true }) : ''}
      ${calendario ? faixa({ icone: 'calendario', titulo: calendario.titulo, texto: calendario.texto, acao: 'ver-calendario', rotuloAcao: 'Ver', compacta: true }) : ''}
      ${notaNova ? faixa({ icone: 'notas', titulo: notaNova, texto: 'Desde a última vez que o app leu suas notas.', acao: 'ver-notas', rotuloAcao: 'Ver', compacta: true }) : ''}
      ${await falhaVisivel()}

      <section class="cartao cartao-identificacao" aria-label="Identificação">
        ${ident
          ? html`
            <div class="linha">
              <button class="avatar tocavel" data-acao="foto" aria-label="Trocar foto">${await fotoOuIniciais(iniciais(nome))}</button>
              <div class="cresce"><div class="titulo-item">${nome}</div><div class="apoio">${ident.curso} · Ufac</div></div>
            </div>
            <div class="grade3">
              <button class="copiavel tocavel" data-acao="copiar-matricula" aria-label="Matrícula ${soletrar(ident.matricula)}. Toque para copiar"><div class="rotulo">Matrícula ${ic('copiar')}</div><div class="valor">${ident.matricula}</div></button>
              <div><div class="rotulo">Período</div><div class="valor">${ident.periodo}º</div></div>
              <div><div class="rotulo">Semestre</div><div class="valor">${semestreParaMostrar(ident.semestre, notasSalvas?.semestre)}</div></div>
            </div>`
          : carregando
            ? esqueleto(3)
            : diagnostico
              ? html`${vazio('pessoa', 'O Portal abriu uma página que o app ainda não conhece')}<button class="botao largo claro tocavel" data-acao="relatar">Enviar diagnóstico</button><div class="nota-rodape" style="margin-top:8px">Vai sem nome, CPF nem matrícula. Você revisa antes de enviar.</div>`
              : falhas['o Portal']
                ? vazio('pessoa', 'Ainda não li seus dados do Portal', 'Puxe para baixo para tentar de novo.') // fora do ar não é login
                : html`${vazio('pessoa', 'Ainda não li seus dados do Portal')}<button class="botao largo claro tocavel" data-acao="entrar-portal">Entrar no Portal</button>`}
      </section>

      ${editando
        ? html`<div class="aviso-personalizar" role="status">Arraste os cartões para reorganizar ou toque no <strong>−</strong> para tirar.</div>`
        : ''}

      ${ordem.map((id, indice) => html`<div class="vaga ${editando ? 'editavel' : ''}" data-cartao="${id}" ${editando ? cru(`tabindex="0" aria-roledescription="Cartão reordenável" aria-label="${CARTOES[id].nome}" style="--atraso-tremor:${(indice % 3) * -90}ms"`) : ''}>
        ${editando ? html`<button class="cartao-remover tocavel" data-acao="tirar-cartao" data-id="${id}" aria-label="Tirar ${CARTOES[id].nome} da Início">${ic('menos')}</button>` : ''}
        ${editando ? html`<span class="cartao-alca" aria-hidden="true">⋮⋮</span>` : ''}
        <div class="vaga-conteudo"${editando ? ' inert' : ''}>${pecas[id]()}</div>
      </div>`)}

      ${editando
        ? html`
          ${disponiveis.length
            ? html`<section class="cartao lista adicionar-cartoes" aria-labelledby="rotulo-mais-cartoes">
                <h2 class="rotulo cabecalho-lista" id="rotulo-mais-cartoes">Adicionar cartões</h2>
                ${disponiveis.map((id) => html`
                  <button class="item tocavel linha-cartao" data-acao="por-cartao" data-id="${id}" aria-label="Pôr ${CARTOES[id].nome} na Início">
                    <span class="icone">${ic(CARTOES[id].icone)}</span>
                    <span class="cresce"><span class="titulo">${CARTOES[id].nome}</span><span class="apoio sub">${CARTOES[id].apoio}</span></span>
                    <span class="botao-mini verde" aria-hidden="true">${ic('mais')}</span>
                  </button>`)}
              </section>`
            : ''}
          <div class="acoes-personalizar">
            <button class="botao largo claro tocavel" data-acao="restaurar-inicio" ${igualAoPadrao ? 'disabled' : ''}>${ic('atualizar')} Restaurar o padrão</button>
            <button class="botao largo tocavel" data-acao="concluir-personalizar">${ic('check')} Concluir</button>
          </div>`
        : html`<button class="botao largo claro tocavel personalizar-inicio" data-acao="personalizar">${ic('engrenagem')} Personalizar Início</button>`}
    `);
  }

  montar(tela, html`<div class="pilha entra"></div>`);
  barraCompacta(tela, 'Início');
  // Capivara mascote, sentada na borda de cima do cartão de identificação.
  const { capivara, nomeCapivara } = await lerPrefs();
  if (capivara !== false) {
    tela.classList.add('com-capivara');
    montarCapivara(tela, () => tela.querySelector('.cartao-identificacao'), { nome: nomeCapivara });
  }
  await desenhar();

  async function atualizar({ forcar = false } = {}) {
    falhas = {};
    const tarefas = [];
    // Ao abrir, só o eTICKET é conferido; o Portal (sessão curta) só quando falta dado.
    if (!(await semEticket()) && (forcar || !(await recente('ru')))) tarefas.push(['o eTICKET', 'ru', atualizarRu]);
    tarefas.push(['o eTICKET', 'cardapio', () => atualizarCardapio({ forcar })]);
    if (forcar || !(await ler('identificacao'))) tarefas.push(['o Portal', 'identificacao', atualizarIdentificacao]);
    if (forcar || !(await ler('horarios'))) tarefas.push(['o Portal', 'horarios', atualizarHorarios]);
    // Classroom já autorizado: atualiza sozinho, sem toque (no máximo a cada 15 min, ou ao puxar).
    if (conectado() && (forcar || !(await recente('classroom')))) {
      tarefas.push(['o Classroom', 'classroom', async () => {
        try {
          await atualizarClassroom();
          atualizarSelo().catch(() => {});
        } catch (e) {
          if (!(e instanceof ErroClassroom)) throw e;
          if (e.pedirLogin) avisar(e.message);
          else if (e.bloqueado && !(await ler('classroomBloqueadoAvisado'))) {
            avisar(e.message);
            await gravar('classroomBloqueadoAvisado', true);
          }
        }
      }]);
    }
    // Cada sistema em sequência (a sessão de um pedido vale para o próximo), mas os sistemas em paralelo:
    // um eTICKET lento não segura o Portal nem o Classroom.
    const porSistema = new Map();
    for (const t of tarefas) porSistema.set(t[0], [...(porSistema.get(t[0]) ?? []), t]);
    await Promise.all([...porSistema.values()].map(async (fila) => {
      for (const [nome, chave, fn] of fila) {
        try {
          // null: a sessão caiu. No Portal, o próximo pedido cairia também; não gasta outro.
          if ((await fn()) === null && nome === 'o Portal') break;
        } catch (e) {
          falhas[nome] ??= fraseDeFalha(e, nome, (await ler(chave))?.lidoEm);
          if (e instanceof SemConexao) break; // sistema fora do ar: não espera de novo no próximo pedido
        }
      }
    }));
    carregando = false;
    await desenhar();
    sincronizarAgenda().catch(() => {});
  }

  async function salvarCartoes(nova, aviso, focoSeletor) {
    const anterior = cartoesSalvos;
    cartoesSalvos = nova;
    try {
      await gravarCartoes(nova);
    } catch {
      cartoesSalvos = anterior;
      avisar('Não consegui salvar agora. Tente de novo.');
      return;
    }
    vibrarLeve();
    await desenhar();
    if (aviso) anunciar(aviso);
    if (focoSeletor) tela.querySelector(focoSeletor)?.focus({ preventScroll: true });
  }

  function juntarComEscondidos(visiveisNovos) {
    const temClassroomEscondido = cartoesSalvos.includes('classroom') && !classroomDisponivel() && !visiveisNovos.includes('classroom');
    return temClassroomEscondido ? [...visiveisNovos, 'classroom'] : visiveisNovos;
  }

  // Arrastar e soltar cartões no modo de personalização (estilo tela inicial do iPhone).
  // No toque, a alça (⋮⋮) arrasta na hora; no corpo do cartão, segurar ~220ms ativa o arraste sem brigar com a rolagem.
  const ativarArraste = (estado) => {
    if (estado.ativo || !estado.vaga.isConnected) return;
    estado.ativo = true;
    estado.vaga.classList.add('arrastando');
    try { estado.vaga.setPointerCapture(estado.pointerId); } catch {}
    vibrarLeve();
  };
  tela.addEventListener('pointerdown', (e) => {
    if (!editando || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target.closest('.cartao-remover')) return;
    const vaga = e.target.closest('.vaga.editavel');
    if (!vaga) return;
    const naAlca = !!e.target.closest('.cartao-alca');
    const toqueNoCorpo = e.pointerType === 'touch' && !naAlca;
    const estado = {
      vaga,
      id: vaga.dataset.cartao,
      pointerId: e.pointerId,
      startY: e.clientY,
      startX: e.clientX,
      toqueNoCorpo,
      ativo: false,
      timer: null,
    };
    if (toqueNoCorpo) {
      estado.timer = setTimeout(() => {
        if (arraste === estado) ativarArraste(estado);
      }, 220);
    }
    arraste = estado;
  });
  tela.addEventListener('pointermove', (e) => {
    if (!arraste || e.pointerId !== arraste.pointerId) return;
    const { vaga } = arraste;
    if (!vaga.isConnected) return;
    if (!arraste.ativo) {
      const moveu = Math.abs(e.clientY - arraste.startY) >= 6 || Math.abs(e.clientX - arraste.startX) >= 6;
      if (!moveu) return;
      if (arraste.toqueNoCorpo) {
        // Mexeu antes do toque longo: a pessoa está rolando a tela, não arrastando o cartão.
        clearTimeout(arraste.timer);
        arraste = null;
        return;
      }
      ativarArraste(arraste);
    }
    e.preventDefault();
    vaga.style.transform = `translateY(${e.clientY - arraste.startY}px) scale(1.02)`;

    while (true) {
      const vagas = [...tela.querySelectorAll('.vaga.editavel')];
      const idx = vagas.indexOf(vaga);
      const antesTop = vaga.getBoundingClientRect().top;
      const prev = vagas[idx - 1];
      const prox = vagas[idx + 1];
      if (prev) {
        const r = prev.getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) {
          vaga.parentNode.insertBefore(prev, vaga.nextSibling);
          arraste.startY += vaga.getBoundingClientRect().top - antesTop;
          vaga.style.transform = `translateY(${e.clientY - arraste.startY}px) scale(1.02)`;
          vibrarLeve();
          continue;
        }
      }
      if (prox) {
        const r = prox.getBoundingClientRect();
        if (e.clientY > r.top + r.height / 2) {
          vaga.parentNode.insertBefore(prox, vaga);
          arraste.startY += vaga.getBoundingClientRect().top - antesTop;
          vaga.style.transform = `translateY(${e.clientY - arraste.startY}px) scale(1.02)`;
          vibrarLeve();
          continue;
        }
      }
      break;
    }
  });
  tela.addEventListener('touchmove', (e) => {
    if (arraste?.ativo) e.preventDefault();
  }, { passive: false });
  const encerrarArraste = async (e) => {
    if (!arraste || e.pointerId !== arraste.pointerId) return;
    clearTimeout(arraste.timer);
    const { vaga, id, ativo } = arraste;
    arraste = null;
    if (!ativo) {
      if (desenharPendente) await desenhar();
      return;
    }
    vaga.classList.remove('arrastando');
    vaga.style.transform = '';
    if (!vaga.isConnected) {
      if (desenharPendente) await desenhar();
      return;
    }
    const novaOrdem = juntarComEscondidos([...tela.querySelectorAll('.vaga.editavel')].map((el) => el.dataset.cartao));
    if (JSON.stringify(novaOrdem) !== JSON.stringify(cartoesSalvos)) {
      await salvarCartoes(novaOrdem, `${CARTOES[id]?.nome ?? 'Cartão'} movido`);
    } else if (desenharPendente) {
      await desenhar();
    }
  };
  tela.addEventListener('pointerup', encerrarArraste);
  tela.addEventListener('pointercancel', encerrarArraste);

  // Teclado / VoiceOver no modo de edição: setas cima/baixo reordenam o cartão focado.
  tela.addEventListener('keydown', (e) => {
    if (!editando || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const vaga = e.target.closest('.vaga.editavel');
    if (!vaga) return;
    e.preventDefault();
    const id = vaga.dataset.cartao;
    const passo = e.key === 'ArrowUp' ? -1 : 1;
    const nova = moverCartao(cartoesSalvos, id, passo, { classroom: classroomDisponivel() });
    salvarCartoes(nova, `${CARTOES[id]?.nome ?? 'Cartão'} ${passo < 0 ? 'subiu' : 'desceu'}`, `.vaga[data-cartao="${id}"]`);
  });

  acoes.menu = () => ir('menu');
  acoes.personalizar = async () => {
    editando = true;
    vibrarLeve();
    await desenhar();
    anunciar('Modo de personalização ativado');
  };
  acoes['concluir-personalizar'] = async () => {
    editando = false;
    if (location.hash === '#/personalizar') history.replaceState(null, '', '#/inicio');
    vibrarLeve();
    await desenhar();
    anunciar('Personalização concluída');
  };
  acoes['tirar-cartao'] = (el) => {
    const id = el.dataset.id;
    salvarCartoes(removerCartao(cartoesSalvos, id), `${CARTOES[id]?.nome ?? ''} saiu da Início`, `[data-acao="por-cartao"][data-id="${id}"]`);
  };
  acoes['por-cartao'] = (el) => {
    const id = el.dataset.id;
    salvarCartoes(adicionarCartao(cartoesSalvos, id), `${CARTOES[id]?.nome ?? ''} entrou na Início`, `.vaga[data-cartao="${id}"]`);
  };
  acoes['restaurar-inicio'] = () => salvarCartoes([...PADRAO], 'Início no padrão', '[data-acao="concluir-personalizar"]');
  acoes['ir-biblioteca'] = () => ir('biblioteca');
  acoes['ir-editais'] = () => ir('editais');
  acoes['ir-calendario'] = () => ir('calendario');
  acoes['carteira-adicionar'] = () => ir('carteira');
  acoes['carteira-mostrar'] = async () => (await mostrarCarteira()) || ir('carteira');
  acoes.avisos = () => ir('configuracoes/avisos');
  acoes['ver-calendario'] = () => ir('calendario');
  acoes['ver-notas'] = () => ir('notas');
  acoes.qr = () => abrirQr();
  // Depois do jantar, abre o RU sem escolher refeição: ele explica que o de amanhã ainda não saiu.
  acoes.refeicao = () => {
    const r = proximaRefeicao(new Date());
    ir(r.amanha ? 'ru' : `ru/${r.id}`);
  };
  acoes['entrar-eticket'] = () => ir('login/eticket');
  acoes['entrar-portal'] = () => ir('login/portal');
  acoes['entrar-ambos'] = () => ir('login/ambos');
  acoes['copiar-matricula'] = async (el) => {
    // Lê o número da própria tela, sem esperar o banco: o Safari só deixa copiar dentro do toque.
    const matricula = el.querySelector('.valor')?.textContent.trim();
    if (!matricula) return;
    try {
      await navigator.clipboard.writeText(matricula);
      vibrarLeve();
      avisar('Matrícula copiada', { ok: true });
    } catch {
      avisar('Não consegui copiar agora.');
    }
  };
  // Aviso único das estatísticas anônimas (issue #25): a resposta vale até depois do "Sair".
  acoes['metricas-sim'] = () => (metricas.escolher(true), desenhar());
  acoes['metricas-nao'] = () => {
    metricas.escolher(false);
    avisar('Desligado. Dá para mudar em Configurações.');
    return desenhar();
  };
  acoes.foto = async () => (await escolherFoto()) && desenhar();
  acoes.classroom = async () => {
    metricas.usouArea('classroom');
    try {
      if (!conectado()) return await conectar(); // vai ao Google e volta para a Início
      await atualizarClassroom();
      await desenhar();
      sincronizarAgenda().catch(() => {});
      atualizarSelo();
    } catch (e) {
      avisar(e instanceof ErroClassroom ? e.message : 'Não consegui ler o Classroom agora.');
    }
  };
  tela.addEventListener('sessao', desenhar);
  tela.addEventListener('atualizar', (e) => atualizar({ forcar: !!e.detail?.forcar }));
  puxarParaAtualizar(tela, () => atualizar({ forcar: true }));
  await atualizar();
}
