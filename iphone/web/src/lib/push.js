// Notificações (no lugar das Live Activities). O Worker recebe só a inscrição e os horários;
// o texto de cada aviso é montado no próprio iPhone pelo service worker.
import { ler } from './armazenamento.js';
import { WORKER_URL } from './config.js';
import { aulaValeNoDia } from './dominio/academico.js';
import { atividadesDaSemana, planejarAvisos } from './dominio/classroom.js';
import { dataISO } from './dominio/formatos.js';
import { REFEICOES } from './dominio/refeicoes.js';
import { semAulaPorFeriado } from './dominio/feriados.js';
import { aulasDoProfessor, semChamada } from './dominio/professor.js';

const SEMANA = 7 * 1440;
export const ANTECEDENCIA_MIN = 15;

export const suportaPush = () => typeof window !== 'undefined' && 'PushManager' in window && 'serviceWorker' in navigator && 'Notification' in window;
export const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export const PREFS_PADRAO = { tema: 'sistema', feriados: true, calendario: true, saldoBaixo: true, avisos: { aulas: false, refeicoes: [], classroom: false, monitoria: false } };
export async function lerPrefs() {
  const salvas = (await ler('prefs')) ?? {};
  // `avisos` se mistura por dentro: quem guardou as preferências antes de existir "monitoria" não fica sem ela.
  return { ...PREFS_PADRAO, ...salvas, avisos: { ...PREFS_PADRAO.avisos, ...(salvas.avisos ?? {}) } };
}

/** Minuto local da semana (domingo 00:00 = 0) para minuto UTC, arredondado para baixo de 5 em 5 (o Cron). */
export function paraMinutoUtc(diaSemana, minutoDoDia, fusoMin = new Date().getTimezoneOffset()) {
  const local = (diaSemana % 7) * 1440 + minutoDoDia;
  const utc = (((local + fusoMin) % SEMANA) + SEMANA) % SEMANA;
  return utc - (utc % 5);
}

/** A agenda que vai para o Worker: só horários, tipo e uma referência curta. */
export function montarAgenda({ prefs, aulas = [], atividades = [], agora = new Date(), fusoMin } = {}) {
  const semanais = [];
  if (prefs.avisos.aulas) {
    for (const a of aulas) {
      // Só aulas do período atual ou futuro (o fim do semestre para os avisos).
      if (a.valeAte && !aulaValeNoDia({ ...a, valeDe: null }, agora)) continue;
      const m = paraMinutoUtc(a.diaSemana, a.inicioMin - ANTECEDENCIA_MIN, fusoMin);
      semanais.push({ m, t: 'aula', r: `${a.diaSemana}-${a.inicioMin}` });
    }
  }
  for (const id of prefs.avisos.refeicoes) {
    const r = REFEICOES.find((x) => x.id === id);
    if (!r) continue;
    for (let dia = 1; dia <= 5; dia++) semanais.push({ m: paraMinutoUtc(dia, r.inicioMin - ANTECEDENCIA_MIN, fusoMin), t: 'refeicao', r: r.id });
  }
  const unicos = prefs.avisos.classroom
    ? planejarAvisos(atividades, agora).map((a) => ({ em: Math.floor(a.quando.getTime() / 60000), t: 'classroom', r: dataISO(a.quando) }))
    : [];
  // Feriados dos próximos 120 dias, como intervalos de minutos absolutos (UTC): o Worker não manda aviso de aula
  // nem de refeição neles (o Android também pula a refeição no feriado). Só datas públicas de feriado; nada da pessoa.
  const pausas = [];
  if (semanais.length) {
    for (let i = 0; i < 120 && pausas.length < 30; i++) {
      const dia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + i);
      if (!semAulaPorFeriado(dia)) continue;
      const de = Math.floor(dia.getTime() / 60000);
      pausas.push({ de, ate: Math.floor(new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1).getTime() / 60000) });
    }
  }
  // Aviso de edital novo de monitoria na Prograd: só um sim/não (o Worker confere o site da Ufac, sem dado seu).
  return { semanais, unicos, pausas, monitoria: Boolean(prefs.avisos?.monitoria) };
}

function chaveParaBytes(b64url) {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function inscricaoAtual(criar) {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub && criar) {
    const { chave } = await (await fetch(`${WORKER_URL}/push/chave`)).json();
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(chave) });
  }
  return sub;
}

/** Pede a permissão (precisa de um toque da pessoa) e inscreve. */
export async function ativarPush() {
  if (!suportaPush()) throw new Error('Este navegador não recebe notificações. No iPhone, instale o app na Tela de Início.');
  const permissao = await Notification.requestPermission();
  if (permissao !== 'granted') throw new Error('As notificações estão bloqueadas. Libere em Ajustes › Notificações › MaisUfac.');
  await inscricaoAtual(true);
  if (!(await sincronizarAgenda())) throw new Error('Não consegui ligar o aviso agora. Tente de novo.');
}

/**
 * Liga ou desliga um aviso pelo interruptor. Ligar passa sempre por ativarPush, mesmo com a permissão
 * já dada: o Sair cancela a inscrição (a permissão do iPhone continua) e o iOS às vezes a descarta.
 */
export const aplicarAviso = (ligado) => (ligado ? ativarPush() : sincronizarAgenda());

/** Manda a agenda atual ao Worker. Roda ao abrir o app e sempre que horários ou Classroom mudam. */
export async function sincronizarAgenda() {
  if (!suportaPush() || Notification.permission !== 'granted') return false;
  const sub = await inscricaoAtual(false);
  if (!sub) return false;
  const prefs = await lerPrefs();
  const perfil = await ler('perfil');
  const aulas = perfil === 'professor'
    ? aulasDoProfessor((await ler('professor'))?.turmas ?? [])
    : (await ler('horarios'))?.aulas ?? [];
  const atividades = (await ler('classroom'))?.atividades ?? [];
  const agenda = montarAgenda({ prefs, aulas, atividades });
  // Sem nenhum aviso ligado, a inscrição sai do Worker (a política de privacidade promete isso).
  if (!agenda.semanais.length && !agenda.unicos.length && !prefs.avisos.classroom && !agenda.monitoria) {
    await fetch(`${WORKER_URL}/push/cancelar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => {});
    return true;
  }
  const resposta = await fetch(`${WORKER_URL}/push/inscrever`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inscricao: sub.toJSON(), agenda }),
  });
  return resposta.ok;
}

export async function cancelarPush(sub) {
  await fetch(`${WORKER_URL}/push/cancelar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/** Selo com número no ícone: atividades do Classroom pendentes e chamadas atrasadas. */
export async function atualizarSelo() {
  if (!('setAppBadge' in navigator)) return;
  const agora = new Date();
  const atividades = atividadesDaSemana((await ler('classroom'))?.atividades ?? [], agora).length;
  const chamadas = ((await ler('professor'))?.turmas ?? []).reduce((n, t) => n + semChamada(t, agora).length, 0);
  const total = atividades + chamadas;
  try {
    if (total > 0) await navigator.setAppBadge(total);
    else await navigator.clearAppBadge();
  } catch {
    /* sem permissão de notificação, o iPhone ignora o selo */
  }
}
