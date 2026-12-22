// Notas novas desde a última leitura (issue #52, como o web app): compara o quadro lido agora com o que já estava
// salvo no celular. Nada é lido a mais nem sai do celular; a primeira leitura (ou um semestre novo) nunca conta.
import 'academico.dart';

/// Número quando der ("6,50" e "6.5" são o mesmo), senão o texto sem espaços sobrando. Vazio e "—" viram null.
Object? _normal(String valor) {
  final n = lerNumero(valor);
  if (n != null) return n;
  final t = valor.replaceAll(RegExp(r'\s+'), ' ').trim();
  return t.isEmpty || t == '—' || t == '-' ? null : t;
}

/// Os valores de nota de uma disciplina, por rótulo: o total de cada avaliação, cada linha do resumo e a média.
/// As faltas ficam de fora: o aviso fala de nota.
Map<String, Object?> valoresDeNota(NotasDisciplina d) => {
  for (final n in d.notas) 'nota:${n.rotulo.trim().toLowerCase()}': _normal(n.total),
  for (final r in d.resumo) 'resumo:${r.rotulo.trim().toLowerCase()}': _normal(r.valor),
  'media': _normal(d.media),
};

/// Disciplinas (como o portal escreve agora) com nota nova ou diferente. Nota que sumiu não é novidade. Semestre
/// diferente, leitura anterior ausente ou disciplina que não existia antes também não contam.
List<String> disciplinasComNovidade(
  String? semestreAntes,
  List<NotasDisciplina>? antes,
  String semestreAgora,
  List<NotasDisciplina> agora,
) {
  if (semestreAntes == null || antes == null || semestreAntes != semestreAgora) return const [];
  final velhas = {for (final d in antes) nomeDeDisciplinaComparavel(d.disciplina): valoresDeNota(d)};
  return [
    for (final d in agora)
      if (velhas[nomeDeDisciplinaComparavel(d.disciplina)] case final v?)
        if (valoresDeNota(d).entries.any((e) => e.value != null && e.value != v[e.key])) d.disciplina,
  ];
}

/// Título da faixa da Início. Null quando não há novidade.
String? textoNovidades(List<String> disciplinas) => disciplinas.isEmpty
    ? null
    : disciplinas.length == 1
    ? 'Nova nota em ${disciplinas.first}'
    : 'Notas novas em ${disciplinas.length} disciplinas';
