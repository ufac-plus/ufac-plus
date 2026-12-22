// Regras puras da aba Horários (issue #55, porte de iphone/web/src/lib/dominio/horarioHoje.js): em que fase o dia
// de hoje está e os textos de contagem. Nada de tela aqui, para testar com o relógio que quiser.
import 'dart:math';

import '../ui/formatos.dart';
import 'academico.dart';
import 'calendario_academico.dart';
import 'feriados.dart';

/// Até quantos minutos antes da aula o cartão Agora diz "Quase na hora".
const minutosPoucos = 15;

/// Vão entre aulas acima disto é "livre" (manhã e noite), não intervalo.
const limiteVao = 90;

int minutosDoDia(DateTime agora) => agora.hour * 60 + agora.minute;

List<Aula> ordenarAulas(Iterable<Aula> lista) =>
    [...lista]..sort((a, b) => a.inicioMin != b.inicioMin ? a.inicioMin - b.inicioMin : a.fimMin - b.fimMin);

/// "42 min", "1h40", "2h".
String duracaoTexto(int min) {
  final m = min < 0 ? 0 : min;
  return m < 60 ? '$m min' : formatarHoraMin(m);
}

/// Contagem com a unidade separada, para não parecer hora do relógio: "42 min", "1 h 03 min", "2 h".
String contagemTexto(int min) {
  final m = min < 0 ? 0 : min;
  if (m < 60) return '$m min';
  final h = '${m ~/ 60} h';
  return m % 60 == 0 ? h : '$h ${(m % 60).toString().padLeft(2, '0')} min';
}

double progressoDaAula(Aula aula, int minutos) {
  final total = aula.fimMin - aula.inicioMin;
  if (total <= 0) return 1;
  return ((minutos - aula.inicioMin) / total).clamp(0, 1).toDouble();
}

/// Um dia da agenda: as aulas que valem nele, ou o motivo de não haver aula.
class DiaDeAulas {
  const DiaDeAulas({required this.data, required this.lista, this.motivo, this.feriado = false, this.teriaAula = false});
  final DateTime data;
  final List<Aula> lista;

  /// Feriado, recesso, férias ou dia sem aula do calendário. Null se o dia é normal.
  final String? motivo;

  /// [motivo] é um feriado (e não o calendário da Ufac).
  final bool feriado;

  /// Haveria aula se não fosse o [motivo].
  final bool teriaAula;
}

/// [dias] dias a partir de hoje (14 para achar a aula do mesmo dia da semana seguinte).
List<DiaDeAulas> semanaDeAulas(List<Aula> aulas, DateTime agora, {int dias = 7}) => [
  for (var i = 0; i < dias; i++)
    () {
      final data = DateTime(agora.year, agora.month, agora.day + i);
      final doDia = ordenarAulas(aulas.where((a) => a.diaSemana == data.weekday && a.valeNoDia(data)));
      final motivo = motivoSemAula(data);
      return DiaDeAulas(
        data: data,
        lista: motivo == null ? doDia : const [],
        motivo: motivo,
        feriado: motivo != null && semAulaPorFeriado(data),
        teriaAula: motivo != null && doDia.isNotEmpty,
      );
    }(),
];

enum TipoFase { antes, poucos, intervalo, andamento, fim, feriado, recesso, livre }

class FaseDoDia {
  const FaseDoDia(this.tipo, {this.aula, this.falta = 0, this.resta = 0, this.progresso = 0, this.nome, this.teriaAula = false, this.proxima, this.dataProxima});
  final TipoFase tipo;

  /// A aula de agora (andamento) ou a próxima de hoje (antes, poucos, intervalo).
  final Aula? aula;

  /// Minutos até a próxima aula de hoje.
  final int falta;

  /// Minutos até o fim da aula em andamento, e quanto dela já passou (0 a 1).
  final int resta;
  final double progresso;

  /// Nome do feriado ou do recesso.
  final String? nome;
  final bool teriaAula;

  /// Nos dias sem mais aula hoje: a próxima nos 7 dias seguintes, se houver.
  final Aula? proxima;
  final DateTime? dataProxima;
}

/// A primeira aula nos 7 dias depois do dia [indice].
(Aula, DateTime)? proximaDepoisDoDia(List<DiaDeAulas> semana, int indice) {
  for (var i = indice + 1; i < semana.length && i <= indice + 7; i++) {
    if (semana[i].lista.isNotEmpty) return (semana[i].lista.first, semana[i].data);
  }
  return null;
}

