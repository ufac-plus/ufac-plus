// Capivara 8-bit em cima do cartão de identificação (issue #58). Respeita "Remover animações" do Android: aí ela
// fica sentada, parada.
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import '../data/capivara.dart';
import '../theme/app_cores.dart';
import 'capivara_sprites.dart';

/// Tamanho de cada pixel do desenho, em px lógicos.
const _px = 2.5;
const _larguraSprite = 24 * _px;

/// Espaço acima do cartão para ela ficar em pé.
const alturaCapivara = 21 * _px;

/// Põe a capivara em cima de [cartao]. O espaço de cima ([alturaCapivara]) é reservado.
class ComCapivara extends StatelessWidget {
  const ComCapivara({super.key, required this.cartao});

  final Widget cartao;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, limites) => Stack(
      clipBehavior: Clip.none,
      children: [
        Padding(padding: const EdgeInsets.only(top: alturaCapivara), child: cartao),
        Positioned(
          left: 0,
          right: 0,
          top: 0,
          height: alturaCapivara,
          child: _Mascote(largura: limites.maxWidth),
        ),
      ],
    ),
  );
}

class _Mascote extends StatefulWidget {
  const _Mascote({required this.largura});
  final double largura;

  @override
  State<_Mascote> createState() => _MascoteState();
}

class _MascoteState extends State<_Mascote> with SingleTickerProviderStateMixin {
  late final Capivara _c = Capivara(min: _min, max: _max, x: _max - 20);
  late final Ticker _ticker = createTicker(_quadro);
  Duration _ultimo = Duration.zero;

  double get _min => 16 + _larguraSprite / 2;
  double get _max => widget.largura - 16 - _larguraSprite / 2;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final calma = MediaQuery.disableAnimationsOf(context);
    if (calma && _ticker.isActive) _ticker.stop();
    if (!calma && !_ticker.isActive) {
      _ultimo = Duration.zero;
      _ticker.start();
    }
  }

  @override
  void didUpdateWidget(_Mascote antigo) {
    super.didUpdateWidget(antigo);
    _c.limites(_min, _max);
  }

  void _quadro(Duration agora) {
    final dt = _ultimo == Duration.zero ? 0.0 : (agora - _ultimo).inMicroseconds / 1e6;
    _ultimo = agora;
    if (dt <= 0) return;
    final antes = (_c.sprite, _c.x, _c.y, _c.extra);
    _c.passo(dt.clamp(0, 0.1));
    if ((_c.sprite, _c.x, _c.y, _c.extra) != antes) setState(() {});
    // Dormindo não muda nada: o relógio para (bateria) até alguém tocar nela.
    if (_c.parada) _ticker.stop();
  }

  void _mexer(VoidCallback acao) {
    setState(acao);
    if (!_ticker.isActive && !MediaQuery.disableAnimationsOf(context)) {
      _ultimo = Duration.zero;
      _ticker.start();
    }
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final calma = MediaQuery.disableAnimationsOf(context);
    final esquerda = _c.x - _larguraSprite / 2;
    final topo = alturaCapivara - 21 * _px + _c.y;
    return Stack(
      clipBehavior: Clip.none,
      children: [
        Positioned(
          left: esquerda,
          top: topo,
          child: Semantics(
            label: 'Capivara, mascote do app',
            button: true,
            onTapHint: 'fazer carinho',
            child: GestureDetector(
              onTap: calma ? null : () => _mexer(_c.tocar),
              onPanStart: calma ? null : (_) => _mexer(_c.pegar),
              onPanUpdate: calma
                  ? null
                  : (d) => setState(() => _c.arrastar(_c.x + d.delta.dx, _c.y + d.delta.dy)),
              onPanEnd: calma ? null : (_) => _mexer(_c.soltar),
              child: CustomPaint(
                size: const Size(_larguraSprite, 21 * _px),
                painter: _Pintor(_c.sprite, _c.extra, _c.dir, context.cores.secundario),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _Pintor extends CustomPainter {
  _Pintor(this.sprite, this.extra, this.dir, this.corZ);
  final String sprite;
  final String? extra;
  final int dir;
  final Color corZ;

  void _desenhar(Canvas canvas, List<String> linhas, Offset origem, {bool espelhar = false}) {
    final tinta = Paint()..isAntiAlias = false;
    final largura = linhas.fold(0, (m, l) => l.length > m ? l.length : m);
    for (var y = 0; y < linhas.length; y++) {
      final l = linhas[y];
      for (var x = 0; x < l.length; x++) {
        final cor = l[x] == 'z' ? corZ : paletaCapivara[l[x]];
        if (cor == null) continue;
        final px = espelhar ? largura - 1 - x : x;
        canvas.drawRect(Rect.fromLTWH(origem.dx + px * _px, origem.dy + y * _px, _px + 0.3, _px + 0.3), tinta..color = cor);
      }
    }
  }

  @override
  void paint(Canvas canvas, Size size) {
    final corpo = spritesCapivara[sprite]!;
    // Alinha as patas embaixo da caixa: desenhos mais baixos (deitada) também encostam no poleiro.
    final y0 = size.height - corpo.length * _px;
    _desenhar(canvas, corpo, Offset(0, y0), espelhar: dir < 0);
    final e = extra == null ? null : spritesCapivara[extra!];
    if (e == null) return;
    if (extra == 'paraquedas') {
      _desenhar(canvas, e, Offset(0, y0 - e.length * _px + 4 * _px));
    } else {
      final dx = dir > 0 ? size.width - 2 * _px : 0.0;
      _desenhar(canvas, e, Offset(dx - (dir > 0 ? 4 * _px : 0), y0 - e.length * _px));
    }
  }

  @override
  bool shouldRepaint(_Pintor velho) =>
      velho.sprite != sprite || velho.extra != extra || velho.dir != dir || velho.corZ != corZ;
}
