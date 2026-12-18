import 'dart:convert';

// Chamada do professor feita no app (decisão de Arthur, 10/12/2026). O app lê a página oficial da aula,
// mostra os alunos numa tela própria e, ao lançar, usa as funções da própria página para montar o envio
// (sem cliques simulados, que foi o que falhou em 11/11). Depois relê a página e confere aluno por aluno.

/// Situação de um aluno num período (hora-aula), como a página marca na classe da célula.
enum Presenca { presente, ausente, branco, justificada }

class AlunoChamada {
  const AlunoChamada({
    required this.id,
    required this.nome,
    required this.periodos,
    this.situacao,
    this.faltas,
  });

  final String id, nome;
  final String? situacao;

  /// Total de faltas na disciplina, como a página mostra.
  final int? faltas;

  /// Período (1, 2, …) → situação.
  final Map<int, Presenca> periodos;

  /// Falta justificada em todos os períodos: o app mostra, mas não deixa trocar.
  bool get justificado => periodos.isNotEmpty && periodos.values.every((p) => p == Presenca.justificada);
}

class ChamadaAula {
  const ChamadaAula({required this.alunos, required this.periodos, required this.permiteAlteracao});

  final List<AlunoChamada> alunos;
  final List<int> periodos;

  /// false: o portal não deixa mais alterar esta chamada (fora do período de lançamento).
  final bool permiteAlteracao;

  /// Já tem chamada salva (ninguém em branco).
  bool get lancada => alunos.every((a) => a.periodos.values.every((p) => p != Presenca.branco));
}

/// O que o professor marcou: id do aluno → período → presente?
typedef Marcacao = Map<String, Map<int, bool>>;

/// Ponto de partida da tela: o que a página já tem; quem está em branco começa como presente.
Marcacao marcacaoInicial(ChamadaAula chamada) => {
  for (final a in chamada.alunos)
    if (!a.justificado)
      a.id: {
        for (final e in a.periodos.entries)
          if (e.value != Presenca.justificada) e.key: e.value != Presenca.ausente,
      },
};

/// Script que roda na página oficial da aula: troca as células pelo que o professor marcou, registra os
/// períodos com a função da página (`controleDePeriodosModificados`), monta o envio com `prepareCommand` e
/// envia o formulário da página. Devolve "enviado:N" (N campos) ou "erro:motivo"; em erro, nada é enviado.
String scriptLancarChamada(Marcacao marcacao) {
  final mapa = jsonEncode({
    for (final a in marcacao.entries) a.key: {for (final p in a.value.entries) '${p.key}': p.value},
  });
  return '''
(function () {
  try {
    if (typeof prepareCommand !== 'function' || typeof controleDePeriodosModificados !== 'function') return 'erro:pagina';
    if (typeof getAuxJS === 'function' && String(getAuxJS('permiteAlteracao')) === 'false') return 'erro:bloqueada';
    var form = document.querySelector('form#horaAulaCommand');
    if (!form) return 'erro:pagina';
    var marcar = $mapa;
    var PRES = 'aluno-presente-local', AUS = 'aluno-ausente-local', BRANCO = 'aluno-branco-local';
    var periodos = {};
    for (var aluno in marcar) {
      for (var p in marcar[aluno]) {
        var cel = document.querySelector('div[aluno="' + aluno + '"][periodo="' + p + '"]');
        if (!cel) return 'erro:aluno';
        if (cel.classList.contains('aluno-ad-local')) continue;
        if (!cel.classList.contains('periodoLocal')) return 'erro:bloqueada';
        cel.classList.remove(PRES, AUS, BRANCO);
        cel.classList.add(marcar[aluno][p] ? PRES : AUS);
        periodos[cel.getAttribute('periodo')] = true;
      }
    }
    var esperado = 0;
    for (var per in periodos) {
      var celulas = document.querySelectorAll('div.periodoLocal[periodo="' + per + '"]');
      for (var i = 0; i < celulas.length; i++) {
        var c = celulas[i];
        if (!c.classList.contains('aluno-ad-local') && !(c.getAttribute('aluno') in marcar)) return 'erro:aluno';
      }
      esperado += celulas.length * 2;
      controleDePeriodosModificados(per);
    }
    if (esperado === 0) return 'erro:vazio';
    var brancos = prepareCommand();
    if (brancos && brancos.length > 0) return 'erro:branco';
    var campos = document.querySelectorAll('#camposFrequencia input').length;
    if (campos !== esperado) return 'erro:campos';
    if (window.jQuery) { window.jQuery(form).submit(); } else { form.submit(); }
    return 'enviado:' + campos;
  } catch (e) {
    return 'erro:script';
  }
})();
''';
}

/// Alunos cuja situação lida depois do envio não bate com o que o professor marcou.
List<AlunoChamada> divergencias(ChamadaAula lida, Marcacao marcacao) {
  final porId = {for (final a in lida.alunos) a.id: a};
  final erradas = <AlunoChamada>[];
  for (final m in marcacao.entries) {
    final aluno = porId[m.key];
    if (aluno == null) continue; // saiu da turma: não há o que conferir
    final ok = m.value.entries.every((p) {
      final estado = aluno.periodos[p.key];
      if (estado == Presenca.justificada) return true;
      return estado == (p.value ? Presenca.presente : Presenca.ausente);
    });
    if (!ok) erradas.add(aluno);
  }
  return erradas;
}
