// Capivara mascote da Início (issue #58): estados, física e poses, sem tela. A base é a capivara do Matheus para o web app
// (iphone/web/src/lib/capivara.js); a versão 16-bit e os ajustes vieram da demo (demo-capivara/).
// Coordenadas em px da tela da Início: x é o meio da capivara e y é onde ficam as patas. O poleiro é a borda de cima
// do cartão de identificação; ela anda entre poleiro.min e poleiro.max.
import 'dart:math';

const _gravidade = 1800.0; // px/s²
const _quedaParaquedas = 70.0; // px/s
const _andar = 22.0; // px/s
const _sono = 30.0; // s sem ninguém mexer até dormir
const _chanceAndar = 0.12; // por segundo
const _chanceTruque = 0.06; // por segundo: uma graça a cada ~15 s parada
const _chanceVirar = 0.15; // por segundo
const _chanceAcordar = 0.02; // por segundo, depois de dormir um tempo
const _velocidadeMax = 2500.0; // px/s
const _parede = 28.0; // distância mínima da beira da tela
const _teto = 40.0;
const _alturaParaquedas = 70.0; // abre se estiver caindo mais alto que isso acima do poleiro
const _tontura = 3.0; // s
const _toquesParaTonta = 4; // em 1,5 s
const _viradasParaTonta = 4;
const _velocidadeVirada = 300.0; // px/s
const _irritacaoBrava = 8.0;
const _irritacaoToque = 1.0;
const _irritacaoSacudida = 2.5;
const _brava = 4.0; // s
const _puloMortal = 560.0; // px/s
const _impulsoMortal = 0.12; // s agachada antes de pular
const _jetpackSubida = 220.0; // px/s
const jetpackIgnicao = 0.4; // s com o motor engasgando
const duracaoCapivara = {
  'feliz': 1.33,
  'acordando': 0.9,
  'caixa': 3.7,
  'danca': 3.2,
  'bocejo': 1.8,
  'baralho': 3.75,
  'nyan': 6.0,
  'paciencia': 5.0,
};
const discoDesce = 1.2; // s
const _discoFora = -10.0; // y do disco antes de aparecer

// Modos em que ela não está apoiada no cartão.
const _noAr = {'arrastada', 'voando', 'paraquedas', 'jetpack', 'abduzida'};

/// As secretas, que saem de cima do cartão: quem diz o que aparece na tela é [cenaCapivara].
const secretasCapivara = ['nyan', 'comecome', 'paciencia', 'setas'];
// Modos em que o toque não faz nada (o disco chegando, o mortal no meio).
const _surda = {..._noAr, ...secretasCapivara, 'ovni', 'mortal'};

/// O que ela faz sozinha, com o peso do sorteio (as secretas são as mais raras).
const truquesCapivara = [
  ('caixa', 6), ('danca', 6), ('coracao', 6), ('bocejo', 6), ('baralho', 6), ('mortal', 4), ('ovni', 2), //
  ('nyan', 1), ('comecome', 1), ('paciencia', 1), ('setas', 1),
];

typedef Sorte = double Function();

String escolherTruque([Sorte? sorte]) {
  final total = truquesCapivara.fold(0, (s, t) => s + t.$2);
  var r = (sorte ?? Random().nextDouble)() * total;
  for (final (nome, peso) in truquesCapivara) {
    if (r < peso) return nome;
    r -= peso;
  }
  return truquesCapivara.first.$1;
}

class Poleiro {
  const Poleiro({required this.x, required this.y, required this.min, required this.max});
  final double x, y, min, max;
}

class Ovni {
  Ovni({required this.x, required this.y});
  double x, y, vx = 0;
  bool sumiu = false;
}

/// Onde o dedo pegou nela e o último ponto usado para medir a velocidade.
class _Pegada {
  _Pegada(this.dx, this.dy, this.x, this.y);
  final double dx, dy;
  double x, y, t = 0;
}

class Capivara {
  Capivara({required this.poleiro, required this.largura, this.calma = false}) : x = poleiro.x, y = poleiro.y;

  String modo = 'parada';
  double t = 0, relogio = 0, ocioso = 0;
  double x, y, vx = 0, vy = 0;
  int dir = 1;
  Poleiro poleiro;
  double largura;
  bool calma;
  double? alvoX;
  _Pegada? _pegada;
  int viradas = 0;
  double _sentido = 0;
  List<double> toques = [];
  double tontura = 0, irritacao = 0, brava = 0;
  Ovni? ovni;

