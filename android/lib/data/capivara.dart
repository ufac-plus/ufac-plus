// Capivara mascote da Início (issue #58): estados e física, sem tela. Porte de iphone/web/src/lib/capivara.js, com
// as mesmas constantes e regras. Coordenadas em px da tela da Início: x é o meio da capivara e y é onde ficam as
// patas. O poleiro é a borda de cima do cartão de identificação; ela anda entre poleiro.min e poleiro.max.
import 'dart:math';

const _gravidade = 1800.0; // px/s²
const _quedaParaquedas = 70.0; // px/s
const _andar = 22.0; // px/s
const _sono = 30.0; // s parada sem ninguém mexer até cochilar
const _chanceAndar = 0.12; // por segundo
const _chanceCochilo = 0.01; // por segundo, cochilo fora de hora
const _chanceAcordar = 0.02; // por segundo, depois de dormir um tempo
const _velocidadeMax = 2500.0;
const _margem = 14.0; // distância mínima da beira da tela
const _topo = 40.0; // não some pelo alto da tela
const _alturaParaquedas = 70.0; // abre o paraquedas se estiver mais alto que isso acima do poleiro
const tonturaCapivara = 3.0; // s
const _toquesParaTonta = 4;
const _chanceTruque = 0.06; // por segundo: uma animação sorteada a cada ~15 s parada
const _irritacaoBrava = 8.0;
const _brava = 4.0; // s
const pularMortal = 560.0; // px/s
const duracaoCapivara = {'caixa': 4.0, 'danca': 3.2, 'bocejo': 1.8};
const _jetpackSubida = 220.0; // px/s
const jetpackIgnicao = 0.4; // s pairando enquanto o motor pega

const _noAr = {'arrastada', 'voando', 'paraquedas', 'jetpack', 'abduzida'};
// Ocupada demais para reagir a toque (o OVNI chegando, o mortal no ar).
const _surda = {..._noAr, 'ovni', 'mortal'};

/// Animações que ela faz sozinha, com o peso do sorteio (o OVNI é raro de propósito).
const truquesCapivara = [('caixa', 3), ('danca', 3), ('coracao', 3), ('bocejo', 3), ('mortal', 2), ('ovni', 1)];

typedef Sorte = double Function();

String escolherTruque([Sorte? sorte]) {
  final total = truquesCapivara.fold(0, (s, t) => s + t.$2);
  var r = (sorte ?? Random().nextDouble)() * total;
  for (final (nome, peso) in truquesCapivara) {
    if (r < peso) return nome;
    r -= peso;
  }
  return truquesCapivara.last.$1;
}

class Poleiro {
  const Poleiro({required this.x, required this.y, required this.min, required this.max});
  final double x, y, min, max;
}

class Ovni {
  Ovni({required this.x, required this.y, required this.alvoY});
  double x, y, alvoY, vx = 0;
  bool sumida = false;
}

class Capivara {
  Capivara({required Poleiro poleiro, required this.largura, this.calma = false})
    : poleiro = poleiro,
      x = poleiro.x,
      y = poleiro.y;

  String modo = 'sentada';
  double t = 0, relogio = 0, ocioso = 0;
  double x, y, vx = 0, vy = 0;
  int dir = 1;
  Poleiro poleiro;
  double largura;
  final bool calma;
  double? alvoX;
  ({double dx, double dy})? pegada;
  int viradas = 0;
  List<double> toques = [];
  double tontura = 0, irritacao = 0, brava = 0;
  Ovni? ovni;
  int giro = 1;

  void mudar(String novo) {
    modo = novo;
    t = 0;
  }

  bool get noAr => _noAr.contains(modo);
}

double _limitar(double v, double a, double b) => max(a, min(b, v));

// Pulinho no próprio poleiro (feliz, assustada).
bool _pular(Capivara c, double dt) {
  if (c.y >= c.poleiro.y && c.vy >= 0) return true;
  c.vy += _gravidade * dt;
  c.y += c.vy * dt;
  if (c.y >= c.poleiro.y) {
    c.y = c.poleiro.y;
    c.vy = 0;
    return true;
  }
  return false;
}

