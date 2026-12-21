// Em que sistema o app da web está rodando. É o único lugar que olha o userAgent: as telas usam estas funções.
// O app é um só para iPhone e Android; o nome do sistema só aparece nos textos em que o passo a passo muda.

export const ehIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const ehAndroid = () => /Android/i.test(navigator.userAgent);

/** Aberto pelo ícone (app instalado), e não numa aba do navegador. */
export const instalado = () => globalThis.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

/** Valor de `plataforma` nas métricas. 'android' é o do APK: a versão web no Android é contada à parte. */
export const plataformaDasMetricas = () => (ehAndroid() ? 'android-web' : 'iphone');

/** Onde os links de fora abrem: "no Safari" no iPhone, "no navegador" nos outros. */
export const noNavegador = () => (ehIphone() ? 'no Safari' : 'no navegador');

/** Quem guarda as senhas no sistema: "o Chaves do iCloud" no iPhone, "o gerenciador de senhas" nos outros. */
export const cofreDeSenhas = () => (ehIphone() ? { curto: 'Chaves', nome: 'Chaves do iCloud' } : { curto: 'gerenciador de senhas', nome: 'gerenciador de senhas' });

const NAVEGADORES = [
  ['Samsung Internet', /SamsungBrowser\/(\d+)/],
  ['Edge', /EdgA?\/(\d+)/],
  ['Opera', /OPR\/(\d+)/],
  ['Firefox', /Firefox\/(\d+)/],
  ['Chrome', /Chrome\/(\d+)/],
];

function navegador() {
  for (const [nome, padrao] of NAVEGADORES) {
    const versao = padrao.exec(navigator.userAgent)?.[1];
    if (versao) return `${nome} ${versao}`;
  }
  return 'navegador desconhecido';
}

/**
 * Versão do Android. O Chrome congela o userAgent em "Android 10; K" para todo mundo: a versão de verdade vem do
 * userAgentData. Sem ele, "Android 10; K" não quer dizer nada e vira "desconhecido".
 */
async function versaoDoAndroid() {
  try {
    const { platformVersion } = await navigator.userAgentData.getHighEntropyValues(['platformVersion']);
    if (platformVersion) return platformVersion.replace(/(\.0)+$/, '');
  } catch {
    /* navegador sem userAgentData: tenta o userAgent */
  }
  if (/Android 10; K\)/.test(navigator.userAgent)) return 'desconhecido';
  return /Android (\d+(?:\.\d+)*)/.exec(navigator.userAgent)?.[1] ?? 'desconhecido';
}

/** Aparelho para o relato: "(iPhone/PWA) · iOS 18.2 · instalado" ou "(Web/Android) · Android 15 · Chrome 143 · no navegador". */
export async function descreverAparelho() {
  const onde = instalado() ? 'instalado' : noNavegador();
  if (ehAndroid()) return `(Web/Android) · Android ${await versaoDoAndroid()} · ${navegador()} · ${onde}`;
  if (ehIphone()) {
    const ios = /OS (\d+[._]\d+)/.exec(navigator.userAgent)?.[1]?.replace('_', '.') ?? 'desconhecido';
    return `(iPhone/PWA) · iOS ${ios} · ${onde}`;
  }
  return `(Web) · ${navegador()} · ${onde}`;
}
