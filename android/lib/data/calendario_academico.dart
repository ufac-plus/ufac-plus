// Calendário acadêmico da graduação (issue #16): lista local, conferida no PDF oficial.
// Fonte: Calendário Acadêmico 2026.2 e 2027.1 – Cursos de Graduação, aprovado pela Resolução Consu nº 296,
// de 29/09/2026 (publicado em 29/09/2026). Se a Ufac reprogramar, a lista muda numa versão nova do app.
// Não inventar datas: só o que está no PDF. Ver docs/decisoes.md.

const urlCalendarioAcademico =
    'https://www.ufac.br/site/academico/calendario-academico/calendarios-academicos-antigos/'
    'calendario-academico-2026-2027-cursos-de-graduacao.pdf';
const fonteCalendario = 'Calendário Acadêmico da Graduação, Resolução Consu nº 296/2026';
final conferidoCalendario = DateTime(2026, 11, 28);

enum TipoEtapa {
  /// Data ou período de algo que a pessoa faz ou acompanha (matrícula, aulas, exames).
  marco,

  /// Prazo com fim: além da véspera do início, avisa na véspera do último dia.
  prazo,

  /// Dia sem aula marcado no calendário da Ufac.
  semAula,
}

class EtapaCalendario {
  EtapaCalendario(this.nome, this.inicio, [DateTime? fim, this.tipo = TipoEtapa.marco]) : fim = fim ?? inicio;
  final String nome;
  final DateTime inicio, fim; // fim incluído
  final TipoEtapa tipo;

  bool get periodo => fim != inicio;
}

class SemestreCalendario {
  const SemestreCalendario(this.nome, this.etapas);
  final String nome; // ex.: 2026-2
  final List<EtapaCalendario> etapas;

  DateTime get primeiroDia => etapas.map((e) => e.inicio).reduce((a, b) => a.isBefore(b) ? a : b);
  DateTime get ultimoDia => etapas.map((e) => e.fim).reduce((a, b) => a.isAfter(b) ? a : b);
}

DateTime _d(int dia, int mes, int ano) => DateTime(ano, mes, dia);

EtapaCalendario _prazo(String nome, DateTime inicio, DateTime fim) => EtapaCalendario(nome, inicio, fim, TipoEtapa.prazo);
EtapaCalendario _semAula(String nome, DateTime inicio, [DateTime? fim]) =>
    EtapaCalendario(nome, inicio, fim, TipoEtapa.semAula);

final semestresCalendario = [
  SemestreCalendario('2026-2', [
    _prazo('Pedido de matrícula no Portal do Aluno', _d(15, 10, 2026), _d(19, 10, 2026)),
    _prazo('Trancamento de matrícula', _d(21, 10, 2026), _d(23, 12, 2026)),
    EtapaCalendario('Início das aulas', _d(26, 10, 2026)),
    _prazo('Ajuste de matrícula', _d(26, 10, 2026), _d(30, 10, 2026)),
    _semAula('Dia do Servidor Público', _d(28, 10, 2026)),
    EtapaCalendario('Recesso acadêmico', _d(23, 12, 2026), _d(2, 1, 2027)),
    EtapaCalendario('Volta às aulas', _d(16, 2, 2027)),
    _semAula('Carnaval', _d(8, 2, 2027), _d(10, 2, 2027)),
    _semAula('Dia Internacional da Mulher', _d(8, 3, 2027)),
    _semAula('Não letivo (aprovado no Consu)', _d(27, 3, 2027)),
    EtapaCalendario('Fim das aulas', _d(30, 4, 2027)),
    EtapaCalendario('Exames finais', _d(3, 5, 2027), _d(5, 5, 2027)),
  ]),
  SemestreCalendario('2027-1', [
    _prazo('Pedido de matrícula no Portal do Aluno', _d(26, 4, 2027), _d(30, 4, 2027)),
    EtapaCalendario('Início das aulas', _d(13, 5, 2027)),
    _prazo('Ajuste de matrícula', _d(13, 5, 2027), _d(19, 5, 2027)),
    _prazo('Trancamento de matrícula', _d(13, 5, 2027), _d(15, 7, 2027)),
    _semAula('Corpus Christi', _d(27, 5, 2027), _d(28, 5, 2027)),
    EtapaCalendario('Fim das aulas', _d(17, 9, 2027)),
    EtapaCalendario('Exames finais', _d(18, 9, 2027), _d(21, 9, 2027)),
  ]),
  SemestreCalendario('2027-2', [
    _prazo('Pedido de matrícula no Portal do Aluno', _d(13, 9, 2027), _d(17, 9, 2027)),
    EtapaCalendario('Início das aulas', _d(27, 9, 2027)),
    _prazo('Ajuste de matrícula', _d(27, 9, 2027), _d(30, 9, 2027)),
    // O PDF diz "no 1º semestre" nesta linha (erro de cópia): fica só "Trancamento de matrícula".
    _prazo('Trancamento de matrícula', _d(27, 9, 2027), _d(3, 12, 2027)),
    _semAula('Dia do Servidor Público', _d(28, 10, 2027)),
    EtapaCalendario('Recesso acadêmico', _d(20, 12, 2027), _d(2, 1, 2028)),
    EtapaCalendario('Fim das aulas', _d(19, 2, 2028)),
    EtapaCalendario('Prazo final dos exames', _d(23, 2, 2028)),
  ]),
];