Capivara fazerTruque(Capivara c, String nome) {
  c.ocioso = 0;
  c.y = c.poleiro.y;
  c.vy = 0;
  if (nome == 'coracao') {
    c.vy = -220;
    c.mudar('feliz');
  } else if (nome == 'mortal') {
    c.vy = -pularMortal;
    c.giro = -c.dir; // de costas, como um mortal de verdade
    c.mudar('mortal');
  } else if (nome == 'ovni') {
    c.ovni = Ovni(x: c.x, y: -40, alvoY: max(24, c.poleiro.y - 110));
    c.mudar('ovni');
  } else {
    c.mudar(nome);
  }
  return c;
}

// Encher o saco dela: passa do limite, fica brava.
bool _irritar(Capivara c, double quanto) {
  c.irritacao += quanto;
  if (c.modo == 'brava') {
    c.brava = min(_brava + 2, c.brava + 0.5);
    return true;
  }
  if (c.irritacao < _irritacaoBrava || c.noAr) return false;
  c.brava = _brava;
  c.tontura = 0;
  c.y = c.poleiro.y;
  c.vy = 0;
  c.mudar('brava');
  return true;
}

void _pousar(Capivara c) {
  c.y = c.poleiro.y;
  c.x = _limitar(c.x, c.poleiro.min, c.poleiro.max);
  c.vx = 0;
  c.vy = 0;
  c.ocioso = 0;
  c.mudar('pousando');
}