  /// Acabou de dar um mortal: levanta os braços depois de pousar.
  bool comemora = false;

  /// O "feliz" com coração.
  bool coracao = false;

  void mudar(String novo) {
    modo = novo;
    t = 0;
  }

  bool get noAr => _noAr.contains(modo);

  bool get emCena => secretasCapivara.contains(modo);

  /// Não está ali para ser tocada: o OVNI já levou, ou está numa cena secreta.
  bool get sumida => emCena || modo == 'abduzida' && (ovni?.sumiu ?? false);
}

double _limitar(double v, double a, double b) => max(a, min(b, v));

// Com a página rolada, o cartão sai por cima da tela e o teto sobe junto.
double _tetoDe(Capivara c) => min(_teto, c.poleiro.y - 100);

double _discoAlto(Capivara c) => max(34, c.poleiro.y - 90);

// Volta para cima do cartão antes de começar uma animação de chão.
void _apoiar(Capivara c) {
  c.x = _limitar(c.x, c.poleiro.min, c.poleiro.max);
  c.y = c.poleiro.y;
  c.vx = 0;
  c.vy = 0;
  c.ovni = null;
  c.comemora = false;
}

// Pulo no próprio lugar. Devolve true quando está no chão.
bool _pular(Capivara c, double dt) {
  if (c.y >= c.poleiro.y && c.vy >= 0) return true;
  c.vy += _gravidade * dt;
  c.y += c.vy * dt;
  if (c.y < c.poleiro.y) return false;
  c.y = c.poleiro.y;
  c.vy = 0;
  return true;
}

void _pousar(Capivara c, {bool comemora = false}) {
  _apoiar(c);
  c.comemora = comemora;
  c.mudar('pousando');
}

/// Começa uma animação agora (no sorteio ou no toque).
Capivara fazerTruque(Capivara c, String nome) {
  _apoiar(c);
  c.tontura = 0;
  switch (nome) {
    case 'coracao' || 'feliz':
      c.coracao = nome == 'coracao';
      c.vy = -220;
      c.mudar('feliz');
    case 'tonta':
      c.tontura = _tontura;
      c.mudar('tonta');
    case 'brava':
      c.brava = _brava;
      c.mudar('brava');
    case 'ovni':
      c.ovni = Ovni(x: c.x, y: _discoFora);
      c.mudar('ovni');
    default: // caixa, baralho, secretas, danca, bocejo, mortal, dormindo, parada
      c.mudar(nome);
  }
  return c;
}

// Encher o saco dela. Devolve true se ela ficou (ou já estava) brava.
bool _irritar(Capivara c, double quanto) {
  if (c.modo == 'brava') {
    c.brava = min(_brava + 2, c.brava + 0.5);
    return true;
  }
  c.irritacao += quanto;
  if (c.irritacao < _irritacaoBrava || _surda.contains(c.modo)) return false;
  fazerTruque(c, 'brava');
  return true;
}

void _ligarJetpack(Capivara c) {
  c.alvoX = _limitar(c.x, c.poleiro.min, c.poleiro.max);
  c.vx = 0;
  c.vy = 0;
  c.mudar('jetpack');
}

// Volta do alto, já de paraquedas, em cima do cartão.
void _voltarDoAlto(Capivara c) {
  c.ovni = null;
  c.x = _limitar(c.x, c.poleiro.min, c.poleiro.max);
  c.y = min(-10, c.poleiro.y - 150);
  c.vx = 0;
  c.vy = _quedaParaquedas;
  c.mudar('paraquedas');
}

