// Calendário acadêmico da graduação (issue #16): lista local, conferida no PDF oficial.
// Fonte: Calendário Acadêmico 2026.2 e 2027.1 – Cursos de Graduação, aprovado pela Resolução Consu nº 296,
// de 29/09/2026 (publicado em 29/09/2026). Se a Ufac reprogramar, a lista muda numa versão nova do app.
// Não inventar datas: só o que está no PDF. Ver docs/decisoes.md.

import 'feriados.dart';

const urlCalendarioAcademico =
    'https://www.ufac.br/site/academico/calendario-academico/calendarios-academicos-antigos/'
    'calendario-academico-2026-2027-cursos-de-graduacao.pdf';
const fonteCalendario = 'Calendário Acadêmico da Graduação, Resolução Consu nº 296/2026';
final conferidoCalendario = DateTime(2026, 12, 8);

enum TipoEtapa {
  /// Data ou período de algo que a pessoa faz ou acompanha (matrícula, aulas, exames).
  marco,

  /// Prazo com fim: além da véspera do início, avisa na véspera do último dia.
  prazo,

  /// Dia sem aula marcado no calendário da Ufac.
  semAula,

  /// Recesso ou férias: intervalo sem aulas, com aviso na véspera. O PDF não usa a palavra "férias" para
  /// alunos; o intervalo sai das datas dele (fim dos exames, recesso, retorno e início do semestre).
  ferias,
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
EtapaCalendario _ferias(String nome, DateTime inicio, DateTime fim) =>
    EtapaCalendario(nome, inicio, fim, TipoEtapa.ferias);
EtapaCalendario _semAula(String nome, DateTime inicio, [DateTime? fim]) =>
    EtapaCalendario(nome, inicio, fim, TipoEtapa.semAula);

final semestresCalendario = [
  SemestreCalendario('2026-2', [
    _prazo('Pedido de matrícula no Portal do Aluno', _d(15, 10, 2026), _d(19, 10, 2026)),
    _prazo('Trancamento de matrícula', _d(21, 10, 2026), _d(23, 12, 2026)),
    EtapaCalendario('Início das aulas', _d(26, 10, 2026)),
    _prazo('Ajuste de matrícula', _d(26, 10, 2026), _d(30, 10, 2026)),
    _semAula('Dia do Servidor Público', _d(28, 10, 2026)),
    _ferias('Recesso acadêmico', _d(23, 12, 2026), _d(2, 1, 2027)),
    // Janeiro tem 0 dia letivo e o "Retorno às aulas" é em 16/02.
    _ferias('Férias', _d(3, 1, 2027), _d(15, 2, 2027)),
    EtapaCalendario('Início do Período Letivo Especial (PLE 2027)', _d(4, 1, 2027)),
    _semAula('Carnaval', _d(8, 2, 2027), _d(10, 2, 2027)),
    EtapaCalendario('Volta às aulas', _d(16, 2, 2027)),
    _semAula('Dia Internacional da Mulher', _d(8, 3, 2027)),
    _semAula('Não letivo (aprovado no Consu)', _d(27, 3, 2027)),
    EtapaCalendario('Fim das aulas', _d(30, 4, 2027)),
    EtapaCalendario('Exames finais', _d(3, 5, 2027), _d(5, 5, 2027)),
  ]),
  SemestreCalendario('2027-1', [
    _prazo('Pedido de matrícula no Portal do Aluno', _d(26, 4, 2027), _d(30, 4, 2027)),
    // Entre o fim dos exames de 2026-2 (05/05) e o início de 2027-1 (13/05).
    _ferias('Férias', _d(6, 5, 2027), _d(12, 5, 2027)),
    EtapaCalendario('Início das aulas', _d(13, 5, 2027)),
    _prazo('Ajuste de matrícula', _d(13, 5, 2027), _d(19, 5, 2027)),
    _prazo('Trancamento de matrícula', _d(13, 5, 2027), _d(15, 7, 2027)),
    _semAula('Corpus Christi', _d(27, 5, 2027), _d(28, 5, 2027)),
    EtapaCalendario('Fim das aulas', _d(17, 9, 2027)),
    EtapaCalendario('Exames finais', _d(18, 9, 2027), _d(21, 9, 2027)),
  ]),
  SemestreCalendario('2027-2', [
    _prazo('Pedido de matrícula no Portal do Aluno', _d(13, 9, 2027), _d(17, 9, 2027)),
    // Entre o fim dos exames de 2027-1 (21/09) e o início de 2027-2 (27/09).
    _ferias('Férias', _d(22, 9, 2027), _d(26, 9, 2027)),
    EtapaCalendario('Início das aulas', _d(27, 9, 2027)),
    _prazo('Ajuste de matrícula', _d(27, 9, 2027), _d(30, 9, 2027)),
    // O PDF diz "no 1º semestre" nesta linha (erro de cópia): fica só "Trancamento de matrícula".
    _prazo('Trancamento de matrícula', _d(27, 9, 2027), _d(3, 12, 2027)),
    _semAula('Dia do Servidor Público', _d(28, 10, 2027)),
    _ferias('Recesso acadêmico', _d(20, 12, 2027), _d(2, 1, 2028)),
    // Janeiro de 2028 tem 25 dias letivos: as aulas voltam na segunda, 03/01.
    EtapaCalendario('Volta às aulas', _d(3, 1, 2028)),
    EtapaCalendario('Fim das aulas', _d(19, 2, 2028)),
    EtapaCalendario('Prazo final dos exames', _d(23, 2, 2028)),
  ]),
];

/// Todas as etapas, de todos os semestres, em ordem de data (empate: a que acaba antes vem primeiro).
List<(SemestreCalendario, EtapaCalendario)> etapasEmOrdem([List<SemestreCalendario>? lista]) {
  final todas = [
    for (final s in lista ?? semestresCalendario)
      for (final e in s.etapas) (s, e),
  ];
  todas.sort((a, b) {
    final c = a.$2.inicio.compareTo(b.$2.inicio);
    return c != 0 ? c : a.$2.fim.compareTo(b.$2.fim);
  });
  return todas;
}

DateTime _soDia(DateTime d) => DateTime(d.year, d.month, d.day);

/// O semestre que ainda não acabou (contando os exames). Null depois do último da lista.
SemestreCalendario? semestreAtual(DateTime agora, [List<SemestreCalendario>? lista]) {
  final hoje = _soDia(agora);
  for (final s in lista ?? semestresCalendario) {
    if (!s.ultimoDia.isBefore(hoje)) return s;
  }
  return null;
}

/// O motivo de não haver aula no dia, segundo o calendário da Ufac: dia sem aula, recesso acadêmico ou
/// férias. Null se o calendário não diz nada.
String? semAulaNoCalendario(DateTime dia, [List<SemestreCalendario>? lista]) {
  final d = _soDia(dia);
  for (final s in lista ?? semestresCalendario) {
    for (final e in s.etapas) {
      final pausa = e.tipo == TipoEtapa.ferias;
      if (e.tipo != TipoEtapa.semAula && !pausa) continue;
      // O que está dentro de outro período (Carnaval no meio das férias) vale pelo próprio nome.
      if (pausa && s.etapas.any((o) => o.tipo == TipoEtapa.semAula && !d.isBefore(o.inicio) && !d.isAfter(o.fim))) {
        continue;
      }
      if (!d.isBefore(e.inicio) && !d.isAfter(e.fim)) return e.nome;
    }
  }
  return null;
}

/// Por que não há aula no dia: feriado da lista do app, ou dia sem aula, recesso ou férias do calendário da Ufac
/// (issue #46). Null se há aula. Ponto facultativo não conta: pode haver aula.
String? motivoSemAula(DateTime dia) {
  final d = _soDia(dia);
  if (semAulaPorFeriado(d)) return feriadosDoAno(d.year).firstWhere((f) => f.data == d).nome;
  return semAulaNoCalendario(d);
}

bool semAula(DateTime dia) => motivoSemAula(dia) != null;

class AvisoCalendario {
  const AvisoCalendario(this.titulo, this.texto);
  final String titulo, texto;
}

String _diaMes(DateTime d) => '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}';

/// "26/10" ou "13/05 a 19/05".
String periodoCurto(EtapaCalendario e) => e.periodo ? '${_diaMes(e.inicio)} a ${_diaMes(e.fim)}' : _diaMes(e.inicio);

DateTime _maisDias(DateTime d, int n) => DateTime(d.year, d.month, d.day + n);

EtapaCalendario? _feriasDoDia(DateTime dia, List<SemestreCalendario> lista) {
  final d = _soDia(dia);
  for (final s in lista) {
    for (final e in s.etapas) {
      if (e.tipo == TipoEtapa.ferias && !d.isBefore(e.inicio) && !d.isAfter(e.fim)) return e;
    }
  }
  return null;
}

/// Recesso ou férias em curso, ou que começam em até [dias] dias (issue #62). Períodos colados (recesso até 02/01,
/// férias a partir de 03/01) contam como um só, e [volta] é o primeiro dia depois do último. [nome] é o do período
/// de hoje ou, antes de começar, o do primeiro.
({String nome, DateTime inicio, DateTime volta})? pausaDeAulas(
  DateTime agora, {
  int dias = 7,
  List<SemestreCalendario>? lista,
}) {
  final l = lista ?? semestresCalendario;
  DateTime? inicio;
  for (var i = 0; i <= dias && inicio == null; i++) {
    if (_feriasDoDia(_maisDias(agora, i), l) != null) inicio = _maisDias(agora, i);
  }
  if (inicio == null) return null;
  while (_feriasDoDia(_maisDias(inicio!, -1), l) != null) {
    inicio = _maisDias(inicio, -1);
  }
  var volta = _maisDias(inicio, 1);
  while (_feriasDoDia(volta, l) != null) {
    volta = _maisDias(volta, 1);
  }
  final nome = (_feriasDoDia(agora, l) ?? _feriasDoDia(inicio, l))!.nome;
  return (nome: nome, inicio: inicio, volta: volta);
}

/// Aviso da véspera para a Início: começo de qualquer etapa e último dia de um prazo. O recesso e as férias vêm
/// primeiro, com a volta às aulas, e o prazo que acaba no mesmo dia vira uma frase do texto (issue #62, como o web
/// app). Dias sem aula ficam com o aviso de feriado; o calendário não repete.
AvisoCalendario? avisoCalendario(DateTime agora, [List<SemestreCalendario>? lista]) {
  final amanha = DateTime(agora.year, agora.month, agora.day + 1);
  final semestres = lista ?? semestresCalendario;
  final pausa = pausaDeAulas(agora, dias: 1, lista: semestres);
  if (pausa != null && pausa.inicio == amanha) {
    final recesso = pausa.nome.toLowerCase().contains('recesso');
    final prazos = [
      for (final s in semestres)
        for (final e in s.etapas)
          if (e.tipo == TipoEtapa.prazo && e.fim == amanha) e.nome,
    ];
    return AvisoCalendario(
      recesso ? 'Amanhã começa o ${pausa.nome.toLowerCase()}' : 'Amanhã começam as férias',
      'Hoje é o último dia antes ${recesso ? 'do recesso' : 'das férias'}. As aulas voltam em ${_diaMes(pausa.volta)}.'
      '${prazos.isEmpty ? '' : ' Amanhã também é o último dia: ${prazos.join(', ')}.'}',
    );
  }
  for (final s in semestres) {
    for (final e in s.etapas) {
      // Férias coladas no recesso já foram avisadas junto.
      if (e.tipo == TipoEtapa.semAula || e.tipo == TipoEtapa.ferias) continue;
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