Capivara passoCapivara(Capivara c, double dt, [Sorte? sorte]) {
  final s = sorte ?? Random().nextDouble;
  c.t += dt;
  c.relogio += dt;
  if (!c.noAr && c.modo != 'dormindo') c.ocioso += dt;
  if (c.modo != 'brava') c.irritacao = max(0, c.irritacao - 0.5 * dt);

  switch (c.modo) {
    case 'sentada':
      if (c.ocioso >= _sono) {
        c.mudar('dormindo');
        break;
      }
      // Um sorteio só por quadro: andar, fazer uma graça, cochilar ou olhar para o lado.
      final andar = c.calma ? 0.0 : _chanceAndar * dt;
      final truque = andar + (c.calma ? 0.0 : _chanceTruque * dt);
      final cochilo = truque + _chanceCochilo * dt;
      final r = s();
      if (r < andar) {
        c.alvoX = c.poleiro.min + s() * (c.poleiro.max - c.poleiro.min);
        c.mudar('andando');
      } else if (r < truque) {
        fazerTruque(c, escolherTruque(s));
      } else if (r < cochilo) {
        c.mudar('dormindo');
      } else if (r < cochilo + 0.15 * dt) {
        c.dir = -c.dir;
      }
    case 'caixa' || 'danca' || 'bocejo':
      if (c.t >= duracaoCapivara[c.modo]!) {
        c.ocioso = 0;
        c.mudar('sentada');
      }
    case 'mortal':
      if (_pular(c, dt) && c.t > 0.1) _pousar(c);
    case 'brava':
      c.brava -= dt;
      if (c.brava <= 0) {
        c.brava = 0;
        c.irritacao = 0;
        c.ocioso = 0;
        c.mudar('sentada');
      }
    case 'ovni':
      // O disco desce até em cima dela; depois de um instante liga o raio e ela começa a subir.
      final o = c.ovni!;
      o.y = -40 + (o.alvoY + 40) * min(1, c.t / 1.2);
      if (c.t >= 1.6) c.mudar('abduzida');
    case 'abduzida':
      final o = c.ovni!;
      if (!o.sumida) {
        c.y -= 70 * dt;
        c.x += (o.x - c.x) * min(1, 3 * dt);
        if (c.y <= o.y + 18) {
          o.sumida = true;
          o.vx = (o.x < c.largura / 2 ? -1 : 1) * 260;
          c.t = 0;
        }
      } else {
        o.x += o.vx * dt;
        o.y -= 40 * dt;
        // O disco foi embora: ela volta caindo do alto, de paraquedas, em cima do cartão.
        if (c.t >= 1.4) {
          c.ovni = null;
          c.x = _limitar(c.x, c.poleiro.min, c.poleiro.max);
          c.y = _topo;
          c.vx = 0;
          c.vy = 0;
          c.mudar('voando');
        }
      }
    case 'andando':
      final falta = c.alvoX! - c.x;
      if (falta != 0) c.dir = falta.sign.toInt();
      c.x = _limitar(c.x + falta.sign * min(falta.abs(), _andar * dt), c.poleiro.min, c.poleiro.max);
      if ((c.alvoX! - c.x).abs() < 0.5 || c.x == c.poleiro.min || c.x == c.poleiro.max) c.mudar('sentada');
    case 'dormindo':
      if (c.t > 45 && s() < _chanceAcordar * dt) {
        c.ocioso = 0;
        c.mudar('sentada');
      }
    case 'acordando' || 'feliz':
      final noChao = _pular(c, dt);
      if (noChao && c.t >= (c.modo == 'feliz' ? 0.7 : 0.9)) {
        c.ocioso = 0;
        c.mudar('sentada');
      }
    case 'tonta':
      c.tontura -= dt;
      if (c.tontura <= 0) {
        c.tontura = 0;
        c.ocioso = 0;
        c.mudar('sentada');
      }
    case 'voando' || 'paraquedas':
      final antes = c.y;
      if (c.modo == 'voando') {
        c.vy += _gravidade * dt;
      } else {
        c.vy += (_quedaParaquedas - c.vy) * min(1, 8 * dt);
        // Plana de volta para cima do cartão, balançando um pouco.
        final alvo = _limitar(c.x, c.poleiro.min, c.poleiro.max);
        c.vx = _limitar((alvo - c.x) * 2, -80, 80) + sin(c.t * 3) * 12;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < _margem) {
        c.x = _margem;
        c.vx = c.vx.abs() * 0.6;
      }
      if (c.x > c.largura - _margem) {
        c.x = c.largura - _margem;
        c.vx = -c.vx.abs() * 0.6;
      }
      if (c.y < _topo) {
        c.y = _topo;
        c.vy = c.vy.abs() * 0.5;
      }
      if (c.modo == 'voando' && c.vy > 0 && c.y < c.poleiro.y - _alturaParaquedas) {
        c.vy *= 0.3; // o tranco de abrir
        c.mudar('paraquedas');
      }
      if (c.vy > 0 && antes <= c.poleiro.y && c.y >= c.poleiro.y) _pousar(c);
    case 'jetpack':
      // Pega o jetpack, o motor engasga um instante, e sobe até passar um pouco do cartão.
      if (c.t < jetpackIgnicao) break;
      c.vy += (-_jetpackSubida - c.vy) * min(1, 5 * dt);
      c.vx = _limitar((c.alvoX! - c.x) * 2.5, -160, 160);
      c.x = _limitar(c.x + c.vx * dt, _margem, c.largura - _margem);
      c.y += c.vy * dt;
      // Passou do cartão: desliga o motor e cai de leve em cima dele.
      if (c.y <= c.poleiro.y - 35) c.mudar('voando');
    case 'pousando':
      if (c.t >= 0.35) c.mudar(c.tontura > 0 ? 'tonta' : 'sentada');
  }
  return c;
}

Capivara tocarCapivara(Capivara c, [Sorte? sorte]) {
  if (_surda.contains(c.modo)) return c;
  c.ocioso = 0;
  c.toques = [...c.toques.where((t) => c.relogio - t < 1.5), c.relogio];
  if (_irritar(c, 1)) return c;
  if (c.modo == 'tonta') return c;
  if (c.modo == 'dormindo' || c.modo == 'caixa') {
    // Acordada ou achada na caixa: pula assustada, com o "!".
    c.y = c.poleiro.y;
    c.vy = -160;
    c.mudar('acordando');
  } else if (c.toques.length >= _toquesParaTonta) {
    c.toques = [];
    c.tontura = tonturaCapivara;
    c.y = c.poleiro.y;
    c.vy = 0;
    c.mudar('tonta');
  } else {
    // A graça é sorteada: quase sempre o coração, às vezes um mortal ou uma dança.
    final r = (sorte ?? Random().nextDouble)();
    fazerTruque(c, r < 0.6 ? 'coracao' : (r < 0.8 ? 'mortal' : 'danca'));
  }
  return c;
}