Capivara passoCapivara(Capivara c, double dt, [Sorte? sorte]) {
  final s = sorte ?? Random().nextDouble;
  c.t += dt;
  c.relogio += dt;
  if (c.modo != 'arrastada' && c.modo != 'dormindo') c.ocioso += dt;
  if (c.modo != 'brava') c.irritacao = max(0, c.irritacao - 0.5 * dt);

  switch (c.modo) {
    case 'parada':
      if (c.calma || dt <= 0) break; // movimento reduzido: nada acontece sozinho
      if (c.ocioso >= _sono) {
        c.mudar('dormindo');
        break;
      }
      // Um sorteio só por quadro: andar, fazer uma graça ou olhar para o outro lado.
      final r = s() / dt;
      if (r < _chanceAndar) {
        c.alvoX = c.poleiro.min + s() * (c.poleiro.max - c.poleiro.min);
        c.mudar('andando');
      } else if (r < _chanceAndar + _chanceTruque) {
        fazerTruque(c, escolherTruque(s));
      } else if (r < _chanceAndar + _chanceTruque + _chanceVirar) {
        c.dir = -c.dir;
      }
    case 'andando':
      final falta = c.alvoX! - c.x;
      if (falta.abs() < 0.5) {
        c.mudar('parada');
        break;
      }
      c.dir = falta.sign.toInt();
      c.x += c.dir * min(falta.abs(), _andar * dt);
    case 'caixa' || 'danca' || 'bocejo' || 'baralho':
      if (c.t >= duracaoCapivara[c.modo]!) c.mudar('parada');
    case 'mortal':
      if (c.t < _impulsoMortal) break;
      if (c.t - dt < _impulsoMortal) c.vy = -_puloMortal;
      if (_pular(c, dt)) _pousar(c, comemora: true);
    case 'brava':
      c.brava -= dt;
      if (c.brava <= 0) {
        c.brava = 0;
        c.irritacao = 0;
        c.mudar('parada');
      }
    case 'dormindo':
      if (c.t > 45 && !c.calma && s() < _chanceAcordar * dt) {
        c.ocioso = 0;
        c.mudar('parada');
      }
    case 'acordando' || 'feliz':
      if (_pular(c, dt) && c.t >= duracaoCapivara[c.modo]!) c.mudar('parada');
    case 'tonta':
      c.tontura -= dt;
      if (c.tontura <= 0) {
        c.tontura = 0;
        c.mudar('parada');
      }
    case 'ovni':
      // O disco desce até em cima dela, acende o feixe e um instante depois ela começa a subir.
      final f = 1 - min(1.0, c.t / discoDesce);
      c.ovni!.y = _discoFora + (_discoAlto(c) - _discoFora) * (1 - f * f);
      if (c.t >= discoDesce + 0.5) c.mudar('abduzida');
    case 'abduzida':
      final o = c.ovni!;
      if (!o.sumiu) {
        c.y -= 70 * dt;
        c.x = o.x + sin(c.t * 4) * 4;
        if (c.y <= o.y - 8) {
          o.sumiu = true;
          o.vx = (o.x < c.largura / 2 ? 1 : -1) * 260;
          c.t = 0;
        }
        break;
      }
      o.x += o.vx * dt;
      o.y -= 60 * dt;
      if (c.t >= 1.4) _voltarDoAlto(c);
    case 'nyan':
      if (c.t >= duracaoCapivara['nyan']!) _pousar(c);
    case 'comecome':
      if (c.t * _velocidadeComeCome(c) >= _volta(c)) fazerTruque(c, 'feliz');
    case 'paciencia':
      if (c.t >= duracaoCapivara['paciencia']!) _voltarDoAlto(c);
    case 'setas':
      if (c.t >= _fimSetas) fazerTruque(c, 'feliz');
    case 'voando' || 'paraquedas':
      final antes = c.y;
      if (c.modo == 'voando') {
        c.vy += _gravidade * dt;
      } else {
        c.vy += (_quedaParaquedas - c.vy) * min(1, 8 * dt);
        // Plana até ficar em cima do cartão, a tempo de pousar nele.
        final resta = max(0.4, (c.poleiro.y - c.y) / _quedaParaquedas);
        final alvo = _limitar(c.x, c.poleiro.min, c.poleiro.max);
        c.vx = _limitar((alvo - c.x) / resta * 2, -320, 320) + sin(c.t * 3) * 12;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < _parede) {
        c.x = _parede;
        c.vx = c.vx.abs() * 0.6;
      }
      if (c.x > c.largura - _parede) {
        c.x = c.largura - _parede;
        c.vx = -c.vx.abs() * 0.6;
      }
      if (c.vy < 0 && c.y < _tetoDe(c)) {
        c.y = _tetoDe(c);
        c.vy = -c.vy * 0.5;
      }
      if (c.modo == 'voando' && c.vy > 0 && c.y < c.poleiro.y - _alturaParaquedas) {
        c.vy *= 0.3; // o tranco de abrir
        c.mudar('paraquedas');
      }
      final sobreOCartao = c.x > c.poleiro.min - 24 && c.x < c.poleiro.max + 24;
      if (c.vy > 0 && antes <= c.poleiro.y && c.y >= c.poleiro.y && sobreOCartao) {
        _pousar(c);
      } else if (c.y > c.poleiro.y + 60) {
        _ligarJetpack(c); // errou o cartão (caiu ao lado dele, ou a página rolou)
      }
    case 'jetpack':
      if (c.t < jetpackIgnicao) break;
      final falta = c.alvoX! - c.x;
      // Sobe até passar um pouco do cartão e espera ali até ficar em cima dele.
      final alto = c.y <= c.poleiro.y - 35;
      c.vy += ((alto ? 0 : -_jetpackSubida) - c.vy) * min(1, (alto ? 12 : 5) * dt);
      c.vx = _limitar(falta * 2.5, -160, 160);
      if (c.vx.abs() > 20) c.dir = c.vx.sign.toInt();
      c.x = _limitar(c.x + c.vx * dt, _parede, c.largura - _parede);
      c.y += c.vy * dt;
      if (alto && falta.abs() < 20) c.mudar('voando');
    case 'pousando':
      if (c.t < (c.comemora && c.tontura <= 0 ? 0.75 : 0.35)) break;
      c.comemora = false;
      c.mudar(c.tontura > 0 ? 'tonta' : 'parada');
  }
  return c;
}

