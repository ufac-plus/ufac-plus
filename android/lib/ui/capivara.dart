// Capivara mascote por cima da Início (issue #58), como no web app (iphone/web/src/ui/capivara.js): senta na borda
// de cima do cartão de identificação, voa pela tela quando é jogada e reage a toque, arrasto e sacudida do celular.
// A lógica (estados e física) fica em data/capivara.dart e é testada lá.
import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import '../data/capivara.dart';
import '../theme/app_cores.dart';
import 'capivara_sprites.dart';
import 'componentes.dart';

const _px = 2.0; // tamanho de cada pixel do sprite
const _larg = 24 * _px;
const _alt = 18 * _px;
const _arrastoMin = 6.0; // px até o toque virar arrasto

const _canalAcelerometro = EventChannel('maisufac/acelerometro');

/// Põe [child] (a lista da Início) com a capivara por cima, sentada no cartão de [alvo].
class CapivaraNaTela extends StatefulWidget {
  const CapivaraNaTela({super.key, required this.alvo, required this.ligada, required this.child});

  final GlobalKey alvo;
  final bool ligada;
  final Widget child;

  @override
  State<CapivaraNaTela> createState() => _CapivaraNaTelaState();
}

class _Particula {
  _Particula(this.x, this.y, this.vida, {this.sobe = false});
  double x, y, vida;
  final bool sobe;
}

class _CapivaraNaTelaState extends State<CapivaraNaTela> with SingleTickerProviderStateMixin {
  final _palco = GlobalKey();
  late final Ticker _ticker = createTicker(_quadro);
  Capivara? _c;
  Duration _ultimo = Duration.zero;
  double _tempo = 0;
  final _fumaca = <_Particula>[];
  final _sorte = Random();
  StreamSubscription<dynamic>? _sensor;
  final _sacudiu = criarDetectorSacudida();

  // Toque em andamento.
  int? _id;
  Offset _p0 = Offset.zero;
  Duration _tToque = Duration.zero;
  bool _arrastando = false;
  final _relogio = Stopwatch()..start();