Capivara agarrarCapivara(Capivara c, double px, double py) {
  c.pegada = (dx: c.x - px, dy: c.y - py);
  c.vx = 0;
  c.vy = 0;
  c.viradas = 0;
  c.ocioso = 0;
  c.mudar('arrastada');
  return c;
}

Capivara moverCapivara(Capivara c, double px, double py, double dt) {
  if (c.modo != 'arrastada' || dt <= 0) return c;
  final nx = px + c.pegada!.dx;
  final ny = py + c.pegada!.dy;
  final vx = (nx - c.x) / dt;
  final vy = (ny - c.y) / dt;
  // Conta as viradas bruscas de lado: é ela sendo balançada.
  if (vx.abs() > 300 && c.vx.abs() > 300 && vx.sign != c.vx.sign) c.viradas += 1;
  c.vx = vx.abs() > 300 || c.vx.abs() <= 300 ? (c.vx + vx) / 2 : vx;
  c.vy = (c.vy + vy) / 2;
  if (vx.abs() > 300) c.dir = vx.sign.toInt();
  c.x = nx;
  c.y = ny;
  return c;
}

Capivara soltarCapivara(Capivara c) {
  if (c.modo != 'arrastada') return c;
  if (c.viradas >= 4) {
    c.tontura = tonturaCapivara;
    c.irritacao += 2;
  }
  if (sqrt(c.vx * c.vx + c.vy * c.vy) > 900) c.irritacao += 1.5; // jogada longe
  c.pegada = null;
  c.vx = _limitar(c.vx, -_velocidadeMax, _velocidadeMax);
  c.vy = _limitar(c.vy, -_velocidadeMax, _velocidadeMax);
  if (c.y > c.poleiro.y + 4) {
    // Solta abaixo do cartão: liga o jetpack e volta voando para cima dele.
    c.alvoX = _limitar(c.x, c.poleiro.min, c.poleiro.max);
    c.vx = 0;
    c.vy = 0;
    c.mudar('jetpack');
    return c;
  }
  c.mudar('voando');
  return c;
}

Capivara sacudirCapivara(Capivara c) {
  c.ocioso = 0;
  if (c.modo == 'brava') {
    _irritar(c, 2.5);
    return c;
  }
  c.tontura = tonturaCapivara;
  if (c.noAr || c.modo == 'ovni' || c.modo == 'mortal') {
    c.irritacao += 2.5; // fica tonta quando pousar
    return c;
  }
  c.irritacao += 2.5;
  if (_irritar(c, 0)) return c;
  c.y = c.poleiro.y;
  c.vy = 0;
  c.mudar('tonta');
  return c;
}

/// O cartão mudou de lugar (rolagem, giro da tela): leva junto quem está sentada nele.
Capivara ajustarPoleiro(Capivara c, Poleiro poleiro, double largura) {
  final dy = poleiro.y - c.poleiro.y;
  c.poleiro = poleiro;
  c.largura = largura;
  if (!c.noAr) {
    c.y += dy;
    c.ovni?.alvoY += dy;
    c.x = _limitar(c.x, poleiro.min, poleiro.max);
    if (c.alvoX != null) c.alvoX = _limitar(c.alvoX!, poleiro.min, poleiro.max);
  }
  return c;
}

/// O que desenhar agora.
class QuadroCapivara {
  String sprite = 'sentada';
  int dir = 1;
  double inclinacao = 0, escalaY = 1, poeira = 0, caixaY = 0, deslocY = 0;
  bool zzz = false, paraquedas = false, coracao = false, estrelas = false, exclamacao = false;
  bool jetpack = false, ligado = false, caixa = false, oculta = false, raio = false, notas = false;
  bool vermelha = false, veia = false;
  ({double x, double y})? ovni;
}