Capivara tocarCapivara(Capivara c, [Sorte? sorte]) {
  c.ocioso = 0;
  if (_surda.contains(c.modo)) return c;
  c.toques = [...c.toques.where((t) => c.relogio - t < 1.5), c.relogio];
  if (_irritar(c, _irritacaoToque) || c.modo == 'tonta') return c;
  if (c.modo == 'dormindo' || c.modo == 'caixa') {
    // Acordada ou achada na caixa: pula assustada, com o "!".
    _apoiar(c);
    c.vy = -160;
    c.mudar('acordando');
  } else if (c.toques.length >= _toquesParaTonta) {
    c.toques = [];
    fazerTruque(c, 'tonta');
  } else {
    // A graça é sorteada: quase sempre o coração; de vez em quando, uma das secretas.
    final r = (sorte ?? Random().nextDouble)();
    if (r < 0.95 || c.calma) {
      fazerTruque(c, r < 0.6 ? 'coracao' : (r < 0.8 ? 'mortal' : 'danca'));
    } else {
      fazerTruque(c, secretasCapivara[min(3, ((r - 0.95) * 80).floor())]);
    }
  }
  return c;
}

Capivara agarrarCapivara(Capivara c, double px, double py) {
  c._pegada = _Pegada(c.x - px, c.y - py, c.x, c.y);
  c.ovni = null;
  c.vx = 0;
  c.vy = 0;
  c.viradas = 0;
  c._sentido = 0;
  c.ocioso = 0;
  c.mudar('arrastada');
  return c;
}

/// [dt]: segundos desde o último movimento do dedo.
Capivara moverCapivara(Capivara c, double px, double py, double dt) {
  final p = c._pegada;
  if (c.modo != 'arrastada' || p == null) return c;
  c.x = px + p.dx;
  c.y = py + p.dy;
  p.t += dt;
  if (p.t < 0.008) return c; // movimentos colados demais dariam velocidade falsa
  final vx = (c.x - p.x) / p.t;
  final vy = (c.y - p.y) / p.t;
  p
    ..t = 0
    ..x = c.x
    ..y = c.y;
  if (vx.abs() > _velocidadeVirada) {
    // Conta as viradas bruscas de lado: é ela sendo balançada.
    if (c._sentido != 0 && vx.sign != c._sentido) {
      c.viradas += 1;
      c.vx = vx;
    }
    c._sentido = vx.sign;
    c.dir = vx.sign.toInt();
  }
  c.vx = (c.vx + vx) / 2;
  c.vy = (c.vy + vy) / 2;
  return c;
}