DateTime _soDia(DateTime d) => DateTime(d.year, d.month, d.day);

/// O semestre que ainda não acabou (contando os exames). Null depois do último da lista.
SemestreCalendario? semestreAtual(DateTime agora, [List<SemestreCalendario>? lista]) {
  final hoje = _soDia(agora);
  for (final s in lista ?? semestresCalendario) {
    if (!s.ultimoDia.isBefore(hoje)) return s;
  }
  return null;
}

/// O motivo de não haver aula no dia, segundo o calendário da Ufac: dia sem aula, recesso acadêmico ou o
/// intervalo entre o recesso e a "Volta às aulas". Null se o calendário não diz nada.
String? semAulaNoCalendario(DateTime dia, [List<SemestreCalendario>? lista]) {
  final d = _soDia(dia);
  for (final s in lista ?? semestresCalendario) {
    for (final e in s.etapas) {
      final recesso = e.nome.startsWith('Recesso');
      if (e.tipo != TipoEtapa.semAula && !recesso) continue;
      var fim = e.fim;
      if (recesso) {
        final volta = s.etapas.where((v) => v.nome == 'Volta às aulas').firstOrNull;
        if (volta != null) fim = DateTime(volta.inicio.year, volta.inicio.month, volta.inicio.day - 1);
      }
      // O que está dentro de outro período (Carnaval no meio do recesso) vale pelo próprio nome.
      if (recesso && s.etapas.any((o) => o.tipo == TipoEtapa.semAula && !d.isBefore(o.inicio) && !d.isAfter(o.fim))) {
        continue;
      }
      if (!d.isBefore(e.inicio) && !d.isAfter(fim)) return e.nome;
    }
  }
  return null;
}

class AvisoCalendario {
  const AvisoCalendario(this.titulo, this.texto);
  final String titulo, texto;
}

String _diaMes(DateTime d) => '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}';

/// "26/10" ou "13/05 a 19/05".
String periodoCurto(EtapaCalendario e) => e.periodo ? '${_diaMes(e.inicio)} a ${_diaMes(e.fim)}' : _diaMes(e.inicio);

/// Aviso da véspera para a Início: começo de qualquer etapa e último dia de um prazo.
/// Dias sem aula ficam com o aviso de feriado; o calendário não repete.
AvisoCalendario? avisoCalendario(DateTime agora, [List<SemestreCalendario>? lista]) {
  final amanha = DateTime(agora.year, agora.month, agora.day + 1);
  for (final s in lista ?? semestresCalendario) {
    for (final e in s.etapas) {
      if (e.tipo == TipoEtapa.semAula) continue;
      if (e.inicio == amanha) {
        return e.periodo
            ? AvisoCalendario('Amanhã começa: ${e.nome}', 'Vai até ${_diaMes(e.fim)}. Calendário acadêmico ${s.nome}.')
            : AvisoCalendario('Amanhã: ${e.nome}', 'Calendário acadêmico ${s.nome}.');
      }
      if (e.tipo == TipoEtapa.prazo && e.fim == amanha) {
        return AvisoCalendario('Amanhã é o último dia: ${e.nome}', 'Calendário acadêmico ${s.nome}.');
      }
    }
  }
  return null;
}
