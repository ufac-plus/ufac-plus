// Ícones de traço arredondado do web app (iphone/web/src/ui/icones.js), desenhados aqui com o mesmo desenho
// (24×24, traço 1,9): a barra de abas e a carteirinha ficam iguais nas duas versões.
import 'package:flutter/material.dart';

/// Lê o atributo `d` de um caminho SVG (M, L, H, V, C, S, A e Z, absolutos e relativos).
Path caminhoSvg(String d) {
  final path = Path();
  final tokens = RegExp(r'[MmLlHhVvCcSsAaZz]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?').allMatches(d).map((m) => m[0]!).toList();
  var i = 0;
  var cmd = '';
  var x = 0.0, y = 0.0, x0 = 0.0, y0 = 0.0;
  double? cx2, cy2; // último ponto de controle (para S)
  double n() => double.parse(tokens[i++]);
  bool numero() => i < tokens.length && !RegExp(r'^[A-Za-z]$').hasMatch(tokens[i]);
  while (i < tokens.length) {
    if (!numero()) cmd = tokens[i++];
    final rel = cmd == cmd.toLowerCase();
    final dx = rel ? x : 0.0, dy = rel ? y : 0.0;
    switch (cmd.toUpperCase()) {
      case 'M':
        x = n() + dx;
        y = n() + dy;
        x0 = x;
        y0 = y;
        path.moveTo(x, y);
        cmd = rel ? 'l' : 'L'; // pares seguintes são linhas
        cx2 = null;
      case 'L':
        x = n() + dx;
        y = n() + dy;
        path.lineTo(x, y);
        cx2 = null;
      case 'H':
        x = n() + dx;
        path.lineTo(x, y);
        cx2 = null;
      case 'V':
        y = n() + dy;
        path.lineTo(x, y);
        cx2 = null;
      case 'C':
        final a1 = n() + dx, b1 = n() + dy, a2 = n() + dx, b2 = n() + dy;
        x = n() + dx;
        y = n() + dy;
        path.cubicTo(a1, b1, a2, b2, x, y);
        cx2 = a2;
        cy2 = b2;
      case 'S':
        final a1 = cx2 == null ? x : 2 * x - cx2, b1 = cy2 == null ? y : 2 * y - cy2;
        final a2 = n() + dx, b2 = n() + dy;
        x = n() + dx;
        y = n() + dy;
        path.cubicTo(a1, b1, a2, b2, x, y);
        cx2 = a2;
        cy2 = b2;
      case 'A':
        final rx = n(), ry = n(), rot = n();
        final grande = n() != 0, horario = n() != 0;
        x = n() + dx;
        y = n() + dy;
        path.arcToPoint(Offset(x, y), radius: Radius.elliptical(rx, ry), rotation: rot, largeArc: grande, clockwise: horario);
        cx2 = null;
      case 'Z':
        path.close();
        x = x0;
        y = y0;
        cx2 = null;
      default:
        i++;
    }
  }
  return path;
}

Path _retangulo(double x, double y, double l, double a, double r) =>
    Path()..addRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, y, l, a), Radius.circular(r)));

Path _circulo(double cx, double cy, double r) => Path()..addOval(Rect.fromCircle(center: Offset(cx, cy), radius: r));

/// Os desenhos, no quadro 24×24.
final iconesTraco = <String, List<Path>>{
  'abaInicio': [caminhoSvg('M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z')],
  'abaHorarios': [_retangulo(3.5, 5, 17, 15.5, 3), caminhoSvg('M3.5 10h17M8 3v4M16 3v4')],
  'abaNotas': [caminhoSvg('M5 20V10M12 20V4M19 20v-7')],
  'abaRu': [caminhoSvg('M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2.5 1.5-3.5 4-3.5 7h3.5')],
  'relatorios': [
    caminhoSvg('M7 3.5h7l4.5 4.5v12.5H7z'),
    caminhoSvg('M14 3.5V8h4.5'),
    caminhoSvg('M9.5 13h6M9.5 16.5h4'),
  ],
  'livro': [caminhoSvg('M4.5 5.5c2.5-1 5-1 7.5.5v14c-2.5-1.5-5-1.5-7.5-.5zM19.5 5.5c-2.5-1-5-1-7.5.5v14c2.5-1.5 5-1.5 7.5-.5z')],
  'grupo': [
    _circulo(9, 9, 3),
    _circulo(17, 10, 2.5),
    caminhoSvg('M3.5 19c.5-3 2.8-4.5 5.5-4.5s5 1.5 5.5 4.5M15 15c2.5 0 4.5 1 5 3.5'),
  ],
  'quadroSemana': [_retangulo(3.5, 4.5, 17, 15.5, 3), caminhoSvg('M3.5 9.5h17M9.2 9.5V20M14.8 9.5V20')],
  'engrenagem': [
    caminhoSvg(
      'M10.16 5.35L10.44 2.93L13.56 2.93L13.84 5.35L15.4 6L17.31 4.49L19.51 6.69L18 8.6L18.65 10.16L21.07 10.44'
      'L21.07 13.56L18.65 13.84L18 15.4L19.51 17.31L17.31 19.51L15.4 18L13.84 18.65L13.56 21.07L10.44 21.07'
      'L10.16 18.65L8.6 18L6.69 19.51L4.49 17.31L6 15.4L5.35 13.84L2.93 13.56L2.93 10.44L5.35 10.16L6 8.6'
      'L4.49 6.69L6.69 4.49L8.6 6z',
    ),
    _circulo(12, 12, 2.9),
  ],
};