/// [parado]: o dedo ficou quieto antes de soltar, então ela só cai.
Capivara soltarCapivara(Capivara c, {bool parado = false}) {
  if (c.modo != 'arrastada') return c;
  if (c.viradas >= _viradasParaTonta) c.tontura = _tontura;
  c._pegada = null;
  c.ocioso = 0;
  final v = parado ? 0.0 : sqrt(c.vx * c.vx + c.vy * c.vy);
  final corte = v > _velocidadeMax ? _velocidadeMax / v : (v > 0 ? 1.0 : 0.0);
  c.vx *= corte;
  c.vy *= corte;
  if (c.y > c.poleiro.y + 4) {
    _ligarJetpack(c); // solta abaixo do cartão: volta voando para cima dele
  } else {
    c.mudar('voando');
  }
  return c;
}

Capivara sacudirCapivara(Capivara c) {
  c.ocioso = 0;
  if (_irritar(c, _irritacaoSacudida)) return c;
  if (_surda.contains(c.modo)) {
    c.tontura = _tontura; // fica tonta quando pousar
  } else {
    fazerTruque(c, 'tonta');
  }
  return c;
}

/// O cartão mudou de lugar (rolagem, giro da tela): leva junto quem está em cima dele.
Capivara ajustarPoleiro(Capivara c, Poleiro poleiro, double largura) {
  final dy = poleiro.y - c.poleiro.y;
  c.poleiro = poleiro;
  c.largura = largura;
  if (c.alvoX case final a?) c.alvoX = _limitar(a, poleiro.min, poleiro.max);
  if (c.noAr) return c;
  c.y += dy;
  c.x = _limitar(c.x, poleiro.min, poleiro.max);
  c.ovni?.x = c.x;
  return c;
}

// ---------- Cenas secretas ----------

/// Um quadro da folha solto na tela: [x] é o meio dele e [y], as patas.
typedef ItemCena = ({String anim, double t, double x, double y, int dir, double alfa});

const _fora = 45.0; // px além da beira da tela em que ela já não aparece
const _setas = ['cima', 'cima', 'baixo', 'baixo', 'esquerda', 'direita', 'esquerda', 'direita'];
const _manada = 26;
const _fimSetas = 6.5; // s

double _volta(Capivara c) => c.largura + _fora * 2;

// Anda [s] px a partir do lugar dela; quem sai por um lado da tela entra pelo outro.
double _emVolta(Capivara c, double s) => (c.x + s + _fora) % _volta(c) - _fora;

double _velocidadeComeCome(Capivara c) => max(130, c.largura / 4);

double _acaso(int i, int n) {
  final v = sin(i * 12.9 + n * 78.2) * 43758.5;
  return v - v.floor();
}

/// O que desenhar agora numa cena secreta, na ordem; null fora delas.
List<ItemCena>? cenaCapivara(Capivara c) => switch (c.modo) {
  'nyan' => _cenaNyan(c),
  'comecome' => _cenaComeCome(c),
  'paciencia' => _cenaPaciencia(c),
  'setas' => _cenaSetas(c),
  _ => null,
};

const _voo = 4.7; // s voando, entre o impulso e a descida
const _ladrilho = 8.0; // px entre os pedaços do arco-íris
const _estrelas = 14;

// Homenagem ao Nyan Cat: decola e dá a volta na tela balançando, com o arco-íris saindo dela e estrelas estourando.
List<ItemCena> _cenaNyan(Capivara c) {
  final volta = _volta(c), fim = duracaoCapivara['nyan']!;
  // Velocidade constante, só com um embalo na saída e um freio na chegada (15% do voo cada).
  final f = _limitar((c.t - 0.5) / _voo, 0, 1);
  const k = 0.15;
  final feito = (f < k ? f * f / (2 * k) : (f > 1 - k ? 1 - k - (1 - f) * (1 - f) / (2 * k) : f - k / 2)) / (1 - k);
  final s = feito * volta * _limitar(1000 / volta, 1, 3).round();
  final alto = _limitar(min((c.t - 0.5) / 0.5, (fim - c.t) / 0.5), 0, 1);
  final passo = (c.t * 8).floor();
  final y = c.y - 26 * alto * alto * (3 - 2 * alto) - (alto > 0 ? passo % 2 * 2 : 0);
  final itens = <ItemCena>[];
  if (c.t > 0.5 && c.t < fim - 0.3) {
    for (var i = 0; i < _estrelas; i++) {
      final fase = c.t * 1.1 + _acaso(i, 3), n = i * 17 + fase.floor(), t = fase % 1;
      final x = _acaso(n, 1) * c.largura - c.dir * t * 40;
      itens.add((anim: 'estrelaNyan', t: t, x: x, y: c.y - 14 + (_acaso(n, 2) - 0.5) * 150, dir: c.dir, alfa: 1));
    }
  }
  // O arco-íris sai fino, abre atrás dela e se recolhe na chegada.
  final rastro = 0.8 * volta * _limitar((fim - c.t) / 0.8, 0, 1);
  for (var i = (max(0, s - rastro) / _ladrilho).ceil(); i * _ladrilho < s - 26; i++) {
    final longe = s - i * _ladrilho;
    itens.add((
      anim: longe < 44 ? 'arco1' : (longe < 64 ? 'arco2' : 'arco3'),
      t: 0,
      x: _emVolta(c, c.dir * i * _ladrilho),
      y: y - 4 + (i ~/ 2 + passo) % 2 * 2,
      dir: c.dir,
      alfa: 1,
    ));
  }
  return itens
    ..add((anim: c.t < 0.5 ? 'agachada' : 'nyan', t: c.t, x: _emVolta(c, c.dir * s), y: y, dir: c.dir, alfa: 1));
}

