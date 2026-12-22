// Grade completa (issue #61, porte de iphone/web/src/lib/dominio/gradeCompleta.js): a semana normal de aulas, dia
// por dia, e as faltas de cada disciplina para a aba Horários. Nada de tela aqui.
import '../config.dart';
import 'academico.dart';
import 'faltas_anotadas.dart';
import 'horario_hoje.dart';

const _nomesDias = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

class DisciplinaNaGrade {
  DisciplinaNaGrade(this.disciplina, {this.valeDe, this.comecaEm});
  final String disciplina;
  final DateTime? valeDe;

  /// Turma que ainda vai começar.
  final DateTime? comecaEm;
  final List<({int inicioMin, int fimMin})> horarios = [];
}

class DiaDaGrade {
  const DiaDaGrade(this.diaSemana, this.nome, {required this.hoje, required this.disciplinas});
  final int diaSemana;
  final String nome;
  final bool hoje;
  final List<DisciplinaNaGrade> disciplinas;
}

DateTime _dia(DateTime d) => DateTime(d.year, d.month, d.day);

/// Segunda a sexta (sábado e domingo só com aula), sem olhar feriado nem recesso: responde "que aula eu tenho na
/// quinta?" mesmo nas férias. Turma que já acabou fica de fora; a que vai começar traz [DisciplinaNaGrade.comecaEm].
/// Os blocos da mesma disciplina no dia ficam juntos.
List<DiaDaGrade> gradeDaSemana(List<Aula> aulas, DateTime agora) {
  final hoje = _dia(agora);
  final vigentes = ordenarAulas(aulas.where((a) => a.valeAte == null || !_dia(a.valeAte!).isBefore(hoje)));
  return [
    for (var dia = 1; dia <= 7; dia++)
      () {
        final porDisciplina = <String, DisciplinaNaGrade>{};
        for (final a in vigentes.where((a) => a.diaSemana == dia)) {
          final comecaEm = a.valeDe != null && _dia(a.valeDe!).isAfter(hoje) ? a.valeDe : null;
          final chave = '${nomeDeDisciplinaComparavel(a.disciplina)}|${comecaEm ?? ''}';
          porDisciplina
              .putIfAbsent(chave, () => DisciplinaNaGrade(a.disciplina, valeDe: a.valeDe, comecaEm: comecaEm))
              .horarios
              .add((inicioMin: a.inicioMin, fimMin: a.fimMin));
        }
        return DiaDaGrade(dia, _nomesDias[dia - 1], hoje: dia == agora.weekday, disciplinas: porDisciplina.values.toList());
      }(),
  ].where((d) => d.diaSemana <= 5 || d.disciplinas.isNotEmpty).toList();
}

/// Por que não há número de faltas.
enum SemFaltas {
  /// Notas não lidas neste semestre (ou lidas antes de a turma começar).
  abrir,

  /// A disciplina não está nas Notas.
  ausente,

  /// O portal ainda não informa faltas.
  naoLancadas,
}

/// Notas lidas antes de a turma começar são do semestre passado: não servem para ela (disciplina refeita).
bool _notasDeAntes(DateTime? lidasEm, DateTime? valeDe) =>
    lidasEm != null && valeDe != null && _dia(lidasEm).isBefore(_dia(valeDe));

SemFaltas faltasSemNumero(List<NotasDisciplina>? notas, DateTime? lidasEm, String disciplina, DateTime? valeDe) {
  if (notas == null || _notasDeAntes(lidasEm, valeDe)) return SemFaltas.abrir;
  return notasDaDisciplina(notas, disciplina) == null ? SemFaltas.ausente : SemFaltas.naoLancadas;
}

const textoSemFaltas = {
  SemFaltas.abrir: 'Abra a aba Notas para as faltas aparecerem aqui.',
  SemFaltas.ausente: 'Não achei esta disciplina nas suas Notas.',
  SemFaltas.naoLancadas: 'O portal ainda não informa faltas desta disciplina.',
};

/// As faltas da turma nas Notas salvas e nas anotadas: a mesma conta da aba Notas. [restantes] é null se não der
/// para afirmar. Null quando ninguém informou faltas ainda.
({SituacaoFaltas situacao, int? restantes})? faltasDaDisciplina({
  required List<NotasDisciplina>? notas,
  required DateTime? lidasEm,
  required String? semestre,
  required String disciplina,
  DateTime? valeDe,
  List<AnotacaoFalta> Function(String? semestre, String disciplina)? anotacoes,
}) {
  if (_notasDeAntes(lidasEm, valeDe)) return null;
  final d = notasDaDisciplina(notas, disciplina);
  if (d == null) return null;
  final anotadas = anotacoes?.call(semestre, d.disciplina) ?? const <AnotacaoFalta>[];
  if (faltasCombinadas(d.faltas, anotadas) == null) return null;
  final s = situacaoFaltas(faltasConsideradas(d, anotadas), cargaHoraria: d.cargaHoraria, permitidasSemCarga: limiteFaltas);
  if (s == null) return null;
  return (situacao: s, restantes: disciplinaEncerrada(d.situacao) ? null : faltasQueCabem(s));
}

/// "4 de 16 faltas · cabem mais 12".
String textoDasFaltas(({SituacaoFaltas situacao, int? restantes}) f) {
  final s = f.situacao;
  if (s.nivel == NivelFaltas.limite && s.faltas > s.permitidas) {
    return '${s.faltas} faltas, passou do limite de ${s.permitidas}${s.estimado ? ' · limite estimado' : ''}';
  }
  final r = f.restantes;
  final extra = s.estimado
      ? 'limite estimado'
      : r == null
      ? ''
      : r == 0
      ? 'nenhuma sobrando'
      : r == 1
      ? 'cabe mais 1'
      : 'cabem mais $r';
  return '${s.faltas} de ${s.permitidas} faltas${extra.isEmpty ? '' : ' · $extra'}';
}
