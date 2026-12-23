// Nome da capivara, no estilo do nome dos jogadores do Minecraft: o que pode ser escrito e o desenho das letras.
import 'dart:math';

const nomeCapivaraMax = 16;

// Letras de pixel do nome dela. Cada caractere tem 11 linhas, de cima para baixo (2 de acento, 7 da letra e 2 abaixo
// da base); cada linha é um dígito na base 32 em que o bit menor é o pixel da esquerda.
const letrasCapivara = <String, String>{
  ' ': '00000000000',
  '!': '00111110100',
  '&': '004a4md9m00',
  "'": '00110000000',
  '+': '00044v44000',
  ',': '00000001110',
  '-': '00000v00000',
  '.': '00000001100',
  '0': '00ehpljhe00',
  '1': '00464444v00',
  '2': '00ehgc21v00',
  '3': '00ehgcghe00',
  '4': '008ca9v8800',
  '5': '00v1fgghe00',
  '6': '00c21fhhe00',
  '7': '00vg8444400',
  '8': '00ehhehhe00',
  '9': '00ehhug8600',
  '?': '00ehgc40400',
  'A': '00ehhvhhh00',
  'B': '00fhhfhhf00',
  'C': '00eh111he00',
  'D': '00fhhhhhf00',
  'E': '00v11f11v00',
  'F': '00v11f11100',
  'G': '00u11phhe00',
  'H': '00hhhvhhh00',
  'I': '00722222700',
  'J': '00ggggghe00',
  'K': '00h95359h00',
  'L': '00111111v00',
  'M': '00hrllhhh00',
  'N': '00hjlphhh00',
  'O': '00ehhhhhe00',
  'P': '00fhhf11100',
  'Q': '00ehhhl9m00',
  'R': '00fhhf59h00',
  'S': '00u11eggf00',
  'T': '00v44444400',
  'U': '00hhhhhhe00',
  'V': '00hhhhha400',
  'W': '00hhhllrh00',
  'X': '00hha4ahh00',
  'Y': '00hha444400',
  'Z': '00vg8421v00',
  '_': '000000000v0',
  'a': '0000eguhu00',
  'b': '0011djhhf00',
  'c': '0000eh1he00',
  'd': '00ggmphhu00',
  'e': '0000ehv1u00',
  'f': '00c2f222200',
  'g': '0000uhhugf0',
  'h': '0011djhhh00',
  'i': '00101111100',
  'j': '00g0ggghhe0',
  'k': '00119535900',
  'l': '00111111200',
  'm': '0000bllhh00',
  'n': '0000fhhhh00',
  'o': '0000ehhhe00',
  'p': '0000djhf110',
  'q': '0000mphugg0',
  'r': '0000dj11100',
  's': '0000u1egf00',
  't': '00227222400',
  'u': '0000hhhhu00',
  'v': '0000hhha400',
  'w': '0000hhllu00',
  'x': '0000ha4ah00',
  'y': '0000hhhugf0',
  'z': '0000v842v00',
  'À': '24ehhvhhh00',
  'Á': '84ehhvhhh00',
  'Â': '4aehhvhhh00',
  'Ã': 'm9ehhvhhh00',
  'Ä': 'a0ehhvhhh00',
  'Ç': '00eh111he42',
  'È': '24v11f11v00',
  'É': '84v11f11v00',
  'Ê': '4av11f11v00',
  'Ë': 'a0v11f11v00',
  'Ì': '12722222700',
  'Í': '42722222700',
  'Î': '25722222700',
  'Ï': '50722222700',
  'Ñ': 'm9hjlphhh00',
  'Ò': '24ehhhhhe00',
  'Ó': '84ehhhhhe00',
  'Ô': '4aehhhhhe00',
  'Õ': 'm9ehhhhhe00',
  'Ö': 'a0ehhhhhe00',
  'Ù': '24hhhhhhe00',
  'Ú': '84hhhhhhe00',
  'Û': '4ahhhhhhe00',
  'Ü': 'a0hhhhhhe00',
  'à': '0240eguhu00',
  'á': '0840eguhu00',
  'â': '04a0eguhu00',
  'ã': '0m90eguhu00',
  'ä': '0a00eguhu00',
  'ç': '0000eh1he42',
  'è': '0240ehv1u00',
  'é': '0840ehv1u00',
  'ê': '04a0ehv1u00',
  'ë': '0a00ehv1u00',
  'ì': '01202222200',
  'í': '04202222200',
  'î': '02502222200',
  'ï': '05002222200',
  'ñ': '0m90fhhhh00',
  'ò': '0240ehhhe00',
  'ó': '0840ehhhe00',
  'ô': '04a0ehhhe00',
  'õ': '0m90ehhhe00',
  'ö': '0a00ehhhe00',
  'ù': '0240hhhhu00',
  'ú': '0840hhhhu00',
  'û': '04a0hhhhu00',
  'ü': '0a00hhhhu00',
};

/// Só o que dá para desenhar, sem espaços sobrando.
String limparNomeCapivara(String? nome) {
  final texto = (nome ?? '').split('').where(letrasCapivara.containsKey).join().replaceAll(RegExp(' +'), ' ').trim();
  return texto.substring(0, min(nomeCapivaraMax, texto.length)).trim();
}

/// Os pixels acesos e a largura, em pixels da folha; a altura é sempre 11.
({int largura, List<(int, int)> pixels}) desenharNomeCapivara(String nome) {
  final pixels = <(int, int)>[];
  var x0 = 0;
  for (final letra in nome.split('')) {
    final linhas = [for (final d in letrasCapivara[letra]!.split('')) int.parse(d, radix: 32)];
    final larga = letra == ' ' ? 3 : linhas.reduce(max).bitLength;
    for (final (y, bits) in linhas.indexed) {
      for (var x = 0; x < larga; x++) {
        if (bits & (1 << x) != 0) pixels.add((x0 + x, y));
      }
    }
    x0 += larga + 1;
  }
  return (largura: max(0, x0 - 1), pixels: pixels);
}