// Dá uma volta na tela comendo as bolinhas; a grande fica por último.
List<ItemCena> _cenaComeCome(Capivara c) {
  final volta = _volta(c);
  final s = c.t * _velocidadeComeCome(c);
  ItemCena bolinha(double longe, String anim) =>
      (anim: anim, t: 0, x: _emVolta(c, c.dir * longe), y: c.y + 6, dir: 1, alfa: 1);
  return [
    for (var longe = 44.0; longe < volta - 34; longe += 24)
      if (longe > s + 20) bolinha(longe, 'bolinha'),
    if (s > 70 && volta - 12 > s + 20) bolinha(volta - 12, 'bolinhaGrande'),
    (anim: 'comecome', t: c.t, x: _emVolta(c, c.dir * min(s, volta)), y: c.y + 8, dir: c.dir, alfa: 1),
  ];
}

// Figurinhas dela quicando e deixando rastro, como as cartas no fim da paciência.
List<ItemCena> _cenaPaciencia(Capivara c) {
  final lado = c.x > c.largura / 2 ? -1 : 1; // a maioria vai para o lado mais longo
  final alto = _limitar(c.poleiro.y - 40, 50, 130);
  final alfa = _limitar((duracaoCapivara['paciencia']! - c.t) / 0.5, 0, 1);
  final itens = <ItemCena>[];
  for (final (k, (rapidez, forca)) in const [(1.0, 1.0), (1.45, 0.75), (-0.9, 0.9), (0.8, 1.05)].indexed) {
    final vx = lado * rapidez * max(95.0, c.largura / 4);
    var x = c.x, y = c.poleiro.y, vy = -sqrt(2 * 1100 * alto * forca), falta = c.t - k * 0.55;
    while (falta > 0 && x > -_fora && x < c.largura + _fora) {
      final dt = min(0.045, falta);
      falta -= dt;
      vy += 1100 * dt;
      x += vx * dt;
      y += vy * dt;
      if (y > c.poleiro.y) {
        y = c.poleiro.y;
        vy = -vy.abs() * 0.85;
      }
      itens.add((anim: 'paciencia', t: 0, x: x, y: y, dir: vx.sign.toInt(), alfa: alfa));
    }
  }
  return itens;
}

// O código das setas (cima, cima, baixo, baixo, esquerda, direita, esquerda, direita) chama uma manada.
List<ItemCena> _cenaSetas(Capivara c) {
  final itens = <ItemCena>[];
  for (var i = 0; i < _manada; i++) {
    final s = (c.t - 2 - i / _manada * 1.6) * (_volta(c) / 2.4) * (0.87 + 0.3 * _acaso(i, 1));
    if (s <= 0 || s >= _volta(c)) continue;
    itens.add((
      anim: i % 3 == 0 ? 'andando' : 'clone${1 + i % 5}',
      t: c.t * 1.6 + i,
      x: c.dir > 0 ? s - _fora : c.largura + _fora - s,
      y: c.y - _acaso(i, 2) * 16,
      dir: c.dir,
      alfa: 1,
    ));
  }
  itens.sort((a, b) => a.y.compareTo(b.y)); // as de trás primeiro
  itens.add((anim: 'parada', t: c.t, x: c.x, y: c.y, dir: c.dir, alfa: 1));
  final alfa = _limitar((2.3 - c.t) / 0.3, 0, 1);
  final meio = _limitar(c.x, 96, c.largura - 96);
  for (final (i, seta) in _setas.indexed) {
    if (alfa > 0 && c.t > 0.2 + i * 0.18) {
      itens.add((anim: seta, t: 0, x: meio + (i - 3.5) * 22, y: c.y - 44, dir: 1, alfa: alfa));
    }
  }
  return itens;
}