  /// Nos testes a animação não roda (a tela precisa assentar); a capivara aparece parada.
  static final _emTeste = Platform.environment.containsKey('FLUTTER_TEST');

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _ligarOuDesligar();
  }

  @override
  void didUpdateWidget(CapivaraNaTela antigo) {
    super.didUpdateWidget(antigo);
    _ligarOuDesligar();
  }

  void _ligarOuDesligar() {
    final ativa = widget.ligada && TickerMode.valuesOf(context).enabled;
    if (ativa) {
      if (!_ticker.isActive && !_emTeste) {
        _ultimo = Duration.zero;
        _ticker.start();
      }
      if (_c == null) WidgetsBinding.instance.addPostFrameCallback((_) => _atualizarPoleiro());
      _sensor ??= _emTeste ? null : _canalAcelerometro.receiveBroadcastStream().listen(_aoMexer, onError: (_) {});
    } else {
      if (_ticker.isActive) _ticker.stop();
      _sensor?.cancel();
      _sensor = null;
    }
  }

  void _aoMexer(dynamic e) {
    final c = _c;
    if (c == null || e is! List || e.length < 3) return;
    final a = [for (final v in e) (v as num).toDouble()];
    if (_sacudiu(a[0], a[1], a[2], _relogio.elapsedMicroseconds / 1e6)) {
      setState(() => sacudirCapivara(c));
      vibrarLeve();
    }
  }

  /// Borda de cima do cartão, nas coordenadas do palco. Null se o cartão não está na tela.
  Poleiro? _poleiroAgora() {
    final cartao = widget.alvo.currentContext?.findRenderObject() as RenderBox?;
    final palco = _palco.currentContext?.findRenderObject() as RenderBox?;
    if (cartao == null || palco == null || !cartao.attached || !cartao.hasSize || !palco.hasSize) return null;
    final r = MatrixUtils.transformRect(cartao.getTransformTo(palco), Offset.zero & cartao.size);
    if (r.width == 0) return null;
    return Poleiro(x: r.right - 52, y: r.top.roundToDouble() + 1, min: r.left + 30, max: r.right - 30);
  }

  double get _largura => (_palco.currentContext?.findRenderObject() as RenderBox?)?.size.width ?? 400;

  bool _atualizarPoleiro() {
    if (!mounted) return false;
    final p = _poleiroAgora();
    if (p == null) return false;
    if (_c == null) {
      _c = Capivara(poleiro: p, largura: _largura, calma: MediaQuery.disableAnimationsOf(context));
      setState(() {});
    } else {
      ajustarPoleiro(_c!, p, _largura);
    }
    return true;
  }

  void _quadro(Duration agora) {
    final dt = _ultimo == Duration.zero ? 0.0 : min(0.05, (agora - _ultimo).inMicroseconds / 1e6);
    _ultimo = agora;
    _tempo += dt;
    final visivel = _atualizarPoleiro();
    final c = _c;
    if (c != null && visivel) {
      passoCapivara(c, dt, _sorte.nextDouble);
      _moverParticulas(c);
    }
    setState(() {});
  }

  void _moverParticulas(Capivara c) {
    final q = quadroCapivara(c, _tempo);
    if (q.jetpack && q.ligado) {
      _fumaca.add(_Particula(c.x - q.dir * 24 + (_sorte.nextDouble() - 0.5) * 6, c.y, 1));
    }
    if (q.veia && _sorte.nextDouble() < 0.15) {
      _fumaca.add(_Particula(c.x + q.dir * 10 + (_sorte.nextDouble() - 0.5) * 16, c.y - _alt, 0.7, sobe: true));
    }
    for (final p in _fumaca) {
      p.vida -= 0.03;
      p.y += p.sobe ? -0.8 : 1.2; // vapor da raiva sobe; fumaça do jetpack desce
      p.x += (_sorte.nextDouble() - 0.5) * 0.8;
    }
    _fumaca.removeWhere((p) => p.vida <= 0);
  }

  Offset _noPalco(Offset global) => (_palco.currentContext!.findRenderObject()! as RenderBox).globalToLocal(global);

  void _baixou(PointerDownEvent e) {
    if (_c == null || _id != null) return;
    _id = e.pointer;
    _p0 = _noPalco(e.position);
    _tToque = e.timeStamp;
    _arrastando = false;
  }

  void _moveu(PointerMoveEvent e) {
    final c = _c;
    if (c == null || e.pointer != _id) return;
    final p = _noPalco(e.position);
    if (!_arrastando && (p - _p0).distance > _arrastoMin) {
      _arrastando = true;
      agarrarCapivara(c, _p0.dx, _p0.dy);
      vibrarLeve();
    }
    if (_arrastando) moverCapivara(c, p.dx, p.dy, max(1, (e.timeStamp - _tToque).inMicroseconds / 1000) / 1000);
    _tToque = e.timeStamp;
    setState(() {});
  }

  void _soltou(PointerEvent e, {required bool cancelou}) {
    final c = _c;
    if (c == null || e.pointer != _id) return;
    if (_arrastando) {
      soltarCapivara(c);
    } else if (!cancelou) {
      tocarCapivara(c, _sorte.nextDouble);
      vibrarLeve();
    }
    _id = null;
    setState(() {});
  }

  @override
  void dispose() {
    _ticker.dispose();
    _sensor?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = _c;
    final visivel = widget.ligada && c != null && widget.alvo.currentContext != null;
    final deitada = c?.modo == 'dormindo';
    return Stack(
      key: _palco,
      children: [
        widget.child,
        if (visivel) ...[
          Positioned.fill(
            child: IgnorePointer(
              child: RepaintBoundary(
                child: CustomPaint(
                  painter: _PintorCapivara(c, quadroCapivara(c, _tempo), _tempo, context.cores.secundario, _fumaca),
                ),
              ),
            ),
          ),
          Positioned(
            left: c.x - _larg / 2 - 4,
            top: c.y - _alt - (deitada ? 0 : 6),
            width: _larg + 8,
            height: _alt + 12,
            child: Semantics(
              button: true,
              label: 'Capivara do MaisUfac. Toque para brincar; arraste para jogar longe',
              onTap: () => setState(() => tocarCapivara(c, _sorte.nextDouble)),
              child: Listener(
                behavior: HitTestBehavior.opaque,
                onPointerDown: _baixou,
                onPointerMove: _moveu,
                onPointerUp: (e) => _soltou(e, cancelou: false),
                onPointerCancel: (e) => _soltou(e, cancelou: true),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

/// Cada sprite pintado uma vez (por cor do "z" e se está vermelha) e carimbado sempre.
final _carimbos = <String, (ui.Picture, Size)>{};

// Brava: as cores puxadas para o vermelho.
Color _avermelhar(Color c) {
  int mix(double v, int alvo) => (v * 255 * 0.55 + alvo * 0.45).round();
  return Color.fromARGB(255, mix(c.r, 255), mix(c.g, 40), mix(c.b, 30));
}

(ui.Picture, Size) _carimbo(String nome, Color corZ, bool vermelha) {
  final chave = '$nome|${corZ.toARGB32()}|$vermelha';
  return _carimbos.putIfAbsent(chave, () {
    final linhas = spritesCapivara[nome]!;
    final gravador = ui.PictureRecorder();
    final canvas = Canvas(gravador);
    final tinta = Paint()..isAntiAlias = false;
    for (var y = 0; y < linhas.length; y++) {
      for (var x = 0; x < linhas[y].length; x++) {
        final ch = linhas[y][x];
        if (ch == '.') continue;
        final cor = ch == 'z' ? corZ : paletaCapivara[ch]!;
        tinta.color = vermelha && 'ocsln'.contains(ch) ? _avermelhar(cor) : cor;
        canvas.drawRect(Rect.fromLTWH(x * _px, y * _px, _px, _px), tinta);
      }
    }
    return (gravador.endRecording(), Size(linhas[0].length * _px, linhas.length * _px));
  });
}

class _PintorCapivara extends CustomPainter {
  _PintorCapivara(this.c, this.q, this.tempo, this.corZ, this.fumaca);
  final Capivara c;
  final QuadroCapivara q;
  final double tempo;
  final Color corZ;
  final List<_Particula> fumaca;

  void _sprite(
    Canvas g,
    String nome,
    double x,
    double y, {
    int dir = 1,
    double giro = 0,
    double escalaY = 1,
    double? pivoY,
    bool vermelha = false,
    double alfa = 1,
  }) {
    final (img, tam) = _carimbo(nome, corZ, vermelha);
    final pivo = pivoY ?? y;
    g.save();
    g.translate(x.roundToDouble(), pivo.roundToDouble());
    if (giro != 0) g.rotate(giro);
    g.scale(dir.toDouble(), escalaY);
    g.translate(-tam.width / 2, ((y - pivo).roundToDouble()) / escalaY - tam.height);
    if (alfa < 1) {
      g.saveLayer(Offset.zero & tam, Paint()..color = Color.fromRGBO(0, 0, 0, alfa.clamp(0, 1)));
      g.drawPicture(img);
      g.restore();
    } else {
      g.drawPicture(img);
    }
    g.restore();
  }

  @override
  void paint(Canvas g, Size size) {
    final segura = c.modo == 'arrastada';
    // Arrastada, gira pelo cangote (ela fica pendurada); nos outros, pelas patas. No mortal, pelo meio do corpo.
    final y = c.y + q.deslocY;
    final pivoY = segura ? y - _alt + 6 : (c.modo == 'mortal' ? y - _alt / 2 : y);
    if (q.ovni case final o?) {
      final yy = o.y + sin(tempo * 3) * 2;
      if (q.raio) {
        // Raio em degraus (pixelado), mais largo embaixo, piscando de leve.
        final tinta = Paint()..color = const Color(0xFFFFF3B0).withValues(alpha: 0.4 + sin(tempo * 20) * 0.06);
        final de = yy + 18, ate = c.y + 2;
        for (var ly = de; ly < ate; ly += _px * 2) {
          final f = (ly - de) / max(1, ate - de);
          final meia = ((10 + f * 16) / _px).round() * _px;
          g.drawRect(Rect.fromLTWH((o.x - meia).roundToDouble(), ly.roundToDouble(), meia * 2, _px * 2), tinta);
        }
      }
      _sprite(g, 'ovni', o.x, yy + 18);
    }
    if (q.paraquedas) _sprite(g, 'paraquedas', c.x, c.y - _alt - 2, giro: q.inclinacao, pivoY: c.y);
    final fum = Paint();
    for (final p in fumaca) {
      fum.color = corZ.withValues(alpha: p.vida * 0.8);
      g.drawRect(Rect.fromLTWH(p.x.roundToDouble(), p.y.roundToDouble(), _px, _px), fum);
    }
    if (!q.oculta) {
      _sprite(
        g,
        q.sprite,
        c.x,
        y,
        dir: q.dir,
        giro: q.inclinacao,
        escalaY: q.escalaY,
        pivoY: pivoY,
        vermelha: q.vermelha,
      );
    }
    if (q.caixa) _sprite(g, 'caixa', c.x, c.y + q.caixaY + 2);
    if (q.jetpack) {
      // Preso na traseira, por cima do corpo. Motor pegando: a chama engasga.
      final chama = q.ligado
          ? ((tempo * 14).floor() % 2 == 1 ? 'jetpack2' : 'jetpack1')
          : ((tempo * 9).floor() % 3 != 0 ? 'jetpack1' : 'jetpack2');
      _sprite(g, chama, c.x - q.dir * 24, c.y - 2, dir: q.dir, giro: q.inclinacao, pivoY: pivoY);
    }
    final cabecaX = c.x + q.dir * 10;
    final topo = c.y - _alt;
    if (q.zzz) {
      for (var i = 0; i < 3; i++) {
        final f = (tempo * 0.5 + i / 3) % 1;
        _sprite(g, 'z', cabecaX + q.dir * (8 + f * 14) + sin((f + i) * 6) * 3, topo + 10 - f * 26, alfa: 1 - f);
      }
    }
    if (q.coracao) {
      final f = min(1.0, c.t / 0.7);
      _sprite(g, 'coracao', cabecaX, topo - 2 - f * 14, alfa: 1 - f * 0.8);
    }
    if (q.exclamacao) {
      if (q.caixa) {
        _sprite(g, 'exclamacao', c.x, c.y - 36 - min(4, (c.t - 2.2) * 40));
      } else {
        _sprite(g, 'exclamacao', cabecaX + q.dir * 14, topo + 2);
      }
    }
    if (q.notas) {
      for (var i = 0; i < 2; i++) {
        final f = (tempo * 0.7 + i / 2) % 1;
        _sprite(g, 'nota', c.x + (i == 1 ? 1 : -1) * (14 + f * 8) + sin(f * 9) * 3, c.y - 44 - f * 18, alfa: 1 - f);
      }
    }
    if (q.veia) {
      // Veia saltando: pulsa, aumentando e diminuindo.
      final pulso = (tempo * 5).floor() % 2;
      _sprite(g, 'veia', cabecaX - q.dir * 6, topo + 6 + pulso, escalaY: pulso == 1 ? 1.15 : 0.9);
    }
    if (q.estrelas) {
      for (var i = 0; i < 3; i++) {
        final a = tempo * 4 + (i * pi * 2) / 3;
        _sprite(g, 'estrela', cabecaX + cos(a) * 14, topo + 4 + sin(a) * 4);
      }
    }
    if (q.poeira > 0) {
      final tinta = Paint()..color = corZ.withValues(alpha: q.poeira);
      final abre = (1 - q.poeira) * 22;
      for (var i = 0; i < 4; i++) {
        final yy = (c.y - 2 - i * 2 * (1 - q.poeira)).roundToDouble();
        g.drawRect(Rect.fromLTWH((c.x - 12 - abre - i * 4).roundToDouble(), yy, _px, _px), tinta);
        g.drawRect(Rect.fromLTWH((c.x + 12 + abre + i * 4).roundToDouble(), yy, _px, _px), tinta);
      }
    }
  }

  @override
  bool shouldRepaint(_PintorCapivara v) => true;
}
