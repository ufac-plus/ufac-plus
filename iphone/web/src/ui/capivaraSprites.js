// Capivara em 8 bits, com as cores da logo (capivara caramelo de capelo branco e borla âmbar).
// Cada sprite é uma lista de linhas; cada letra é um pixel da PALETA e '.' é transparente.
// De perfil, olhando para a direita (o desenho espelha quando ela vira).

export const PALETA = {
  o: '#4A2A12', // contorno
  c: '#D18B2E', // caramelo do corpo
  s: '#A9661E', // sombra
  l: '#F1D4A0', // focinho claro
  n: '#7A4A2E', // nariz
  e: '#2A1A0E', // olho e boca
  w: '#FFFFFF', // capelo
  b: '#0B4FA8', // faixa do capelo (azul do app)
  a: '#F2A516', // borla e paraquedas (âmbar do app)
  r: '#E5484D', // coração
  g: '#8A94A6', // jetpack (metal)
  f: '#FF6A2B', // chama do jetpack
  k: '#C49A6C', // caixa de papelão
  h: '#8C6239', // fita e sombra da caixa
  d: '#9BD3FF', // cúpula do OVNI
  q: '#7BD69E', // luzes do OVNI
  z: '#9AA6BA', // zzz (trocado pela cor de texto secundário do tema)
};

const CAPELO = [
  '............wwwwwww.....',
  '..........wwwwwwwwwwwa..',
  '...........obbbbbbbo.a..',
  '.........ooocccccccooaa.',
];

// Linhas 4 e 5: pálpebra e olho. Variam com o humor.
const OLHOS = {
  sono: ['........osocccccsscccco.', '.........occcccceecccco.'], // olho meio fechado, como na logo
  aberto: ['........osocccccwecccco.', '.........occcccceecccco.'],
  fechado: ['........osoccccccccccco.', '.........occccccsscccco.'],
  feliz: ['........osoccccceecccco.', '.........o' + 'ccccc' + 'e' + 'cc' + 'e' + 'ccc' + 'o.'],
  tonta: ['........osocccccececcco.', '.........occcccccecccco.'],
  brava: ['........osocccccseeccco.', '.........occcccceecccco.'], // sobrancelha franzida
};

const ROSTO_E_CORPO = [
  '..oooooooocccccccccnnno.',
  '.occcccccccsccccccnnnno.',
  'occcccccccccsllllllnnno.',
  'o' + 'ccccccccccc' + 's' + 'lllllll' + 'e' + 'o..',
  'occcccccccccssllllloo...',
  'occcccccccccccsoooo.....',
  'osccccccccccccccso......',
  'ossccccccccccccsso......',
  '.osssccccccccsssso......',
];

const PERNAS = {
  parada: ['..oso.oso..oso.oso......', '..oso.oso..oso.oso......', '..ooo.ooo..ooo.ooo......'],
  passoA: ['.oso..oso.oso..oso......', '.oso..oso.oso..oso......', '.ooo..ooo.ooo..ooo......'],
  passoB: ['...oso.oso.oso.oso......', '...oso.oso.oso.oso......', '...ooo.ooo.ooo.ooo......'],
  penduradas: ['..oso..oso.oso.oso......', '..oso..oso.oso.oso......', '..ooo..ooo.ooo.ooo......'],
};

const VAZIA = '........................';

const capivara = (olhos, pernas, rosto = ROSTO_E_CORPO) => [...CAPELO, ...OLHOS[olhos], ...rosto, ...PERNAS[pernas]];

// Bocejo: a boca abre no focinho, com a língua aparecendo.
const BOCEJO = ROSTO_E_CORPO.map((linha, i) =>
  i === 3 ? 'o' + 'ccccccccccc' + 's' + 'llll' + 'eeee' + 'o..' : i === 4 ? 'occcccccccccssll' + 'erre' + 'o...' : linha);

// Em pé, nos dois pés de trás (para dançar): a mesma cabeça, o corpo na vertical.
const CABECA_EM_PE = [...CAPELO, ...OLHOS.feliz].map((linha) => linha.slice(7, 23));
const FOCINHO_EM_PE = [
  '.occcccccccnnno.',
  '.occccccccnnnno.',
  '.occccsllllnnno.',
  '.occcsllllllleo.',
  '.occcssllllloo..',
  '.occccccsoooo...',
];
const TRONCO = [
  '.occcccclllo....',
  '.occcccclllo....',
  '.osccccclllo....',
  '.osccccclllo....',
  '.osccccclllo....',
  '.ossccccllo.....',
  '..osssssso......',
];
// Pata da frente balançando: alta num passo, baixa no outro.
const comPata = (linhas, de) => linhas.map((l, i) => (i >= de && i < de + 3 ? l.slice(0, 12) + ['ooo.', 'cco.', 'ooo.'][i - de] : l));
const emPe = (pata, pernas) => [...CABECA_EM_PE, ...FOCINHO_EM_PE, ...comPata(TRONCO, pata), ...pernas];

