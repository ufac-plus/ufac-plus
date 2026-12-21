import { apagar, ler } from '../lib/armazenamento.js';
import { SemConexao } from '../lib/api.js';
import { ErroLogin, ErroSenhaRecusada, ErroTrocarSenha, concluirSemEticket, entrar } from '../lib/sessao.js';
import { definirLigado, ligado as loginAutomaticoLigado } from '../lib/credenciais.js';
import { registrar } from '../lib/registro.js';
import { cpfFormatado } from '../lib/regras.js';
import { URL_RECUPERAR_SENHA_ALUNO, URL_RECUPERAR_SENHA_PROFESSOR } from '../lib/config.js';
import { cofreDeSenhas } from '../lib/plataforma.js';
import { ligarVoltar } from '../ui/voltar.js';
import { aplicarAparencia } from '../main.js';
import { botaoRedondo, cabecalho, confirmar, faixa, html, ic, montar, notaRodape } from '../ui/componentes.js';

// Portal e eTICKET são servidores diferentes e podem ter senhas diferentes. Por isso o login tem
// uma etapa (e um formulário) para cada um. O Chaves do iCloud guarda por (site, usuário): com o
// mesmo CPF nos dois, a segunda senha sobrescreveria a primeira. O usuário salvo leva então o nome
// do sistema ("123.456.789-00 · eTICKET"), e cada senha vira um item separado no Chaves.
const SISTEMAS = {
  portal: {
    nome: 'Portal do Aluno',
    rotuloChaves: 'Portal do Aluno',
    site: 'portal.ufac.br',
    icone: 'escola',
    campo: 'Senha do Portal do Aluno',
    texto: 'A senha que você usa no Portal do Aluno.',
    botao: 'Entrar no Portal',
  },
  professor: {
    nome: 'Portal do Professor',
    rotuloChaves: 'Portal do Professor',
    site: 'portal.ufac.br',
    icone: 'escola',
    campo: 'Senha do Portal do Professor',
    texto: 'A senha que você usa no Portal do Professor.',
    botao: 'Entrar no Portal',
  },
  eticket: {
    nome: 'eTICKET do RU',
    rotuloChaves: 'eTICKET',
    site: 'sistemas.ufac.br/eticket',
    icone: 'ru',
    campo: 'Senha do eTICKET',
    texto: 'A senha do ID Ufac que você usa no eTICKET do RU.',
    botao: 'Entrar no eTICKET',
  },
};

const soDigitos = (v) => v.replace(/\D/g, '').slice(0, 11);
const mascararCpf = (d) => d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');

