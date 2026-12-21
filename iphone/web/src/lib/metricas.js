// Métricas anônimas de uso (issue #25, decisão de Arthur e Matheus em 03/12/2026). Mesmas regras do Android.
// Só dois avisos, ao sair do app: 'login' uma vez por conta e 'dia' uma vez por dia.
// Levam plataforma, versão, perfil, curso, período, as áreas usadas no dia (sim ou não) e um token
// irreversível derivado localmente do CPF (PBKDF2-HMAC-SHA256) para evitar contagem duplicada por
// reinstalação ou múltiplos aparelhos, sem nunca enviar CPF, nome ou matrícula.
// O Worker assina o token por dimensão com chave secreta e soma contadores (worker/src/metricas.js).
import { WORKER_URL } from './config.js';
import { cpfSalvo } from './credenciais.js';

/** Mesma lista do Worker; outra área é ignorada. */
export const AREAS = new Set(['inicio', 'horarios', 'notas', 'biblioteca', 'ru', 'qr', 'recarga', 'historico', 'relatorios', 'classroom', 'editais', 'mapa', 'turmas']);

const LOGIN = 'metricas_login_enviado';
const DIA_ENVIADO = 'metricas_dia_enviado';
const AREAS_DO_DIA = 'metricas_areas';
const CONTA = 'metricas_conta_token';
// A escolha mora aqui (localStorage), fora do IndexedDB que o "Sair" apaga: quem desligou continua desligado.
const DESLIGADO = 'metricas_desligado';
const AVISO_VISTO = 'metricas_aviso_visto';

const SAL_CONTA = 'maisufac:metricas:conta:v1';
const ITERACOES_PBKDF2 = 100_000;
const TOKEN_VALIDO = /^[0-9a-f]{64}$/;

const texto = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Deriva localmente um token hex de 64 caracteres a partir dos 11 dígitos do CPF (PBKDF2-HMAC-SHA256). */
export async function derivarTokenConta(cpf) {
  const digitos = String(cpf ?? '').replace(/\D/g, '');
  if (digitos.length !== 11 || !globalThis.crypto?.subtle) return null;
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey('raw', enc.encode(digitos), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(SAL_CONTA), iterations: ITERACOES_PBKDF2 },
    chave,
    256,
  );
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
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
export function criarMetricas({ guarda, enviar, agora = () => new Date(), lerCpfSalvo = async () => null }) {
  const hoje = () => diaLocal(agora());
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

  async function registrarConta(cpf) {
    const token = await derivarTokenConta(cpf).catch(() => null);
    if (!token) return null;
    const anterior = guarda.ler(CONTA);
    if (anterior && anterior !== token) {
      guarda.gravar(LOGIN, null);
      guarda.gravar(DIA_ENVIADO, null);
      guarda.gravar(AREAS_DO_DIA, null);
    }
    guarda.gravar(CONTA, token);
    return token;
  }

  function limparConta() {
    guarda.gravar(CONTA, null);
    guarda.gravar(LOGIN, null);
    guarda.gravar(DIA_ENVIADO, null);
    guarda.gravar(AREAS_DO_DIA, null);
  }

  async function enviarSaida(dados) {
    if (!guarda.ler(DESLIGADO) === false || !guarda.ler(AVISO_VISTO)) return;
    let conta = guarda.ler(CONTA);
    if (!conta) {
      const cpf = await lerCpfSalvo().catch(() => null);
      if (cpf) conta = await registrarConta(cpf);
    }
    const statusLogin = guarda.ler(LOGIN);
    if (!statusLogin) {
      if (!(await tentar(montarAviso('login', { ...dados, conta })))) return;
      guarda.gravar(LOGIN, conta ? '2' : '1');
    }
    const dia = hoje();
    if (guarda.ler(DIA_ENVIADO) === dia) return;
    const loginJaContado = Boolean(conta && guarda.ler(LOGIN) === '1');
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

    registrarConta,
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

export const metricas = criarMetricas({ guarda: guardaLocal, enviar: enviarAoWorker, lerCpfSalvo: cpfSalvo });