/// Fase de HOJE (semana[0]) para o cartão Agora. Vão longo entre aulas (manhã e noite) volta a ser antes/poucos.
FaseDoDia faseDoDia(List<DiaDeAulas> semana, DateTime agora) {
  final hoje = semana.first;
  final m = minutosDoDia(agora);
  FaseDoDia semMais(TipoFase tipo, {String? nome, bool teriaAula = false}) {
    final p = proximaDepoisDoDia(semana, 0);
    return FaseDoDia(tipo, nome: nome, teriaAula: teriaAula, proxima: p?.$1, dataProxima: p?.$2);
  }

  if (hoje.motivo != null) {
    return semMais(hoje.feriado ? TipoFase.feriado : TipoFase.recesso, nome: hoje.motivo, teriaAula: hoje.teriaAula);
  }
  final lista = hoje.lista;
  if (lista.isEmpty) return semMais(TipoFase.livre);
  // Aulas sobrepostas (possível no professor): vale a que termina primeiro.
  final emCurso = lista.where((a) => a.inicioMin <= m && m < a.fimMin).toList()
    ..sort((a, b) => a.fimMin - b.fimMin);
  if (emCurso.isNotEmpty) {
    final a = emCurso.first;
    return FaseDoDia(TipoFase.andamento, aula: a, resta: a.fimMin - m, progresso: progressoDaAula(a, m));
  }
  final seguinte = lista.where((a) => a.inicioMin > m).firstOrNull;
  if (seguinte == null) return semMais(TipoFase.fim);
  final falta = seguinte.inicioMin - m;
  final anterior = lista.reversed.where((a) => a.fimMin <= m).firstOrNull;
  if (anterior != null && seguinte.inicioMin - anterior.fimMin <= limiteVao) {
    return FaseDoDia(TipoFase.intervalo, aula: seguinte, falta: falta);
  }
  return FaseDoDia(falta <= minutosPoucos ? TipoFase.poucos : TipoFase.antes, aula: seguinte, falta: falta);
}

enum EstadoAula { passada, agora, futura }

EstadoAula estadoDaAula(Aula aula, int minutos) => aula.fimMin <= minutos
    ? EstadoAula.passada
    : aula.inicioMin <= minutos
    ? EstadoAula.agora
    : EstadoAula.futura;

/// Texto do vão entre duas aulas na linha do tempo: "intervalo de 10 min", "livre por 9h20" ou, hoje dentro do vão
/// longo, "livre · próxima em 2 h".
String textoDoVao(int de, int ate, {int? agora}) {
  if (ate - de > limiteVao) {
    return agora != null && agora >= de && agora < ate
        ? 'livre · próxima em ${contagemTexto(ate - agora)}'
        : 'livre por ${duracaoTexto(ate - de)}';
  }
  return 'intervalo de ${duracaoTexto(ate - de)}';
}

/// Coluna de cada aula dentro do grupo das que se sobrepõem (professor com duas turmas no mesmo horário). Sem
/// sobreposição, todas ficam com 1 coluna. Na ordem de [ordenarAulas].
List<({Aula aula, int coluna, int colunas})> colunasDasAulas(List<Aula> lista) {
  final saida = <({Aula aula, int coluna, int colunas})>[];
  var grupo = <({Aula aula, int coluna})>[];
  var fins = <int>[];
  var fimDoGrupo = -1 << 30;
  void fechar() {
    for (final g in grupo) {
      saida.add((aula: g.aula, coluna: g.coluna, colunas: fins.length));
    }
    grupo = [];
    fins = [];
  }

  for (final a in ordenarAulas(lista)) {
    if (a.inicioMin >= fimDoGrupo) fechar();
    var coluna = fins.indexWhere((f) => f <= a.inicioMin);
    if (coluna < 0) {
      coluna = fins.length;
      fins.add(a.fimMin);
    } else {
      fins[coluna] = a.fimMin;
    }
    grupo.add((aula: a, coluna: coluna));
    if (a.fimMin > fimDoGrupo) fimDoGrupo = a.fimMin;
  }
  fechar();
  return saida;
}

class VaoDoDia {
  const VaoDoDia(this.de, this.ate, this.y0, this.y1, {required this.longo});
  final int de, ate;
  final double y0, y1;
  final bool longo;
}

