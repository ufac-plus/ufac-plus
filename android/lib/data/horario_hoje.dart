// Regras puras da aba Horários (issue #55, porte de iphone/web/src/lib/dominio/horarioHoje.js): em que fase o dia
// de hoje está e os textos de contagem. Nada de tela aqui, para testar com o relógio que quiser.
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
