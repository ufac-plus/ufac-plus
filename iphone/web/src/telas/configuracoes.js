import { apagar, gravar, ler } from '../lib/armazenamento.js';
import { VERSAO } from '../lib/config.js';
import { classroomDisponivel, conectado as classroomConectado, desconectarClassroom } from '../lib/classroom.js';
import { ANTECEDENCIA_MIN, aplicarAviso, ativarPush, instalado, lerPrefs, suportaPush } from '../lib/push.js';
import { REFEICOES } from '../lib/dominio/refeicoes.js';
import { formatarHoraMin } from '../lib/dominio/formatos.js';
import { definirLigado, esquecer as esquecerSenha, ligado as loginAutomaticoLigado, temSalvas } from '../lib/credenciais.js';
import { aplicarAparencia } from '../main.js';
import { avisar, botaoRedondo, cabecalho, cabecalhoSecao, confirmar, faixa, html, ic, item, marcarSegmento, montar, segmentos } from '../ui/componentes.js';
import { confirmarSaida, escolherFoto, fotoOuIniciais } from './comum.js';
import { iniciais } from '../lib/dominio/academico.js';
import { apagarEditaisGuardados } from '../lib/editais.js';
import { metricas } from '../lib/metricas.js';
import { limparNome, NOME_MAX } from '../lib/capivaraNome.js';
import { licencaDoSensor, pedirLicenca, precisaDeLicenca } from '../lib/sensorMovimento.js';

const interruptor = (id, ligado, rotulo, sub = '') => html`
  <label class="item" style="cursor:pointer">
    <span class="cresce"><span class="titulo">${rotulo}</span>${sub ? html`<span class="apoio sub">${sub}</span>` : ''}</span>
    <input type="checkbox" class="interruptor" role="switch" aria-label="${rotulo}" data-chave="${id}" ${ligado ? html`checked` : ''}>
  </label>`;

/** Sacudir a capivara: só aparece no iPhone, que exige licença e a esquece quando o app fecha. */
function itemSacudir() {
  if (!precisaDeLicenca()) return '';
  const titulo = 'Sacudir o celular';
  if (licencaDoSensor() === 'granted') return item({ titulo, sub: 'Ligado até você fechar o app' });
  if (licencaDoSensor() === 'denied') return item({ titulo, sub: 'Você não permitiu. Para mudar, feche o app e abra de novo' });
  return item({ titulo, sub: 'Deixa a capivara tonta. O iPhone pede permissão e a esquece quando o app fecha', acao: 'sacudir' });
}