/// Escala da linha do tempo por trechos (como o web app): aulas e intervalos curtos são proporcionais ([pxMin] por
/// minuto); vãos acima de [limiteVao] viram um trecho fixo ([vaoLongoPx]). Cada aula tem altura mínima
/// ([aulaMinPx]). Com [passadoAte] (minutos de hoje), o que já acabou fica só com a altura mínima, para a aula de
/// agora não ficar abaixo da dobra.
class EscalaDoDia {
  EscalaDoDia._(this.inicio, this.fim, this.altura, this._nos, this.vaos, this.horas);
  final int inicio, fim;
  final double altura;
  final List<(int, double)> _nos;
  final List<VaoDoDia> vaos;

  /// Horas cheias que cabem sem encavalar, com o y de cada uma.
  final List<({int min, double y})> horas;

  double y(num min) {
    if (min <= inicio) return 0;
    for (var k = 1; k < _nos.length; k++) {
      final (ta, ya) = _nos[k - 1];
      final (tb, yb) = _nos[k];
      if (min <= tb) return tb == ta ? yb : ya + (min - ta) / (tb - ta) * (yb - ya);
    }
    return altura;
  }

  static EscalaDoDia? de(
    List<Aula> lista, {
    double pxMin = 1.7,
    double vaoMinPx = 30,
    double vaoLongoPx = 64,
    double aulaMinPx = 64,
    int margemMin = 20,
    int? passadoAte,
  }) {
    final ordem = [for (final a in ordenarAulas(lista)) (inicio: a.inicioMin, fim: max(a.fimMin, a.inicioMin))];
    if (ordem.isEmpty) return null;
    // Blocos de aulas que se tocam ou se sobrepõem: dentro de um bloco o tempo é contínuo.
    final blocos = <({int inicio, int fim, List<({int inicio, int fim})> aulas})>[];
    for (final a in ordem) {
      if (blocos.isNotEmpty && a.inicio <= blocos.last.fim) {
        final u = blocos.removeLast();
        blocos.add((inicio: u.inicio, fim: max(u.fim, a.fim), aulas: [...u.aulas, a]));
      } else {
        blocos.add((inicio: a.inicio, fim: a.fim, aulas: [a]));
      }
    }
    final inicio = max(0, ((blocos.first.inicio - margemMin) / 60).floor() * 60);
    final fim = min(24 * 60, ((blocos.last.fim + margemMin) / 60).ceil() * 60);
    final nos = <(int, double)>[(inicio, 0)];
    final vaos = <VaoDoDia>[];
    final encolhidos = <(int, int)>[];
    var y = (blocos.first.inicio - inicio) * pxMin;
    for (var k = 0; k < blocos.length; k++) {
      final b = blocos[k];
      if (k > 0) {
        final anterior = blocos[k - 1];
        final vao = b.inicio - anterior.fim;
        final longo = vao > limiteVao;
        final y0 = y;
        y += longo ? vaoLongoPx : max(vao * pxMin, vaoMinPx);
        vaos.add(VaoDoDia(anterior.fim, b.inicio, y0, y, longo: longo));
      }
      final tempos = {for (final a in b.aulas) ...[a.inicio, a.fim]}.toList()..sort();
      final yDoTempo = {tempos.first: y};
      nos.add((tempos.first, y));
      if (tempos.length == 1) {
        y += aulaMinPx;
        nos.add((tempos.first, y));
      }
      for (var t = 1; t < tempos.length; t++) {
        final t0 = tempos[t - 1], t1 = tempos[t];
        final encolhe = passadoAte != null && t1 <= passadoAte;
        var h = encolhe ? 0.0 : (t1 - t0) * pxMin;
        for (final a in b.aulas) {
          if (a.fim == t1) h = max(h, aulaMinPx - (y - yDoTempo[a.inicio]!));
        }
        if (encolhe) encolhidos.add((t0, t1));
        y += h;
        yDoTempo[t1] = y;
        nos.add((t1, y));
      }
    }
    y += (fim - blocos.last.fim) * pxMin;
    nos.add((fim, y));
    final escala = EscalaDoDia._(inicio, fim, y, nos, vaos, []);
    bool foraDeEscala(int t) =>
        vaos.any((v) => v.longo && t > v.de && t < v.ate) || encolhidos.any((e) => t > e.$1 && t < e.$2);
    for (var t = inicio; t <= fim; t += 60) {
      if (foraDeEscala(t)) continue;
      final yh = escala.y(t);
      if (escala.horas.isNotEmpty && yh - escala.horas.last.y < 18) continue;
      escala.horas.add((min: t, y: yh));
    }
    return escala;
  }
}