// parametro: 'aluno' | 'professor' (primeiro login) ou 'portal' | 'eticket' | 'ambos' (entrar de novo).
export default async function login(tela, { parametro, ir, voltar, acoes }) {
  const relogin = parametro === 'portal' || parametro === 'eticket' || parametro === 'ambos';
  const perfil = relogin ? ((await ler('perfil')) ?? 'aluno') : parametro === 'professor' ? 'professor' : 'aluno';
  document.documentElement.dataset.perfil = perfil;
  const portal = perfil === 'professor' ? 'professor' : 'portal';
  const etapas = parametro === 'ambos'
    ? (perfil === 'professor' ? ['professor'] : ['portal', 'eticket'])
    : relogin ? [parametro === 'portal' ? portal : 'eticket'] : perfil === 'professor' ? ['professor'] : ['portal', 'eticket'];
  let indice = 0;
  let soltarVoltar; // voltar do Android na etapa 2: vai para a etapa 1, como o botão ‹
  const cofre = cofreDeSenhas();
  let cpf = ''; // só dígitos, só na memória durante o login
  let lembrar = await loginAutomaticoLigado(); // chave Entrar sozinho quando a sessão cair
  // Senha recusada: "Esqueci minha senha" do Portal, no Safari (a senha nova nunca passa pelo app).
  // Vem do perfil deste login: no primeiro acesso o perfil ainda não foi gravado.
  acoes['recuperar-senha-portal'] = () => window.open(perfil === 'professor' ? URL_RECUPERAR_SENHA_PROFESSOR : URL_RECUPERAR_SENHA_ALUNO, '_blank', 'noopener');
  // Voltar na etapa 2 volta para a etapa 1, sem abandonar o login pela metade.
  acoes.voltar = async () => {
    if (indice === 0) return voltar();
    indice--;
    await apagar('sessao'); // refaz o Portal de verdade, com a senha que for digitada agora
    desenhar();
  };
  // Primeiro login começa do zero: sem isso, uma sessão do Portal que sobrou de um login abandonado
  // aceitaria qualquer senha (e o Safari ofereceria salvar a senha errada no Chaves).
  if (!relogin) await apagar('sessao');

  // Quem ainda não tem acesso ao eTICKET (ou não consegue entrar nele) segue só com o Portal, que continua
  // obrigatório. A etapa 1 já foi feita quando este botão aparece.
  let enviando = false; // um login em andamento não pode correr junto com o "Continuar sem"
  acoes['pular-eticket'] = async () => {
    if (enviando) return;
    const ok = await confirmar({
      titulo: 'Continuar sem o eTICKET?',
      texto: 'Você usa o Portal e o cardápio do RU normalmente. Saldo, QR de entrada e histórico ficam para quando conectar o eTICKET, o que dá para fazer depois em qualquer aba.',
      sim: 'Continuar sem o eTICKET',
    });
    // A folha pode ter ficado aberta enquanto o login terminava e o app já foi para a Início.
    if (!ok || enviando || !location.hash.startsWith('#/login')) return;
    cpf = '';
    await concluirSemEticket();
    await aplicarAparencia();
    ir('inicio', { substituir: true });
  };

  // Só na etapa do eTICKET do primeiro login (o Portal já entrou). No "Conectar" das abas, voltar basta.
  const podePular = () => !relogin && etapas[indice] === 'eticket';

  function indicador() {
    if (etapas.length < 2) return '';
    return html`<ol class="etapas" aria-label="Etapas do login">
      ${etapas.map((e, i) => html`<li class="${i < indice ? 'feita' : i === indice ? 'atual' : ''}" ${i === indice ? html`aria-current="step"` : ''}>
        <span class="num">${i < indice ? ic('check') : String(i + 1)}</span>${SISTEMAS[e].nome}</li>`)}
    </ol>`;
  }

  function desenhar() {
    const sistema = etapas[indice];
    const s = SISTEMAS[sistema];
    const segunda = indice > 0;
    montar(tela, html`
      <div class="pilha entra">
        ${cabecalho({ compartilhar: false, titulo: 'Entrar', sub: etapas.length > 1 ? `Etapa ${indice + 1} de ${etapas.length}` : s.nome, acoes: botaoRedondo('voltar', 'Voltar', 'voltar') })}
        ${indicador()}
        <section class="cartao etapa-login" data-sistema="${sistema}">
          <div class="etapa-topo">
            <span class="etapa-icone">${ic(s.icone)}</span>
            <div class="cresce">
              <div class="etapa-site">${s.site}</div>
              <h2>${s.nome}</h2>
            </div>
          </div>
          ${segunda ? faixa({ icone: 'info', titulo: 'Agora, a senha do eTICKET', texto: 'O eTICKET é outro sistema da Ufac. Normalmente é a mesma senha do Portal, mas pode ser diferente.' }) : html`<p class="apoio" style="margin:0">${s.texto}</p>`}
          <form class="pilha" id="form-${sistema}" method="post" action="/entrar/${sistema}" autocomplete="on" novalidate>
            <div class="campo" ${segunda ? html`hidden` : ''}>
              <label for="cpf">CPF</label>
              <input id="cpf" name="cpf" inputmode="numeric" enterkeyhint="next" autocomplete="off" placeholder="000.000.000-00" maxlength="14" value="${mascararCpf(cpf)}">
            </div>
            <div class="conta-chaves" ${cpf ? '' : html`data-vazio`}>
              <span class="apoio">Salvo no ${cofre.curto} como</span>
              <input id="conta" class="selo-conta" name="username" type="text" autocomplete="username" tabindex="-1" aria-label="Conta salva no ${cofre.nome}" value="${cpf ? `${cpfFormatado(cpf)} · ${s.rotuloChaves}` : ''}">
            </div>
            <div class="campo">
              <label for="senha">${s.campo}</label>
              <input id="senha" name="password" type="password" enterkeyhint="go" autocomplete="current-password" required>
            </div>
            <label class="item lembrar" style="cursor:pointer;padding:4px 0">
              <span class="cresce"><span class="titulo">Entrar sozinho quando a sessão cair</span>
                <span class="apoio sub">Guarda o CPF e a senha cifrados só neste celular, para o app entrar de novo sem pedir login.</span></span>
              <input type="checkbox" class="interruptor" role="switch" id="lembrar" aria-label="Entrar sozinho quando a sessão cair" ${lembrar ? html`checked` : ''}>
            </label>
            <div id="erro" aria-live="polite"></div>
            <button class="botao largo tocavel" id="entrar" type="submit">${s.botao}</button>
          </form>
        </section>
        ${notaRodape(etapas.length > 1
          ? `O ${cofre.nome} guarda cada senha com o nome do sistema. Com "Entrar sozinho" ligado, o MaisUfac também guarda, cifradas e só neste celular.`
          : `O ${cofre.nome} guarda a senha com o nome do sistema. Com "Entrar sozinho" ligado, o MaisUfac também guarda, cifrada e só neste celular.`)}
        ${podePular() ? html`<section class="cartao pular-eticket">
          <div class="forte">Ainda não tem acesso ao eTICKET?</div>
          <div class="apoio">Entre só com o Portal e conecte o eTICKET depois.</div>
          <button class="botao largo claro tocavel" style="margin-top:10px" data-acao="pular-eticket">Continuar sem o eTICKET</button>
        </section>` : ''}
        <button class="botao largo claro tocavel" data-acao="relatar">${ic('info')} Problemas para entrar? Relatar</button>
      </div>`);
    ligar(sistema);
    soltarVoltar?.();
    if (segunda) ligarVoltarNaEtapa2();
    if (segunda) tela.querySelector('#senha').focus();
  }

  /** Com o login em andamento, o voltar não faz nada (e continua ligado). */
  function ligarVoltarNaEtapa2() {
    soltarVoltar = ligarVoltar(() => (enviando ? ligarVoltarNaEtapa2() : acoes.voltar()));
  }

  function ligar(sistema) {
    const s = SISTEMAS[sistema];
    const campoCpf = tela.querySelector('#cpf');
    tela.querySelector('#lembrar').addEventListener('change', async (e) => {
      lembrar = e.target.checked;
      await definirLigado(lembrar); // desligar apaga na hora o que estava guardado
    });
    const conta = tela.querySelector('#conta');
    const caixaConta = tela.querySelector('.conta-chaves');
    const rotular = () => {
      conta.value = cpf.length === 11 ? `${cpfFormatado(cpf)} · ${s.rotuloChaves}` : '';
      caixaConta.toggleAttribute('data-vazio', !conta.value);
    };
    // Return no teclado do CPF passa para a senha, sem enviar o formulário pela metade.
    campoCpf.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      tela.querySelector('#senha').focus();
    });
    campoCpf.addEventListener('input', () => {
      cpf = soDigitos(campoCpf.value);
      campoCpf.value = mascararCpf(cpf);
      rotular();
    });
    // Quando o Chaves preenche o item escolhido, o CPF vem dentro do rótulo.
    // O item de OUTRO sistema ("… · eTICKET" na etapa do Portal) traz a senha dele: esvazia o campo da senha,
    // senão ela seria enviada ao sistema errado (issue #4).
    conta.addEventListener('input', () => {
      const d = soDigitos(conta.value);
      const outroSistema = conta.value.includes('·') && !conta.value.trim().endsWith(`· ${s.rotuloChaves}`);
      if (d.length === 11 && indice > 0 && d !== cpf) {
        // Etapa 2: o eTICKET tem de ser da mesma pessoa do Portal. Item do Chaves de outro CPF não troca nada.
        montar(tela.querySelector('#erro'), faixa({ icone: 'alerta', titulo: `Esse item do ${cofre.curto} é de outro CPF.`, texto: 'Escolha o item com o seu CPF e "eTICKET".', tipo: 'perigo' }));
        tela.querySelector('#senha').value = '';
      } else if (d.length === 11) {
        cpf = d;
        campoCpf.value = mascararCpf(cpf);
        if (outroSistema) {
          tela.querySelector('#senha').value = '';
          montar(tela.querySelector('#erro'), faixa({ icone: 'alerta', titulo: `O ${cofre.curto} preencheu a senha de outro sistema.`, texto: `Escolha o item "${cpfFormatado(cpf)} · ${s.rotuloChaves}" ou digite a ${s.campo[0].toLowerCase()}${s.campo.slice(1)}.`, tipo: 'perigo' }));
        }
      }
      rotular();
    });

    tela.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const senha = tela.querySelector('#senha');
      const botao = tela.querySelector('#entrar');
      const erro = tela.querySelector('#erro');
      montar(erro, '');
      if (cpf.length !== 11 || !senha.value) {
        montar(erro, faixa({ icone: 'alerta', titulo: cpf.length !== 11 ? 'Preencha o CPF (11 números).' : `Digite a ${s.campo[0].toLowerCase()}${s.campo.slice(1)}.`, tipo: 'perigo' }));
        return;
      }
      botao.disabled = true;
      botao.textContent = 'Entrando…';
      enviando = true;
      const ultima = indice === etapas.length - 1;
      try {
        await entrar(perfil, cpf, senha.value, { etapa: sistema === 'professor' ? 'portal' : sistema, concluir: ultima, lembrar });
        // Não limpar a senha antes de tirar o formulário da tela: o Safari usa isso para oferecer salvar.
        if (!ultima) {
          enviando = false;
          indice++;
          desenhar();
          return;
        }
        cpf = '';
        await aplicarAparencia();
        ir('inicio', { substituir: true });
      } catch (falha) {
        enviando = false;
        const texto = falha instanceof ErroLogin ? falha.message : falha instanceof SemConexao ? 'Sem conexão com a Ufac agora. Confira a internet e tente de novo.' : 'Não consegui entrar agora. Tente de novo em instantes.';
        if (!(falha instanceof ErroLogin) && !(falha instanceof SemConexao)) registrar('app', { erro: falha?.message ?? String(falha), onde: 'login', sistema });
        // Senha certa e mesmo assim não entra: o relato leva onde o login parou.
        montar(
          erro,
          falha instanceof ErroTrocarSenha
            ? faixa({ icone: 'cadeado', titulo: texto, texto: 'Sua senha está certa, mas venceu. Troque no site da Ufac e depois entre aqui com a senha nova.', acao: 'trocar-senha-portal', rotuloAcao: 'Abrir o site' })
            : falha instanceof ErroSenhaRecusada
              ? faixa({ icone: 'alerta', titulo: texto, texto: `Confira o CPF e use a senha do ${s.nome} (pode ser diferente da do eTICKET). Esqueceu? Crie uma nova no site da Ufac e entre aqui com ela.`, tipo: 'perigo', acao: 'recuperar-senha-portal', rotuloAcao: 'Recuperar a senha' })
            : podePular()
              ? faixa({ icone: 'alerta', titulo: texto, texto: 'Sem acesso ao eTICKET agora? Dá para entrar só com o Portal e conectar depois.', tipo: 'perigo', acao: 'pular-eticket', rotuloAcao: 'Continuar só com o Portal' })
              : faixa({ icone: 'alerta', titulo: texto, texto: 'Se a senha está certa e o erro continua, relate.', tipo: 'perigo', acao: 'relatar', rotuloAcao: 'Relatar' }),
        );
        botao.disabled = false;
        botao.textContent = s.botao;
      }
    });
  }

  desenhar();
}
