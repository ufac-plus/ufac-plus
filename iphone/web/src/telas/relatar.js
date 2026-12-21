// Relatar um problema ou sugerir uma função: a pessoa descreve, vê o que vai junto e escolhe por onde mandar.
// Nada sai sem ela enviar. Rota: "relatar/<origem>" (problema) ou "relatar/ideia/<origem>" (sugestão).
import { abrirEmail, abrirWhatsapp, canais, compartilhar, lerParametroRelato, montarRelato, textoTecnico } from '../lib/relato.js';
import { avisar, botaoRedondo, cabecalho, faixa, html, ic, marcarSegmento, montar, segmentos } from '../ui/componentes.js';

const TEXTOS = {
  problema: {
    titulo: 'Relatar um problema',
    pergunta: 'O que aconteceu?',
    exemplo: 'Ex.: toquei em Entrar no Portal, a senha está certa e voltou para a mesma tela.',
    dica: 'Não escreva sua senha aqui. Se puder, diga o que você tocou e o que apareceu.',
    junto: 'Versão do app, do sistema e os últimos erros. Sem nome, CPF, matrícula, notas, saldo ou senha: números longos viram #.',
  },
  ideia: {
    titulo: 'Sugerir uma função',
    pergunta: 'Que função você quer no app?',
    exemplo: 'Ex.: avisar quando sair uma nota nova.',
    dica: 'Conte como você usaria. Não escreva senha, CPF nem matrícula.',
    junto: 'Só a versão do app e do sistema.',
  },
};

export default async function relatar(tela, { voltar, parametro, acoes }) {
  const { tipo: inicial, origem } = lerParametroRelato(parametro || '');
  const tecnico = await textoTecnico(origem);
  const { email, whatsapp, compartilhar: podeCompartilhar } = canais();
  let tipo = inicial;

  const desenhar = () => {
    const t = TEXTOS[tipo];
    const escrito = tela.querySelector('#descricao')?.value ?? '';
    const junto = tipo === 'ideia' ? tecnico.split('\n')[0] : tecnico;
    montar(tela, html`<div class="pilha entra">
      ${cabecalho({ titulo: t.titulo, sub: 'Vai direto para quem faz o app', acoes: botaoRedondo('voltar', 'Voltar', 'voltar') })}
      ${segmentos([{ id: 'ideia', nome: 'Sugerir função' }, { id: 'problema', nome: 'Relatar problema' }], tipo, 'tipo', 'O que você quer mandar')}
      <section class="cartao">
        <div class="campo">
          <label for="descricao">${t.pergunta}</label>
          <textarea id="descricao" class="caixa-texto" rows="5" placeholder="${t.exemplo}"></textarea>
        </div>
        <div class="apoio" style="margin-top:10px">${t.dica}</div>
      </section>
      <section class="cartao">
        <details>
          <summary class="forte tocavel">O que vai junto (toque para ver)</summary>
          <div class="apoio" style="margin:8px 0">${t.junto}</div>
          <pre class="registro-tecnico">${junto}</pre>
        </details>
      </section>
      ${!email && !whatsapp && !podeCompartilhar ? faixa({ icone: 'alerta', titulo: 'Este celular não oferece um jeito de enviar daqui.', texto: 'Use "Copiar" e cole numa conversa com quem te passou o app.' }) : ''}
      ${whatsapp ? html`<button class="botao largo tocavel" data-acao="whatsapp">${ic('celular')} Enviar pelo WhatsApp</button>` : ''}
      ${email ? html`<button class="botao largo ${whatsapp ? 'claro' : ''} tocavel" data-acao="email">${ic('envelope')} Enviar por e-mail</button>` : ''}
      ${podeCompartilhar ? html`<button class="botao largo claro tocavel" data-acao="compartilhar">${ic('compartilhar')} Enviar por outro app</button>` : ''}
      <button class="botao largo claro tocavel" data-acao="copiar">${ic('copiar')} Copiar o texto</button>
    </div>`);
    tela.querySelector('#descricao').value = escrito; // trocar o tipo não apaga o que já foi escrito
  };
  desenhar();

  const texto = () => montarRelato(tela.querySelector('#descricao').value, tecnico, tipo);
  acoes.voltar = voltar;
  acoes.tipo = (el) => {
    if (el.dataset.valor === tipo) return;
    marcarSegmento(el);
    tipo = el.dataset.valor;
    desenhar();
  };
  acoes.whatsapp = () => abrirWhatsapp(texto());
  acoes.email = () => abrirEmail(texto(), tipo);
  acoes.compartilhar = () => compartilhar(texto());
  acoes.copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto());
      avisar('Texto copiado. Cole num e-mail para MaisUfacApp@gmail.com.');
    } catch {
      avisar('Não consegui copiar. Tente "Enviar por outro app".');
    }
  };
}
