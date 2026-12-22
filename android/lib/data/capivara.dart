// Capivara mascote da Início (issue #58, porte simplificado de iphone/web/src/lib/capivara.js): estados e física,
// sem tela. Coordenadas em px: x é o meio da capivara e y é onde ficam as patas. O poleiro é a borda de cima do
// cartão de identificação (y = 0); acima dele, y é negativo. Ela anda entre [min] e [max].
import 'dart:math';

const _gravidade = 1800.0; // px/s²
const _quedaParaquedas = 70.0; // px/s
const _andar = 22.0; // px/s
const _sono = 30.0; // s parada sem ninguém mexer até bocejar e cochilar
const _chanceAndar = 0.12; // por segundo
const _chanceAcordar = 0.02; // por segundo, depois de dormir um tempo
const _alturaParaquedas = 70.0;
const _tontura = 3.0; // s
const _toquesParaTonta = 4;

enum ModoCapivara { sentada, andando, bocejo, dormindo, feliz, assustada, tonta, arrastada, caindo, paraquedas }

class Capivara {
  Capivara({required this.min, required this.max, double? x, Random? sorte})
    : x = x ?? (min + max) / 2,
      _sorte = sorte ?? Random();

  double min, max;
  double x, y = 0, vy = 0;

  /// 1 olha para a direita, -1 para a esquerda.
  int dir = 1;
  ModoCapivara modo = ModoCapivara.sentada;

  /// Tempo no modo atual e tempo sem ninguém mexer.
  double t = 0, ocioso = 0;

  /// Relógio geral, para o piscar e o passo.
  double relogio = 0;
  double? _alvo;
  final List<double> _toques = [];
  final Random _sorte;

  void _mudar(ModoCapivara novo) {
    modo = novo;
    t = 0;
  }

  /// A largura do cartão mudou (girar o celular).
  void limites(double novoMin, double novoMax) {
    min = novoMin;
    max = novoMax;
    x = x.clamp(min, max);
  }

  /// Pulinho no poleiro. True quando já está no chão.
  bool _pular(double dt) {
    if (y >= 0 && vy >= 0) return true;
    vy += _gravidade * dt;
    y += vy * dt;
    if (y >= 0) {
      y = 0;
      vy = 0;
      return true;
    }
    return false;
  }

  void passo(double dt) {
    t += dt;
    relogio += dt;
    switch (modo) {
      case ModoCapivara.sentada:
        ocioso += dt;
        if (ocioso > _sono) {
          _mudar(ModoCapivara.bocejo);
        } else if (_sorte.nextDouble() < _chanceAndar * dt && max - min > 20) {
          _alvo = min + _sorte.nextDouble() * (max - min);
          dir = _alvo! >= x ? 1 : -1;
          _mudar(ModoCapivara.andando);
        }
      case ModoCapivara.andando:
        final falta = _alvo! - x;
        final d = _andar * dt;
        if (falta.abs() <= d) {
          x = _alvo!;
          _mudar(ModoCapivara.sentada);
        } else {
          x += d * falta.sign;
        }
      case ModoCapivara.bocejo:
        if (t > 1.8) _mudar(ModoCapivara.dormindo);
      case ModoCapivara.dormindo:
        if (t > 10 && _sorte.nextDouble() < _chanceAcordar * dt) {
          ocioso = 0;
          _mudar(ModoCapivara.sentada);
        }
      case ModoCapivara.feliz || ModoCapivara.assustada:
        if (_pular(dt) && t > 1) _mudar(ModoCapivara.sentada);
      case ModoCapivara.tonta:
        if (t > _tontura) _mudar(ModoCapivara.sentada);
      case ModoCapivara.arrastada:
        break;
      case ModoCapivara.caindo:
        vy += _gravidade * dt;
        y += vy * dt;
        if (y >= 0) {
          y = 0;
          vy = 0;
          _mudar(ModoCapivara.assustada);
        }
      case ModoCapivara.paraquedas:
        y += _quedaParaquedas * dt;
        if (y >= 0) {
          y = 0;
          _mudar(ModoCapivara.sentada);
        }
    }
  }

  /// Toque: acorda assustada; muitos toques seguidos deixam tonta; senão fica feliz e pula.
  void tocar() {
    if (modo == ModoCapivara.arrastada || modo == ModoCapivara.caindo || modo == ModoCapivara.paraquedas) return;
    ocioso = 0;
    _toques
      ..add(relogio)
      ..removeWhere((r) => relogio - r > 2);
    if (modo == ModoCapivara.dormindo) {
      vy = -300;
      _mudar(ModoCapivara.assustada);
    } else if (_toques.length >= _toquesParaTonta) {
      _toques.clear();
      _mudar(ModoCapivara.tonta);
    } else if (modo != ModoCapivara.tonta) {
      vy = -220;
      _mudar(ModoCapivara.feliz);
    }
  }

  void pegar() {
    ocioso = 0;
    vy = 0;
    _mudar(ModoCapivara.arrastada);
  }

  /// Arrastar: x fica dentro do cartão; y nunca abaixo do poleiro nem mais alto que [teto] (negativo).
  void arrastar(double nx, double ny, {double teto = -220}) {
    if (modo != ModoCapivara.arrastada) return;
    if ((nx - x).abs() > 0.5) dir = nx > x ? 1 : -1;
    x = nx.clamp(min, max);
    y = ny.clamp(teto, 0);
  }

  void soltar() {
    if (modo != ModoCapivara.arrastada) return;
    if (y >= -2) {
      y = 0;
      _mudar(ModoCapivara.sentada);
    } else {
      vy = 0;
      _mudar(-y > _alturaParaquedas ? ModoCapivara.paraquedas : ModoCapivara.caindo);
    }
  }

  /// Nome do desenho agora (em ui/capivara_sprites.dart).
  String get sprite => switch (modo) {
    ModoCapivara.andando => (relogio * 4).floor().isEven ? 'andar1' : 'andar2',
    ModoCapivara.sentada => relogio % 4 > 3.85 ? 'piscando' : 'sentada',
    ModoCapivara.bocejo => 'bocejo',
    ModoCapivara.dormindo => 'dormindo',
    ModoCapivara.feliz => 'feliz',
    ModoCapivara.assustada => 'assustada',
    ModoCapivara.tonta => 'tonta',
    ModoCapivara.arrastada || ModoCapivara.caindo || ModoCapivara.paraquedas => 'arrastada',
  };

  /// O que flutua em cima: coração (feliz), estrelas (tonta), zzz (dormindo) ou o paraquedas.
  String? get extra => switch (modo) {
    ModoCapivara.feliz => 'coracao',
    ModoCapivara.tonta => 'estrela',
    ModoCapivara.dormindo => 'z',
    ModoCapivara.paraquedas => 'paraquedas',
    _ => null,
  };

  /// Ninguém precisa redesenhar: dormindo e parada não mudam a cada quadro.
  bool get parada => modo == ModoCapivara.dormindo && t > 0.5;
}
