// Capivara mascote por cima da Início (issue #58), em 16 bits: fica de pé na borda
// de cima do cartão de identificação, voa pela tela quando é jogada e reage a toque, arrasto e sacudida do celular.
// A lógica (estados, física e poses) fica em data/capivara.dart e é testada lá.
import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import '../data/capivara.dart';
import '../data/nome_capivara.dart';
import '../data/preferencias.dart';
import '../theme/app_cores.dart';
import '../theme/app_medidas.dart';
import 'capivara_sprites.dart';
import 'componentes.dart';

const _celula = 56.0; // px de cada quadro da folha
const _meio = 28.0; // coluna do meio do quadro
const _pes = 52.0; // linha do chão dentro do quadro
const _escalaIdeal = 75 / _celula; // o quadro fica com uns 75 px na tela
const _paraquedasAcima = 29.0; // o paraquedas fica 29 px acima do quadro dela
const _discoBase = 38.0; // linha da base do disco no quadro dele
const _larguraToque = 64.0;
const _alturaToque = 50.0;
const _arrastoMin = 6.0; // px até o toque virar arrasto

/// Folga extra acima do cartão onde ela senta: somada ao espaço entre cartões, cabe a capivara e a área de toque dela.
/// Com nome, abre mais um espaço para a plaquinha acima da cabeça.
double espacoDaCapivara({required bool comNome}) => _alturaToque - AppMedidas.entreCartoes + (comNome ? 14 : 0);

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
  static ui.Image? _folha;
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
  void initState() {
    super.initState();
    if (_folha == null) _carregarFolha();
  }

  Future<void> _carregarFolha() async {
    final dados = await rootBundle.load('assets/capivara.png');
    final codec = await ui.instantiateImageCodec(dados.buffer.asUint8List());
    final quadro = await codec.getNextFrame();
    codec.dispose();
    _folha = quadro.image;
    if (mounted) setState(() {});
  }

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
    _c?.calma = MediaQuery.disableAnimationsOf(context);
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
    return Poleiro(x: r.right - 56, y: r.top + 1, min: r.left + 34, max: r.right - 34);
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
      _moverParticulas(c, dt);
    }
    setState(() {});
  }

  void _moverParticulas(Capivara c, double dt) {
    if (c.modo == 'jetpack' && c.t >= jetpackIgnicao) {
      _fumaca.add(_Particula(c.x - c.dir * 18 + (_sorte.nextDouble() - 0.5) * 8, c.y - 19, 1));
    }
    if (c.modo == 'brava' && _sorte.nextDouble() < 9 * dt) {
      _fumaca.add(_Particula(c.x + c.dir * 8 + (_sorte.nextDouble() - 0.5) * 20, c.y - 44, 0.8, sobe: true));
    }
    for (final p in _fumaca) {
      p.vida -= dt * 1.8;
      p.y += (p.sobe ? -48 : 72) * dt; // vapor da raiva sobe; fumaça do jetpack desce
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
    if (_arrastando) moverCapivara(c, p.dx, p.dy, (e.timeStamp - _tToque).inMicroseconds / 1e6);
    _tToque = e.timeStamp;
    setState(() {});
  }

  void _soltou(PointerEvent e, {required bool cancelou}) {
    final c = _c;
    if (c == null || e.pointer != _id) return;
    if (_arrastando) {
      soltarCapivara(c, parado: (e.timeStamp - _tToque).inMilliseconds > 80);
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
    final altura = c != null && c.noAr ? 62.0 : _alturaToque; // no ar o corpo fica mais alto no quadro
    return Stack(
      key: _palco,
      children: [
        widget.child,
        if (visivel) ...[
          Positioned.fill(
            child: IgnorePointer(
              child: RepaintBoundary(
                child: CustomPaint(
                  painter: _PintorCapivara(
                    c,
                    _folha,
                    _tempo,
                    context.cores.secundario,
                    _fumaca,
                    MediaQuery.devicePixelRatioOf(context),
                    Preferencias.instancia.nomeCapivara,
                  ),
                ),
              ),
            ),
          ),
          if (!c.sumida)
            Positioned(
              left: c.x - _larguraToque / 2,
              top: c.y - altura,
              width: _larguraToque,
              height: altura + 4,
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

/// Cada enfeite desenhado uma vez (1 unidade por pixel) e carimbado sempre.
final _carimbos = <String, (ui.Picture, Size)>{};

(ui.Picture, Size) _enfeite(String nome, Color? cor) => _carimbos.putIfAbsent('$nome|${cor?.toARGB32()}', () {
  final linhas = enfeitesCapivara[nome]!;
  final gravador = ui.PictureRecorder();
  final canvas = Canvas(gravador);
  final tinta = Paint()..isAntiAlias = false;
  for (var y = 0; y < linhas.length; y++) {
    for (var x = 0; x < linhas[y].length; x++) {
      final ch = linhas[y][x];
      if (ch == '.') continue;
      tinta.color = cor ?? paletaCapivara[ch]!;
      canvas.drawRect(Rect.fromLTWH(x.toDouble(), y.toDouble(), 1, 1), tinta);
    }
  }
  return (gravador.endRecording(), Size(linhas[0].length.toDouble(), linhas.length.toDouble()));
});

/// A plaquinha com o nome: letra clara num fundo cinza translúcido, 11 px da folha de altura.
(String, ui.Picture, double)? _placa;

(ui.Picture, double) _placaDe(String nome) {
  if (_placa case (final n, final img, final larga) when n == nome) return (img, larga);
  final d = desenharNomeCapivara(nome);
  final larga = d.largura + 6.0;
  final gravador = ui.PictureRecorder();
  final g = Canvas(gravador)
    ..drawRect(
      Rect.fromLTWH(0, 0, larga, 11),
      Paint()
        ..color = const Color(0x993C3C42)
        ..isAntiAlias = false,
    );
  final tinta = Paint()
    ..isAntiAlias = false
    ..color = const Color(0xFFFFFFFF);
  for (final (x, y) in d.pixels) {
    g.drawRect(Rect.fromLTWH(x + 3, y.toDouble(), 1, 1), tinta);
  }
  final img = gravador.endRecording();
  _placa = (nome, img, larga);
  return (img, larga);
}

// O nome sobe um pouco quando algo aparece logo acima da cabeça dela.
const _nomeSobe = {'tonta': 12.0, 'brava': 10.0, 'acordando': 14.0, 'ovni': 14.0, 'caixa': 14.0};

// Luzinhas dos dois lados dela quando está feliz: distância do meio, altura acima das patas e atraso.
const _luzes = [(-40, 40, 0.0), (40, 34, 0.22), (-34, 14, 0.44), (36, 10, 0.12), (-46, 26, 0.32), (47, 22, 0.52)];
const _bocejo = ['letraU', 'letraA', 'letraA', 'letraH'];

class _PintorCapivara extends CustomPainter {
  _PintorCapivara(this.c, this.folha, this.tempo, this.corZ, this.fumaca, this.dpr, this.nome)
    : escala = _escalaPara(dpr);
  final Capivara c;
  final ui.Image? folha;
  final double tempo;
  final Color corZ;
  final List<_Particula> fumaca;
  final double dpr;
  final String nome;

  /// px de tela por pixel da folha.
  final double escala;

  // Cada pixel da folha ocupa um número inteiro de pixels do aparelho, para o desenho não ficar torto.
  static double _escalaPara(double dpr) {
    final inteira = max(1, (_escalaIdeal * dpr).round()) / dpr;
    return (inteira - _escalaIdeal).abs() < 0.25 ? inteira : _escalaIdeal;
  }

  double _noPixel(double v) => (v * dpr).round() / dpr;

  void _celulaEm(Canvas g, String anim, double t, double x, double y, [double alfa = 1]) {
    final img = folha;
    if (img == null) return;
    final a = animacoesCapivara[anim]!;
    g.drawImageRect(
      img,
      Rect.fromLTWH(a.quadroEm(t) * _celula, a.linha * _celula, _celula, _celula),
      Rect.fromLTWH(x, y, _celula, _celula),
      Paint()
        ..color = Color.fromRGBO(0, 0, 0, alfa)
        ..filterQuality = FilterQuality.none
        ..isAntiAlias = false,
    );
  }

  /// Enfeite solto na tela (nunca espelhado), centrado em x e com a base em y.
  void _solto(Canvas g, String nome, double x, double y, {double alfa = 1, Color? cor, double tamanho = 1}) {
    if (alfa <= 0) return;
    final (img, tam) = _enfeite(nome, cor);
    final e = escala * tamanho;
    g.save();
    g.translate(_noPixel(x - tam.width * e / 2), _noPixel(y - tam.height * e));
    g.scale(e);
    if (alfa < 1) {
      g.saveLayer(Offset.zero & tam, Paint()..color = Color.fromRGBO(0, 0, 0, alfa));
      g.drawPicture(img);
      g.restore();
    } else {
      g.drawPicture(img);
    }
    g.restore();
  }

  void _feixe(Canvas g, Ovni o, double y) {
    // Em degraus, mais largo embaixo.
    final fundo = c.poleiro.y;
    final degrau = _noPixel(escala * 3);
    final tinta = Paint()
      ..isAntiAlias = false
      ..color = const Color(0xFFFFF3B0).withValues(alpha: 0.45 + sin(tempo * 20) * 0.06);
    for (var ly = _noPixel(y); ly < fundo; ly += degrau) {
      final meia = _noPixel(16 + (ly - y) / max(1, fundo - y) * 20);
      g.drawRect(Rect.fromLTWH(_noPixel(o.x) - meia, ly, meia * 2, min(degrau, fundo - ly)), tinta);
    }
  }

  void _corpo(Canvas g, Size size, PoseCapivara p) {
    g.save();
    if (c.modo == 'abduzida') {
      // Só aparece da barriga do disco para baixo: some para dentro dele.
      g.clipRect(Rect.fromLTRB(0, c.ovni!.y - 12, size.width, size.height));
    }
    // Daqui para dentro, tudo em pixels da folha, com o mesmo giro, espelho e achatamento.
    g.translate(_noPixel(c.x), _noPixel(c.y + p.desloca) - p.pivo * escala);
    if (p.giro != 0) g.rotate(p.giro);
    g.scale(c.dir * escala, escala * p.achata);
    g.translate(-_meio, p.pivo - _pes);
    if (c.modo == 'paraquedas') _celulaEm(g, 'paraquedasObjeto', 0, 0, -_paraquedasAcima);
    _celulaEm(g, p.anim, p.t, 0, 0);
    if (c.modo == 'jetpack') {
      // Preso na traseira, por cima do corpo. Motor pegando: a chama engasga.
      if (c.t >= jetpackIgnicao || (tempo * 9).floor() % 3 == 0) {
        g.save();
        g.translate(10, 32);
        g.drawPicture(_enfeite((tempo * 14).floor() % 2 == 1 ? 'chama1' : 'chama2', null).$1);
        g.restore();
      }
      g.translate(10, 22);
      g.drawPicture(_enfeite('jetpack', null).$1);
    }
    g.restore();
  }

  /// Nome acima da cabeça. Nunca espelha nem gira.
  void _desenharNome(Canvas g, Size size, double x, double base) {
    if (nome.isEmpty) return;
    final (img, larga) = _placaDe(nome);
    final w = larga * escala;
    g.save();
    g.translate(_noPixel(max(4, min(size.width - 4 - w, x - w / 2))), _noPixel(base - 11 * escala));
    g.scale(escala);
    g.drawPicture(img);
    g.restore();
  }

  void _cena(Canvas g, Size size, List<ItemCena> itens) {
    for (final i in itens) {
      g.save();
      g.translate(_noPixel(i.x), _noPixel(i.y));
      g.scale(i.dir * escala, escala);
      _celulaEm(g, i.anim, i.t, -_meio, -_pes, i.alfa);
      g.restore();
    }
    // Ela mesma é sempre a última antes das setas; na paciência só há figurinhas.
    const corpos = {'agachada', 'arranque', 'speedrun', 'comecome', 'parada'};
    for (final i in itens.reversed) {
      if (!corpos.contains(i.anim)) continue;
      final (hx, hy) = animacoesCapivara[i.anim]!.cabeca;
      _desenharNome(g, size, i.x + i.dir * (hx - _meio) * escala, i.y + (hy - _pes) * escala - 3);
      break;
    }
  }

  @override
  void paint(Canvas g, Size size) {
    if (cenaCapivara(c) case final itens?) {
      _cena(g, size, itens);
      return;
    }
    final p = poseCapivara(c, tempo);
    final o = c.ovni;
    final yDisco = o == null ? 0.0 : o.y + sin(tempo * 3) * 2;
    if (o != null && (c.modo == 'ovni' ? c.t >= discoDesce : !o.sumiu)) _feixe(g, o, yDisco);

    final px = _noPixel(escala * 2);
    final tinta = Paint()..isAntiAlias = false;
    for (final f in fumaca) {
      tinta.color = corZ.withValues(alpha: f.vida.clamp(0, 1) * 0.8);
      g.drawRect(Rect.fromLTWH(_noPixel(f.x), _noPixel(f.y), px, px), tinta);
    }

    if (!c.sumida) _corpo(g, size, p);
    if (o != null) {
      g.save();
      g.translate(_noPixel(o.x), _noPixel(yDisco));
      g.scale(escala);
      _celulaEm(g, 'disco', tempo, -_meio, -_discoBase);
      g.restore();
    }
    _enfeites(g, size, p);

    if (p.poeira > 0) {
      final abre = (1 - p.poeira) * 20;
      tinta.color = corZ.withValues(alpha: p.poeira);
      for (final lado in [-1, 1]) {
        for (var i = 0; i < 4; i++) {
          final x = _noPixel(c.x + lado * (24 + abre + i * 5));
          g.drawRect(Rect.fromLTWH(x, _noPixel(c.y - px - i * 2.5 * (1 - p.poeira)), px, px), tinta);
        }
      }
    }
  }

  void _enfeites(Canvas g, Size size, PoseCapivara p) {
    final (hx, hy) = animacoesCapivara[p.anim]!.cabeca;
    final cabecaX = c.x + c.dir * (hx - _meio) * escala;
    final topo = c.y + (hy - _pes) * escala;
    if (c.modo != 'abduzida') _desenharNome(g, size, cabecaX, topo - 3 - (_nomeSobe[c.modo] ?? 0));
    switch (c.modo) {
      case 'feliz':
        // Cada luz acende, cresce e apaga, uma depois da outra.
        for (final (dx, alto, atraso) in _luzes) {
          final f = (c.t - atraso) / 0.6;
          if (f <= 0 || f >= 1) continue;
          final grande = f > 0.25 && f < 0.75;
          _solto(g, grande ? 'brilho2' : 'brilho1', c.x + dx, c.poleiro.y - alto + (grande ? 6 : 3));
        }
        if (c.coracao) {
          final f = min(1.0, c.t / duracaoCapivara['feliz']!);
          _solto(g, 'coracao', cabecaX, topo - 2 - f * 14, alfa: 1 - f * f * 0.8);
        }
      case 'bocejo':
        // "UAAH" saindo da boca, uma letra por vez. Lê-se da esquerda para a direita dos dois lados.
        final passo = 6 * escala, palavra = passo * (_bocejo.length - 1);
        final inicio = max(8.0, min(size.width - 8 - palavra, c.dir > 0 ? c.x + 30 : c.x - 30 - palavra));
        for (var i = 0; i < _bocejo.length; i++) {
          final t = c.t - 0.35 - i * 0.16;
          if (t < 0) break;
          final longe = c.dir > 0 ? i : _bocejo.length - 1 - i;
          final alfa = ((1.75 - c.t) * 4).clamp(0.0, 1.0);
          _solto(g, _bocejo[i], inicio + i * passo, c.y - 34 - longe * 3 - t * 5, alfa: alfa);
        }
      case 'dormindo':
        for (var i = 0; i < 3; i++) {
          final f = c.calma ? 0.2 + i * 0.25 : (c.t * 0.4 + i / 3) % 1;
          final alfa = min(1.0, (1 - f) * 1.6);
          _solto(g, 'z', cabecaX + c.dir * (8 + f * 16), topo + 2 - f * 30, alfa: alfa, cor: corZ);
        }
      case 'acordando':
        _solto(g, 'exclamacao', cabecaX - c.dir * 14, topo - 2);
      case 'ovni' when p.anim == 'assustada':
        _solto(g, 'exclamacao', cabecaX - c.dir * 14, topo - 2);
      case 'caixa' when c.t > 1.5 && c.t < 2.5:
        _solto(g, 'exclamacao', c.x, topo - 3 - min(5, (c.t - 1.5) * 50));
      case 'danca':
        for (var i = 0; i < 2; i++) {
          final f = (c.t * 0.7 + i / 2) % 1;
          _solto(g, 'nota', c.x + (i == 1 ? 1 : -1) * (26 + f * 8), topo + 14 - f * 24, alfa: 1 - f);
        }
      case 'brava':
        // Veia saltando: pulsa, aumentando e diminuindo.
        _solto(g, 'veia', cabecaX - c.dir * 18, topo + 2, tamanho: (c.t * 5).floor() % 2 == 1 ? 1 : 0.85);
      case 'tonta':
        for (var i = 0; i < 3; i++) {
          final a = c.t * 4 + i * pi * 2 / 3;
          _solto(g, 'estrela', cabecaX + cos(a) * 20, topo + 4 + sin(a) * 5);
        }
    }
  }

  @override
  bool shouldRepaint(_PintorCapivara v) => true;
}