/** Texto do relato: só versão, aparelho e tela. Nunca CPF, matrícula, QR, notas ou cookies. */
export default async function configuracoes(tela, { voltar, ir, perfil, acoes, parametro }) {
  async function desenhar() {
    const prefs = await lerPrefs();
    const temFoto = !!(await ler('foto'));
    const ident = await ler('identificacao');
    const pushOk = suportaPush() && instalado();
    const permitido = pushOk && Notification.permission === 'granted';
    const sozinho = await loginAutomaticoLigado();
    const senhaSalva = await temSalvas();
    const semEticket = (await ler('semEticket')) === true;
    montar(tela.querySelector('.pilha'), html`
      ${cabecalho({ titulo: 'Configurações', acoes: botaoRedondo('voltar', 'Voltar', 'voltar') })}

      ${perfil !== 'professor' ? html`<section class="cartao"><div class="linha">
        <div class="avatar">${await fotoOuIniciais(ident ? iniciais(ident.nome) : '')}</div>
        <div class="cresce"><div class="forte">Foto de perfil</div><div class="apoio">Fica só neste iPhone</div></div>
        <button class="botao claro tocavel" data-acao="foto">Trocar</button>
      </div>${temFoto ? html`<button class="botao perigo largo pequeno tocavel" style="margin-top:12px" data-acao="remover-foto">Remover foto</button>` : ''}</section>` : ''}

      <section class="cartao"><h2>Aparência</h2>
        ${segmentos([{ id: 'sistema', nome: 'Sistema' }, { id: 'claro', nome: 'Claro' }, { id: 'escuro', nome: 'Escuro' }], prefs.tema, 'tema', 'Aparência')}
      </section>

      <section class="cartao lista">
        ${interruptor('capivara', prefs.capivara !== false, 'Mostrar a capivara', 'A mascote em cima do cartão da Início')}
        <div class="campo campo-capivara">
          <label for="nome-capivara">Nome da capivara</label>
          <input id="nome-capivara" type="text" maxlength="${NOME_MAX}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" placeholder="Sem nome" value="${prefs.nomeCapivara}" aria-describedby="apoio-capivara">
          <span class="apoio" id="apoio-capivara">Aparece em cima dela e fica só neste iPhone</span>
        </div>
        ${itemSacudir()}
      </section>

      <section class="cartao lista">
        ${cabecalhoSecao('Login')}
        ${interruptor('loginAutomatico', sozinho, 'Entrar sozinho quando a sessão cair', senhaSalva ? 'CPF e senha cifrados só neste iPhone; só vão para a Ufac' : 'Vale depois de entrar uma vez com a chave ligada')}
        ${semEticket ? item({ icone: 'ru', titulo: 'Conectar o eTICKET do RU', sub: 'Você entrou só com o Portal. Conecte para ver saldo, QR e histórico.', acao: 'conectar-eticket' }) : ''}
        ${senhaSalva ? item({ icone: 'cadeado', titulo: 'Esquecer senha salva', sub: 'Apaga o CPF e as senhas deste iPhone', acao: 'esquecer-senha' }) : ''}
      </section>

      <section class="cartao lista" id="avisos">
        ${cabecalhoSecao('Avisos e notificações', 'Lembretes no iPhone antes das aulas e das refeições.')}
        ${interruptor('feriados', prefs.feriados, 'Avisar sobre feriados', 'Na véspera, na tela Início')}
        ${perfil !== 'professor' ? interruptor('calendario', prefs.calendario, 'Avisar sobre o calendário acadêmico', 'Na véspera de matrícula, trancamento, aulas e exames, na tela Início') : ''}
        ${perfil !== 'professor' ? interruptor('saldoBaixo', prefs.saldoBaixo !== false, 'Avisar sobre saldo baixo no RU', 'No cartão do RU, com R$ 2,00 ou menos') : ''}
        ${perfil !== 'professor' ? interruptor('novidadesNotas', prefs.novidadesNotas !== false, 'Avisar sobre notas novas', 'Na tela Início, quando o app lê uma nota que não estava lá') : ''}
        ${!pushOk
          ? html`<div style="padding:12px 16px">${instalado() ? faixa({ icone: 'celular', titulo: 'Notificações indisponíveis neste iPhone', texto: 'O iPhone só manda notificações para apps da web no iOS 16.4 ou mais novo.' }) : faixa({ icone: 'celular', titulo: 'Instale o app na Tela de Início', texto: 'O iPhone só manda notificações para apps instalados (iOS 16.4 ou mais novo).' })}${!instalado() ? html`<a class="botao claro largo tocavel" style="margin-top:10px" href="/instalar/">Como instalar</a>` : ''}</div>`
          : html`
            ${!permitido ? html`<div style="padding:12px 16px"><button class="botao largo tocavel" data-acao="permitir">${ic('sino')} Permitir notificações</button></div>` : ''}
            ${interruptor('aulas', prefs.avisos.aulas, 'Próxima aula', `${ANTECEDENCIA_MIN} min antes de cada aula`)}
            ${perfil !== 'professor' ? REFEICOES.map((r) => interruptor(`refeicao:${r.id}`, prefs.avisos.refeicoes.includes(r.id), r.nome, `${ANTECEDENCIA_MIN} min antes das ${formatarHoraMin(r.inicioMin)}, de segunda a sexta`)) : ''}
            ${classroomDisponivel() ? interruptor('classroom', prefs.avisos.classroom, 'Atividades do Classroom', 'Às 19h, com o que vence até o dia seguinte') : ''}
            ${perfil !== 'professor' ? interruptor('monitoria', prefs.avisos.monitoria, 'Bolsa de monitoria (Prograd)', 'Quando sair edital novo de monitoria') : ''}`}
      </section>

      <section class="cartao lista">
        ${cabecalhoSecao('Estatísticas')}
        ${interruptor('metricas', metricas.ligado, 'Compartilhar estatísticas anônimas de uso', 'Uma vez por dia: curso, período, versão e quais áreas do app você abriu. Nunca nome, CPF, matrícula, notas ou saldo.')}
      </section>

      <section class="cartao lista">
        ${classroomConectado() ? item({ icone: 'quadro', titulo: 'Desconectar o Classroom', sub: 'Tira o acesso do app à sua conta do Google', acao: 'desconectar-classroom' }) : ''}
        ${item({ icone: 'info', titulo: 'Relatar um problema', sub: 'Manda os últimos erros do app, sem seus dados', acao: 'relatar' })}
        ${item({ icone: 'atualizar', titulo: 'Limpar dados salvos', sub: 'Lê tudo de novo da Ufac; não sai da conta', acao: 'limpar' })}
        ${item({ icone: 'cadeado', titulo: 'Privacidade', href: '/privacidade/#app' })}
        ${!instalado() ? item({ icone: 'celular', titulo: 'Como instalar no iPhone', href: '/instalar/' }) : ''}
        ${item({ icone: 'grupo', titulo: 'Créditos', sub: 'Quem faz o MaisUfac e o que cada um fez', acao: 'creditos' })}
        ${item({ icone: 'escola', titulo: 'Sobre o MaisUfac', sub: `Versão ${VERSAO} · App independente, feito por alunos. Não é um aplicativo oficial da Ufac.` })}
      </section>
      <button class="botao perigo largo tocavel" data-acao="sair">${ic('sair')} Sair da conta</button>
    `);
  }

  montar(tela, html`<div class="pilha entra"></div>`);
  await desenhar();
  // Vindo do sino da Início: abre já nos avisos.
  if (parametro === 'avisos') tela.querySelector('#avisos')?.scrollIntoView({ block: 'start' });

  async function mudarPrefs(fn) {
    const p = await lerPrefs();
    fn(p);
    await gravar('prefs', p);
    return p;
  }

  // O nome é guardado a cada letra (a pessoa pode sair da tela sem fechar o teclado) e arrumado ao terminar.
  tela.addEventListener('input', (e) => {
    if (e.target.id === 'nome-capivara') mudarPrefs((p) => (p.nomeCapivara = limparNome(e.target.value)));
  });

  tela.addEventListener('change', async (e) => {
    if (e.target.id === 'nome-capivara') e.target.value = limparNome(e.target.value);
    const chave = e.target.dataset?.chave;
    if (!chave) return;
    const ligado = e.target.checked;
    if (chave === 'loginAutomatico') {
      await definirLigado(ligado); // desligar apaga as senhas guardadas
      avisar(ligado ? 'Ligado. Vale a partir do próximo login.' : 'Desligado. A senha salva foi apagada.');
      return desenhar();
    }
    if (chave === 'metricas') return metricas.escolher(ligado); // fora das preferências: o Sair não religa
    await mudarPrefs((p) => {
      if (chave === 'feriados') p.feriados = ligado;
      else if (chave === 'capivara') p.capivara = ligado;
      else if (chave === 'calendario') p.calendario = ligado;
      else if (chave === 'saldoBaixo') p.saldoBaixo = ligado;
      else if (chave === 'novidadesNotas') p.novidadesNotas = ligado;
      else if (chave === 'aulas') p.avisos.aulas = ligado;
      else if (chave === 'classroom') p.avisos.classroom = ligado;
      else if (chave === 'monitoria') p.avisos.monitoria = ligado;
      else if (chave.startsWith('refeicao:')) {
        const id = chave.split(':')[1];
        p.avisos.refeicoes = ligado ? [...new Set([...p.avisos.refeicoes, id])] : p.avisos.refeicoes.filter((x) => x !== id);
      }
    });
    if (chave === 'feriados' || chave === 'capivara' || chave === 'calendario' || chave === 'saldoBaixo' || chave === 'novidadesNotas') return;
    try {
      await aplicarAviso(ligado);
      if (ligado) avisar('Aviso ligado.');
    } catch (falha) {
      avisar(falha.message);
      e.target.checked = false;
      await mudarPrefs((p) => {
        if (chave === 'aulas') p.avisos.aulas = false;
        else if (chave === 'classroom') p.avisos.classroom = false;
        else if (chave === 'monitoria') p.avisos.monitoria = false;
        else p.avisos.refeicoes = p.avisos.refeicoes.filter((x) => `refeicao:${x}` !== chave);
      });
    }
  });

  acoes.voltar = voltar;
  acoes.permitir = async () => {
    try {
      await ativarPush();
      avisar('Notificações liberadas. Escolha os avisos abaixo.');
    } catch (falha) {
      avisar(falha.message);
    }
    desenhar();
  };
  acoes.sacudir = async () => {
    await pedirLicenca(); // primeiro de tudo: o Safari só aceita o pedido dentro do toque
    desenhar();
  };
  acoes.tema = async (el) => {
    marcarSegmento(el);
    await mudarPrefs((p) => (p.tema = el.dataset.valor));
    await aplicarAparencia();
    desenhar();
  };
  acoes.foto = async () => (await escolherFoto()) && desenhar();
  acoes['remover-foto'] = async () => {
    await apagar('foto');
    desenhar();
  };
  acoes.relatar = () => ir('relatar/Configurações');
  acoes.creditos = () => ir('creditos');
  acoes.limpar = async () => {
    const ok = await confirmar({ titulo: 'Limpar dados salvos?', texto: 'Apaga notas, horários, saldo e cardápio deste iPhone. Você continua na conta e tudo é lido de novo da Ufac.', sim: 'Limpar' });
    if (!ok) return;
    for (const k of ['ru', 'cardapio', 'identificacao', 'horarios', 'notas', 'novidadesNotas', 'historico', 'classroom', 'professor', 'idInterno', 'urlMaisRelatorios', 'urlComunicacoes', 'diagnosticoPortal', 'registro', 'bibliotecaBuscas', 'bibliotecaExemplares', 'bibliotecaHistorico']) await apagar(k);
    await apagarEditaisGuardados();
    avisar('Dados apagados. Tudo será lido de novo.');
  };
  acoes['esquecer-senha'] = async () => {
    const ok = await confirmar({ titulo: 'Esquecer a senha salva?', texto: 'O app apaga o CPF e as senhas deste iPhone e para de entrar sozinho até você entrar de novo.', sim: 'Esquecer', perigo: true });
    if (!ok) return;
    await esquecerSenha();
    avisar('Senha salva apagada.');
    desenhar();
  };
  acoes['desconectar-classroom'] = async () => {
    const ok = await confirmar({ titulo: 'Desconectar o Classroom?', texto: 'O app perde o acesso à sua conta do Google e apaga as atividades deste iPhone.', sim: 'Desconectar', perigo: true });
    if (!ok) return;
    const revogado = await desconectarClassroom();
    avisar(revogado ? 'Classroom desconectado.' : 'Apaguei o acesso deste iPhone, mas o Google não respondeu. Para garantir: myaccount.google.com › Segurança › Apps de terceiros.');
    desenhar();
  };
  acoes.sair = () => confirmarSaida(ir);
}
