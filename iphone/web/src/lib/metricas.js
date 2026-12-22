// Métricas anônimas de uso (issue #25, decisão de Arthur e Matheus em 03/12/2026). Mesmas regras do Android.
// Só dois avisos, ao sair do app: 'login' uma vez por conta e 'dia' uma vez por dia.
// Levam plataforma, versão, perfil, curso, período, as áreas usadas no dia (sim ou não) e um número aleatório
// deste aparelho, para contar pessoas sem contar duas vezes a mesma. Ele não tem ligação nenhuma com o CPF
// (antes era tirado do CPF, e dava para voltar ao CPF testando todos): sorteado aqui, some no "Sair".
// O Worker assina o token por dimensão com chave secreta e soma contadores (worker/src/metricas.js).
import { WORKER_URL } from './config.js';

/** Mesma lista do Worker; outra área é ignorada. */
export const AREAS = new Set(['inicio', 'horarios', 'notas', 'biblioteca', 'ru', 'qr', 'recarga', 'historico', 'relatorios', 'classroom', 'editais', 'mapa', 'turmas']);

const LOGIN = 'metricas_login_enviado';
const DIA_ENVIADO = 'metricas_dia_enviado';
const AREAS_DO_DIA = 'metricas_areas';
const CONTA = 'metricas_aparelho';
// O código antigo, tirado do CPF: apagado ao abrir esta versão (mesmo com as estatísticas desligadas) e nunca mais enviado.
const CONTA_DO_CPF = 'metricas_conta_token';
// A escolha mora aqui (localStorage), fora do IndexedDB que o "Sair" apaga: quem desligou continua desligado.
const DESLIGADO = 'metricas_desligado';
const AVISO_VISTO = 'metricas_aviso_visto';

const TOKEN_VALIDO = /^[0-9a-f]{64}$/;

const texto = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Número aleatório de 256 bits, em hex (o mesmo formato que o Worker já aceita). */
export function sortearConta() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function montarAviso(tipo, { versao, perfil, curso, periodo, conta, loginJaContado } = {}, areas = new Set()) {
  const aviso = { tipo, plataforma: 'iphone', versao, perfil };
  if (texto(curso)) aviso.curso = texto(curso);
  if (texto(String(periodo ?? ''))) aviso.periodo = texto(String(periodo));
  if (typeof conta === 'string' && TOKEN_VALIDO.test(conta)) {
    aviso.conta = conta;
    if (loginJaContado === true) aviso.loginJaContado = true;
  }
  if (tipo === 'dia') aviso.areas = [...areas].sort();
  return aviso;
}

const diaLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** `guarda`: { ler(k), gravar(k, v) } síncrono; gravar null apaga. `enviar(aviso)` → true se o Worker aceitou. */
export function criarMetricas({ guarda, enviar, agora = () => new Date(), sortear = sortearConta }) {
  const hoje = () => diaLocal(agora());
  if (guarda.ler(CONTA_DO_CPF) !== null) guarda.gravar(CONTA_DO_CPF, null);
  let enviando = null;

  function areasDeHoje() {
    const [dia, lista] = (guarda.ler(AREAS_DO_DIA) ?? '').split('|');
    return dia === hoje() && lista ? new Set(lista.split(',')) : new Set();
  }

  async function tentar(aviso) {
    try {
      return await enviar(aviso);
    } catch {
      return false; // sem rede: tenta na próxima saída
    }
  }

  function escolher(compartilhar) {
    guarda.gravar(DESLIGADO, compartilhar ? null : '1');
    guarda.gravar(AVISO_VISTO, '1');
    if (!compartilhar) guarda.gravar(AREAS_DO_DIA, null);
  }

  /** O número deste aparelho; sorteia na primeira vez (e depois de cada "Sair"). */
  function contaDoAparelho() {
    let conta = guarda.ler(CONTA);
    if (!conta || !TOKEN_VALIDO.test(conta)) {
      conta = sortear();
      guarda.gravar(CONTA, conta);
    }
    return conta;
  }

  function limparConta() {
    guarda.gravar(CONTA, null);
    guarda.gravar(CONTA_DO_CPF, null);
    guarda.gravar(LOGIN, null);
    guarda.gravar(DIA_ENVIADO, null);
    guarda.gravar(AREAS_DO_DIA, null);
  }

  async function enviarSaida(dados) {
    if (!guarda.ler(DESLIGADO) === false || !guarda.ler(AVISO_VISTO)) return;
    const conta = contaDoAparelho();
    const statusLogin = guarda.ler(LOGIN);
    if (!statusLogin) {
      if (!(await tentar(montarAviso('login', { ...dados, conta })))) return;
      guarda.gravar(LOGIN, '2');
    }
    const dia = hoje();
    if (guarda.ler(DIA_ENVIADO) === dia) return;
    const loginJaContado = guarda.ler(LOGIN) === '1'; // login mandado por versão antiga, sem conta
    if (await tentar(montarAviso('dia', { ...dados, conta, loginJaContado }, areasDeHoje()))) {
      guarda.gravar(DIA_ENVIADO, dia);
      if (loginJaContado) guarda.gravar(LOGIN, '2');
    }
  }

  return {
    /** Chave "Compartilhar estatísticas anônimas de uso" das Configurações. Vem ligada. */
    get ligado() {
      return !guarda.ler(DESLIGADO);
    },

    /** A pessoa ainda não respondeu ao aviso da Início (nem mexeu na chave): até lá nada é enviado. */
    get avisoPendente() {
      return !guarda.ler(AVISO_VISTO);
    },

    /** Resposta ao aviso da Início ("Entendi" ou "Desligar") ou à chave das Configurações. */
    escolher,

    /** Na 1.9 a chave morava nas preferências (IndexedDB): quem desligou lá continua desligado. */
    trazerEscolhaAntiga(valor) {
      if (valor === false && !guarda.ler(AVISO_VISTO)) escolher(false);
    },

    limparConta,

    usouArea(area) {
      if (!this.ligado || !AREAS.has(area)) return;
      const areas = areasDeHoje();
      if (areas.has(area)) return;
      areas.add(area);
      guarda.gravar(AREAS_DO_DIA, `${hoje()}|${[...areas].join(',')}`);
    },

    async aoSairDoApp(dados) {
      if (!this.ligado || this.avisoPendente) return;
      if (!enviando) {
        enviando = enviarSaida(dados).finally(() => {
          enviando = null;
        });
      }
      return enviando;
    },
  };
}

// No app: localStorage (fora do IndexedDB que o "Sair" apaga, para a mesma instalação não contar duas vezes).
const guardaLocal = {
  ler: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  gravar: (k, v) => {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* modo privado: fica sem guardar */
    }
  },
};

/** Só o aviso: sem cookie, sem X-Sessao. keepalive deixa o pedido terminar mesmo com o app indo para o fundo. */
async function enviarAoWorker(aviso) {
  const r = await fetch(`${WORKER_URL}/metricas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(aviso),
    credentials: 'omit',
    keepalive: true,
  });
  return r.ok;
}

export const metricas = criarMetricas({ guarda: guardaLocal, enviar: enviarAoWorker });