// Deitada: o corpo encosta no chão e as pernas somem.
const deitada = (olhos) => [VAZIA, VAZIA, ...CAPELO, ...OLHOS[olhos], ...ROSTO_E_CORPO, '..ooooooooooooooo.......'];

export const SPRITES = {
  sentada: capivara('sono', 'parada'),
  piscando: capivara('fechado', 'parada'),
  andar1: capivara('sono', 'passoA'),
  andar2: capivara('sono', 'passoB'),
  dormindo: deitada('fechado'),
  assustada: capivara('aberto', 'parada'),
  feliz: capivara('feliz', 'parada'),
  tonta: capivara('tonta', 'parada'),
  arrastada: capivara('aberto', 'penduradas'),
  bocejo: capivara('fechado', 'parada', BOCEJO),
  brava: capivara('brava', 'parada'),
  danca1: emPe(1, ['..oso.oso.......', '..oso.ooo.......', '..ooo...........']),
  danca2: emPe(2, ['..oso.oso.......', '..ooo.oso.......', '......ooo.......']),
  // Caixa de papelão (o esconderijo de Metal Gear), com a fita e o buraco da alça.
  caixa: [
    'oooooooooooooooooooooooooooo',
    'okkkkkkkkkkkhhhhkkkkkkkkkkko',
    'okkkkkkkkkkkhhhhkkkkkkkkkkko',
    'oooooooooooooooooooooooooooo',
    'okkkkkkkkkkkkkkkkkkkkkkkkkho',
    'okkkkkkkkkkkkkkkkkkkkkkkkkho',
    'okkkkkkkkkkeeeeeekkkkkkkkkho',
    'okkkkkkkkkkeeeeeekkkkkkkkkho',
    'okkkkkkkkkkkkkkkkkkkkkkkkkho',
    'okkkkkkkkkkkkkkkkkkkkkkkkkho',
    'okkkkkkkkkkkkkkkkkkkkkkkkkho',
    'okkkkkkkkkkkkkkkkkkkkkkkkkho',
    'okkkkkkkkkkkkkkkkkkkkkkkkkho',
    'ohhhhhhhhhhhhhhhhhhhhhhhhhho',
    'oooooooooooooooooooooooooooo',
  ],
  ovni: [
    '..........oooooooo..........',
    '.........oddwdddddo.........',
    '........odwddddddddo........',
    '...oooooooooooooooooooooo...',
    '..oggggggggggggggggggggggo..',
    'o' + 'ggaggggqggggaaggggqggggagg' + 'o',
    '.oggggggggggggggggggggggggo.',
    '...oooooooooooooooooooooo...',
    '.........ooaaooaaoo.........',
  ],
  veia: ['.r...r.', 'rr...rr', '.......', '.......', '.......', 'rr...rr', '.r...r.'],
  nota: ['..aa.', '..a.a', '..a..', '..a..', 'aaa..', 'aaa..'],
  paraquedas: [
    '.......oooooooooo.......',
    '.....ooaawwaawwaaoo.....',
    '....oaaawwwaawwwaaao....',
    '...oaaaawwwaawwwaaaao...',
    '...oooooooooooooooooo...',
    '....o.....o..o.....o....',
    '.....o....o..o....o.....',
    '......o...o..o...o......',
    '.......o..o..o..o.......',
  ],
  // Jetpack nas costas: dois bocais, chama piscando entre dois quadros.
  jetpack1: ['.gggg.', 'gwgggg', 'gggggg', 'gggggg', 'gggggg', '.oooo.', '.a..a.', '.f..f.', '......'],
  jetpack2: ['.gggg.', 'gwgggg', 'gggggg', 'gggggg', 'gggggg', '.oooo.', '.a..a.', '.a..a.', '.f..f.'],
  coracao: ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
  estrela: ['..a..', '.aaa.', 'aaaaa', '.aaa.', '..a..'],
  exclamacao: ['aa', 'aa', 'aa', 'aa', '..', 'aa'],
  z: ['zzzz', '..z.', '.z..', 'zzzz'],
};