// ---------- Poses ----------

/// Uma linha da folha assets/capivara.png (quadros de 56 px; quadro i da linha r em x = i * 56, y = r * 56).
/// Com [fps] repete; com [tempos] (s de cada quadro) toca uma vez e para no último.
/// [cabeca]: topo da cabeça no quadro, onde ficam coração, estrelas, z e "!".
/// [recorte]: x, y, largura e altura da parte do quadro que tem desenho, para as que aparecem às centenas.
class AnimacaoCapivara {
  const AnimacaoCapivara(this.linha, this.quadros, {this.fps = 1, this.tempos, this.cabeca = (28, 20), this.recorte});
  final int linha;
  final List<int> quadros;
  final double fps;
  final List<double>? tempos;
  final (int, int) cabeca;
  final (int, int, int, int)? recorte;

  int quadroEm(double t) {
    final tempos = this.tempos;
    if (tempos == null) return quadros[(t * fps).floor() % quadros.length];
    var i = 0;
    while (i < quadros.length - 1 && t >= tempos[i]) {
      t -= tempos[i++];
    }
    return quadros[i];
  }
}

/// Tabela única: para trocar uma animação, basta mudar a linha, os quadros ou a velocidade.
const animacoesCapivara = {
  'parada': AnimacaoCapivara(0, [0, 1, 2, 3], fps: 4, cabeca: (34, 19)),
  'andando': AnimacaoCapivara(1, [0, 1, 2, 3, 4, 5], fps: 8, cabeca: (34, 19)),
  'feliz': AnimacaoCapivara(2, [0, 1, 2, 3], fps: 6, cabeca: (34, 15)),
  'bocejo': AnimacaoCapivara(3, [1, 0, 1], tempos: [0.3, 1, 0.5], cabeca: (31, 16)),
  'dormindo': AnimacaoCapivara(4, [0, 1], cabeca: (36, 31)),
  'brava': AnimacaoCapivara(5, [0], cabeca: (34, 21)),
  'tonta': AnimacaoCapivara(6, [0, 1, 2, 1], fps: 5, cabeca: (31, 17)),
  'danca': AnimacaoCapivara(7, [0, 1, 2, 3], fps: 5, cabeca: (29, 15)),
  'caixa': AnimacaoCapivara(8, [0, 1, 2, 3, 4], tempos: [0.4, 0.4, 0.3, 1.7, 0.9], cabeca: (28, 22)),
  'assustada': AnimacaoCapivara(9, [0], cabeca: (38, 19)),
  'abduzida': AnimacaoCapivara(9, [0, 1, 2, 3], fps: 5, cabeca: (38, 19)),
  'disco': AnimacaoCapivara(10, [0, 1], fps: 4),
  'mortal': AnimacaoCapivara(11, [0, 1, 2, 3], tempos: [0.12, 0.16, 0.22, 0.24], cabeca: (28, 12)),
  'fimDoMortal': AnimacaoCapivara(11, [4, 5], tempos: [0.15, 0.6], cabeca: (28, 9)),
  'voando': AnimacaoCapivara(12, [0, 1], fps: 4, cabeca: (34, 10)),
  'arrastada': AnimacaoCapivara(13, [0, 1], fps: 4, cabeca: (27, 7)),
  'paraquedas': AnimacaoCapivara(13, [0, 1], fps: 2, cabeca: (27, 7)),
  'pouso': AnimacaoCapivara(14, [0], cabeca: (34, 23)),
  'paraquedasObjeto': AnimacaoCapivara(15, [0]),
  // Secretas
  'agachada': AnimacaoCapivara(16, [0, 1], fps: 8, cabeca: (34, 22)),
  'nyan': AnimacaoCapivara(16, [2, 3], fps: 8, cabeca: (34, 10)),
  'arco1': AnimacaoCapivara(16, [4], recorte: (24, 24, 8, 18)),
  'arco2': AnimacaoCapivara(16, [5], recorte: (24, 24, 8, 18)),
  'arco3': AnimacaoCapivara(16, [6], recorte: (24, 24, 8, 18)),
  'estrelaNyan': AnimacaoCapivara(19, [1, 2, 3, 4, 5, 6], fps: 6, recorte: (19, 23, 19, 19)),
  'baralho': AnimacaoCapivara(17, [0, 0, 1, 2, 2, 2, 3, 4, 4, 4, 5, 6, 6, 6, 7], fps: 4, cabeca: (26, 6)),
  'comecome': AnimacaoCapivara(18, [0, 1, 2, 3], fps: 10, cabeca: (34, 10)),
  'paciencia': AnimacaoCapivara(19, [0], recorte: (6, 13, 43, 38)),
  'clone1': AnimacaoCapivara(20, [0, 1, 2, 3, 4, 5], fps: 8),
  'clone2': AnimacaoCapivara(21, [0, 1, 2, 3, 4, 5], fps: 8),
  'clone3': AnimacaoCapivara(22, [0, 1, 2, 3, 4, 5], fps: 8),
  'clone4': AnimacaoCapivara(23, [0, 1, 2, 3, 4, 5], fps: 8),
  'clone5': AnimacaoCapivara(24, [0, 1, 2, 3, 4, 5], fps: 8),
  'cima': AnimacaoCapivara(25, [0]),
  'baixo': AnimacaoCapivara(25, [1]),
  'esquerda': AnimacaoCapivara(25, [2]),
  'direita': AnimacaoCapivara(25, [3]),
  'bolinha': AnimacaoCapivara(25, [4]),
  'bolinhaGrande': AnimacaoCapivara(25, [5]),
};

