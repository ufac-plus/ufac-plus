// Folha de quadros da capivara 16-bit (capivara.png) e os enfeites em pixel art.
// Quadro i da linha r: x = i * CELULA, y = r * CELULA. Ela olha para a direita.
export const CELULA = 56;
export const MEIO = 28; // coluna do meio do quadro
export const PES = 52; // linha do chão dentro do quadro
export const LARGURA_QUADRO = 75; // px de tela

// Tabela única das animações. Para trocar uma, basta mudar a linha, os quadros ou a velocidade.
//   quadros: ordem em que aparecem; fps: velocidade, repetindo
//   tempos: em vez de fps, os segundos de cada quadro, sem repetir (para no último)
//   cabeca: topo da cabeça no quadro, onde ficam coração, estrelas, z e "!"
//   recorte: [x, y, largura, altura] da parte com desenho, para as que aparecem às centenas
export const ANIMACOES = {
  parada: { linha: 0, quadros: [0, 1, 2, 3], fps: 4, cabeca: [34, 19] },
  andando: { linha: 1, quadros: [0, 1, 2, 3, 4, 5], fps: 8, cabeca: [34, 19] },
  feliz: { linha: 2, quadros: [0, 1, 2, 3], fps: 6, cabeca: [34, 15] },
  bocejo: { linha: 3, quadros: [1, 0, 1], tempos: [0.3, 1, 0.5], cabeca: [31, 16] },
  dormindo: { linha: 4, quadros: [0, 1], fps: 1, cabeca: [36, 31] },
  brava: { linha: 5, quadros: [0], fps: 1, cabeca: [34, 21] },
  tonta: { linha: 6, quadros: [0, 1, 2, 1], fps: 5, cabeca: [31, 17] },
  danca: { linha: 7, quadros: [0, 1, 2, 3], fps: 5, cabeca: [29, 15] },
  caixa: { linha: 8, quadros: [0, 1, 2, 3, 4], tempos: [0.4, 0.4, 0.3, 1.7, 0.9], cabeca: [28, 22] },
  assustada: { linha: 9, quadros: [0], fps: 1, cabeca: [38, 19] },
  abduzida: { linha: 9, quadros: [0, 1, 2, 3], fps: 5, cabeca: [38, 19] },
  disco: { linha: 10, quadros: [0, 1], fps: 4 },
  mortal: { linha: 11, quadros: [0, 1, 2, 3], tempos: [0.12, 0.16, 0.22, 0.24], cabeca: [28, 12] },
  fimDoMortal: { linha: 11, quadros: [4, 5], tempos: [0.15, 0.6], cabeca: [28, 9] },
  voando: { linha: 12, quadros: [0, 1], fps: 4, cabeca: [34, 10] },
  arrastada: { linha: 13, quadros: [0, 1], fps: 4, cabeca: [27, 7] },
  paraquedas: { linha: 13, quadros: [0, 1], fps: 2, cabeca: [27, 7] },
  pouso: { linha: 14, quadros: [0], fps: 1, cabeca: [34, 23] },
  paraquedasObjeto: { linha: 15, quadros: [0], fps: 1 },
  // Secretas (a cena de cada uma fica em comportamento.js)
  agachada: { linha: 16, quadros: [0, 1], fps: 8, cabeca: [34, 22] },
  nyan: { linha: 16, quadros: [2, 3], fps: 8, cabeca: [34, 10] },
  arco1: { linha: 16, quadros: [4], fps: 1, recorte: [24, 24, 8, 18] },
  arco2: { linha: 16, quadros: [5], fps: 1, recorte: [24, 24, 8, 18] },
  arco3: { linha: 16, quadros: [6], fps: 1, recorte: [24, 24, 8, 18] },
  estrelaNyan: { linha: 19, quadros: [1, 2, 3, 4, 5, 6], fps: 6, recorte: [18, 22, 21, 21] },
  baralho: { linha: 17, quadros: [0, 0, 1, 2, 2, 2, 3, 4, 4, 4, 5, 6, 6, 6, 7], fps: 4, cabeca: [26, 6] },
  comecome: { linha: 18, quadros: [0, 1, 2, 3], fps: 10, cabeca: [34, 10] },
  paciencia: { linha: 19, quadros: [0], fps: 1, recorte: [5, 12, 45, 40] },
  clone1: { linha: 20, quadros: [0, 1, 2, 3, 4, 5], fps: 8 },
  clone2: { linha: 21, quadros: [0, 1, 2, 3, 4, 5], fps: 8 },
  clone3: { linha: 22, quadros: [0, 1, 2, 3, 4, 5], fps: 8 },
  clone4: { linha: 23, quadros: [0, 1, 2, 3, 4, 5], fps: 8 },
  clone5: { linha: 24, quadros: [0, 1, 2, 3, 4, 5], fps: 8 },
  cima: { linha: 25, quadros: [0], fps: 1 },
  baixo: { linha: 25, quadros: [1], fps: 1 },
  esquerda: { linha: 25, quadros: [2], fps: 1 },
  direita: { linha: 25, quadros: [3], fps: 1 },
  bolinha: { linha: 25, quadros: [4], fps: 1 },
  bolinhaGrande: { linha: 25, quadros: [5], fps: 1 },
};