/// Ícone de traço do web app. A cor vem do IconTheme (a barra de abas pinta o ativo).
class IconeTraco extends StatelessWidget {
  const IconeTraco(this.nome, {super.key, this.tamanho});
  final String nome;
  final double? tamanho;

  @override
  Widget build(BuildContext context) {
    final tema = IconTheme.of(context);
    final lado = tamanho ?? tema.size ?? 24;
    return SizedBox.square(
      dimension: lado,
      child: CustomPaint(painter: _PintorTraco(iconesTraco[nome]!, tema.color ?? Colors.black)),
    );
  }
}

class _PintorTraco extends CustomPainter {
  _PintorTraco(this.caminhos, this.cor);
  final List<Path> caminhos;
  final Color cor;

  @override
  void paint(Canvas canvas, Size size) {
    final escala = size.width / 24;
    canvas.scale(escala);
    final tinta = Paint()
      ..color = cor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.9
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    for (final p in caminhos) {
      canvas.drawPath(p, tinta);
    }
  }

  @override
  bool shouldRepaint(_PintorTraco v) => v.cor != cor || v.caminhos != caminhos;
}

/// Carteirinha desenhada (faixa, foto com o perfil de uma capivara e linhas de texto), nas cores do perfil: o lugar
/// da miniatura quando a carteira guardada é um PDF (web app 1.19 e 1.20).
class Carteirinha extends StatelessWidget {
  const Carteirinha({super.key, required this.base, required this.faixa, required this.claro});
  final Color base, faixa, claro;

  @override
  Widget build(BuildContext context) => AspectRatio(
    aspectRatio: 64 / 44,
    child: CustomPaint(painter: _PintorCarteirinha(base, faixa, claro)),
  );
}

final _capivaraDaFoto = caminhoSvg(
  'M7 38v-4c0-4.5 1-8.2 2.9-11-.6-1.6 0-3.1 1.3-3.1 1 0 1.6.7 1.7 1.5 2.2-.4 4.5-.3 6.6.2 2.4.6 3.8 1.8 3.8 3.9'
  'v2.7c0 2.1-1.3 3.2-3.4 3.2-.9 0-1.7 0-2.4.2 2.8 1 4.6 3.2 5.1 6.4z',
);
final _linhasDaCarteirinha = caminhoSvg('M31.5 20.5h24M31.5 27.5h18M31.5 34.5h10');

class _PintorCarteirinha extends CustomPainter {
  _PintorCarteirinha(this.base, this.faixa, this.claro);
  final Color base, faixa, claro;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 64, size.height / 44);
    final p = Paint();
    canvas.drawRect(const Rect.fromLTWH(0, 0, 64, 44), p..color = base);
    canvas.drawRect(const Rect.fromLTWH(0, 7, 64, 4), p..color = faixa);
    canvas.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(7, 15.5, 18, 22), const Radius.circular(3)), p..color = claro);
    canvas.save();
    canvas.clipRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(7, 15.5, 18, 22), const Radius.circular(3)));
    canvas.drawPath(_capivaraDaFoto, p..color = base);
    canvas.restore();
    canvas.drawCircle(const Offset(15.3, 24.2), .85, p..color = claro);
    canvas.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(21.05, 24.35, .9, 1.8), const Radius.circular(.45)), p..color = claro);
    canvas.drawPath(
      _linhasDaCarteirinha,
      Paint()
        ..color = claro
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.6
        ..strokeCap = StrokeCap.round,
    );
  }

  @override
  bool shouldRepaint(_PintorCarteirinha v) => v.base != base || v.faixa != faixa || v.claro != claro;
}