/// Como desenhar agora: a animação, o tempo dentro dela e a transformação ([pivo]: px da folha acima das patas).
class PoseCapivara {
  PoseCapivara(this.anim, this.t);
  String anim;
  double t, giro = 0, achata = 1, pivo = 0, desloca = 0, poeira = 0;
}

/// [tempo]: segundos de animação desde que ela apareceu.
PoseCapivara poseCapivara(Capivara c, double tempo) {
  final p = PoseCapivara(c.modo, c.t);
  switch (c.modo) {
    case 'parada':
      p.t = c.calma ? 0 : tempo;
    case 'dormindo':
      if (c.calma) p.t = 0;
    case 'acordando':
      p.anim = 'assustada';
    case 'brava':
      p.desloca = -sin(c.t * 10).abs() * 2; // bate o pé
    case 'ovni':
      p.anim = c.t >= discoDesce ? 'assustada' : 'parada';
    case 'abduzida':
      p.giro = sin(c.t * 5) * 0.2;
      p.pivo = 17;
    case 'arrastada': // pendurada pelo cangote
      p.giro = _limitar(-c.vx / 2500, -0.6, 0.6) + sin(tempo * 9) * 0.05;
      p.pivo = 38;
    case 'voando':
      p.giro = _limitar(c.vx / 3000, -0.5, 0.5);
      p.pivo = 25;
    case 'paraquedas':
      p.giro = sin(c.t * 3) * 0.08;
      p.pivo = 40;
    case 'jetpack':
      p.anim = 'voando';
      p.giro = _limitar(c.vx / 800, -0.25, 0.25);
      p.pivo = 25;
    case 'pousando':
      final f = min(1.0, c.t / 0.35);
      p.anim = c.comemora && c.tontura <= 0 ? 'fimDoMortal' : 'pouso';
      p.achata = 0.82 + 0.18 * f;
      p.poeira = 1 - f;
  }
  return p;
}

/// Sacudida do celular: três trancos fortes (mudança brusca da aceleração, em m/s²) em menos de 0,8 s.
bool Function(double x, double y, double z, double tempo) criarDetectorSacudida({
  double tranco = 20,
  int vezes = 3,
  double janela = 0.8,
}) {
  List<double>? anterior;
  var trancos = <double>[];
  return (x, y, z, tempo) {
    final salto = anterior == null
        ? 0.0
        : sqrt(pow(x - anterior![0], 2) + pow(y - anterior![1], 2) + pow(z - anterior![2], 2));
    anterior = [x, y, z];
    if (salto > tranco) trancos.add(tempo);
    trancos = trancos.where((t) => tempo - t < janela).toList();
    if (trancos.length >= vezes) {
      trancos = [];
      return true;
    }
    return false;
  };
}