// Luzinhas dos dois lados dela quando está feliz: distância do meio, altura acima das patas e atraso.
export const LUZES = [[-40, 40, 0], [40, 34, 0.22], [-34, 14, 0.44], [36, 10, 0.12], [-46, 26, 0.32], [47, 22, 0.52]];
export const BOCEJO = ['letraU', 'letraA', 'letraA', 'letraH'];

// O nome sobe um pouco quando algo aparece logo acima da cabeça dela.
export const NOME_SOBE = { tonta: 12, brava: 10, acordando: 14, ovni: 14, caixa: 14, dormindo: 0 };

export const PARAQUEDAS_ACIMA = 29; // o paraquedas fica 29 px acima do quadro dela
export const DISCO_BASE = 38; // linha da base do disco no quadro dele

export function quadroDe(nome, t) {
  const a = ANIMACOES[nome];
  if (!a.tempos) return a.quadros[Math.floor(t * a.fps) % a.quadros.length];
  let i = 0;
  while (i < a.quadros.length - 1 && t >= a.tempos[i]) t -= a.tempos[i++];
  return a.quadros[i];
}

export const PALETA = {
  o: '#3a1a14', r: '#e5484d', p: '#ff9a9d', a: '#f2a516', y: '#ffe08a', w: '#ffffff',
  g: '#9aa9c4', d: '#64739a', m: '#1f2a4a', f: '#ff6a2b', z: '#536074',
};
export const ENFEITES = {
  coracao: ['..oo...oo..', '.orro.orro.', 'orprrorrrro', 'orrrrrrrrro', 'orrrrrrrrro', '.orrrrrrro.', '..orrrrro..', '...orrro...', '....oro....', '.....o.....'],
  estrela: ['...o...', '..oyo..', 'ooyyyoo', 'oyyaayo', '.oyayo.', '.oyoyo.', '.oo.oo.'],
  nota: ['..oooooo', '..omaaao', '..oaoooo', '..oao...', 'oooao...', 'oaaao...', 'oaaao...', '.ooo....'],
  exclamacao: ['.oooo.', 'orrrro', 'orrrro', 'orrrro', '.orro.', '.orro.', '..oo..', '.orro.', '.orro.', '..oo..'],
  veia: ['..r...r..', '..r...r..', 'rrr...rrr', '.........', '.........', '.........', 'rrr...rrr', '..r...r..', '..r...r..'],
  brilho1: ['..o..', '.oyo.', 'oywyo', '.oyo.', '..o..'],
  brilho2: ['....o....', '...oyo...', '...oyo...', '.ooywyoo.', 'oyywwwyyo', '.ooywyoo.', '...oyo...', '...oyo...', '....o....'],
  letraU: ['ooo.ooo', 'owo.owo', 'owo.owo', 'owo.owo', 'owo.owo', 'owo.owo', 'owooowo', 'oowwwoo', '.ooooo.'],
  letraA: ['.ooooo.', 'oowwwoo', 'owooowo', 'owooowo', 'owwwwwo', 'owooowo', 'owo.owo', 'owo.owo', 'ooo.ooo'],
  letraH: ['ooo.ooo', 'owo.owo', 'owo.owo', 'owooowo', 'owwwwwo', 'owooowo', 'owo.owo', 'owo.owo', 'ooo.ooo'],
  z: ['zzzzz', '...z.', '..z..', '.z...', 'zzzzz'],
  jetpack: ['...mmmmm...', '..mwggggm..', '.mwgggggdm.', '.mwgggggdm.', '.mrrrrrrrm.', '.mwgggggdm.', '.mggggggdm.', '.mggggggdm.', '..mdddddm..', '...mmmmm...'],
  chama1: ['...fyyyf...', '...fywyf...', '....fyf....', '....fyf....', '.....f.....'],
  chama2: ['...fyyyf...', '....fyf....', '.....f.....', '...........', '...........'],
};