/// [tempo]: segundos de animação (para piscar, passos e balanço).
QuadroCapivara quadroCapivara(Capivara c, double tempo) {
  final q = QuadroCapivara()..dir = c.dir;
  switch (c.modo) {
    case 'sentada':
      q.sprite = tempo % 3.7 < 0.15 ? 'piscando' : 'sentada';
    case 'andando':
      q.sprite = (tempo * 6).floor() % 2 == 1 ? 'andar2' : 'andar1';
    case 'dormindo':
      q.sprite = 'dormindo';
      q.zzz = true;
      q.escalaY = 1 + sin(tempo * 2) * 0.02; // respira
    case 'acordando':
      q.sprite = 'assustada';
      q.exclamacao = true;
    case 'feliz':
      q.sprite = 'feliz';
      q.coracao = true;
    case 'tonta':
      q.sprite = 'tonta';
      q.estrelas = true;
      q.inclinacao = sin(tempo * 6) * 0.12;
    case 'arrastada':
      q.sprite = 'arrastada';
      q.inclinacao = _limitar(-c.vx / 2500, -0.6, 0.6) + sin(tempo * 9) * 0.05;
    case 'voando':
      q.sprite = 'arrastada';
      q.inclinacao = _limitar(c.vx / 3000, -0.5, 0.5);
    case 'paraquedas':
      q.sprite = 'sentada';
      q.paraquedas = true;
      q.inclinacao = sin(c.t * 3) * 0.08;
    case 'jetpack':
      q.sprite = 'arrastada';
      q.jetpack = true;
      q.ligado = c.t >= jetpackIgnicao;
      q.inclinacao = _limitar(c.vx / 800, -0.25, 0.25);
    case 'caixa':
      // A caixa cai em cima dela, fica parada (com o "!") e sobe de novo.
      final t = c.t, d = duracaoCapivara['caixa']!;
      q.caixa = true;
      q.oculta = t > 0.3 && t < d - 0.5;
      q.caixaY = t < 0.3 ? -30 * (1 - t / 0.3) : (t > d - 0.5 ? -40 * ((t - (d - 0.5)) / 0.5) : 0);
      q.exclamacao = t >= 2.2 && t < 3.0;
      q.sprite = 'assustada';
    case 'danca':
      q.sprite = (tempo * 4).floor() % 2 == 1 ? 'danca2' : 'danca1';
      q.notas = true;
      q.deslocY = -sin(tempo * pi * 4).abs() * 3;
    case 'bocejo':
      final abre = c.t > 0.2 && c.t < 1.5;
      q.sprite = abre ? 'bocejo' : 'piscando';
      q.inclinacao = abre ? -c.dir * 0.12 : 0;
    case 'mortal':
      q.sprite = 'feliz';
      q.inclinacao = c.giro * pi * 2 * min(1, c.t / ((2 * pularMortal) / _gravidade));
    case 'brava':
      q.sprite = 'brava';
      q.vermelha = true;
      q.veia = true;
      q.deslocY = -sin(tempo * 10).abs() * 2; // bate o pé
    case 'ovni':
      if (c.ovni case final o?) q.ovni = (x: o.x, y: o.y);
      q.raio = c.t >= 1.2;
      q.sprite = c.t >= 1.2 ? 'assustada' : 'sentada';
      q.exclamacao = c.t >= 1.2;
    case 'abduzida':
      if (c.ovni case final o?) q.ovni = (x: o.x, y: o.y);
      q.raio = c.ovni != null && !c.ovni!.sumida;
      q.oculta = c.ovni?.sumida ?? false;
      q.sprite = 'arrastada';
      q.inclinacao = sin(c.relogio * 5) * 0.2;
    case 'pousando':
      q.sprite = 'sentada';
      q.escalaY = 0.8 + min(1, c.t / 0.35) * 0.2; // amassa e volta
      q.poeira = 1 - min(1, c.t / 0.35);
  }
  return q;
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
