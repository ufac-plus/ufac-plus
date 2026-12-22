import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'academico.dart';

// Faltas anotadas pelo aluno (issue #33, paridade com o iPhone 1.11): para professores que fazem a chamada no papel
// e só lançam no portal no fim do semestre. Ficam só no celular, no cofre, por semestre e disciplina.
// "Limpar dados salvos" não apaga (não vêm da Ufac, não dá para ler de novo); "Sair" apaga, como todo o resto.

/// O portal lança uma falta por hora-aula; mais de 8 num dia não existe.
const maximoFaltasPorDia = 8;

/// Hora-aula de 50 min: o portal conta uma falta por período (P1, P2…) da chamada.
const _minutosHoraAula = 50;

/// Uma anotação: um dia e quantas faltas (horas-aula) nele.
class AnotacaoFalta {
  const AnotacaoFalta(this.data, this.quantidade);

  /// Só o dia (meia-noite).
  final DateTime data;
  final int quantidade;

  Map<String, Object> paraMapa() => {'data': _iso(data), 'quantidade': quantidade};

  static AnotacaoFalta? deMapa(Map<String, dynamic> m) {
    final d = DateTime.tryParse(m['data'] as String? ?? '');
    final q = m['quantidade'];
    if (d == null || q is! int) return null;
    return AnotacaoFalta(DateTime(d.year, d.month, d.day), q);
  }
}

String _iso(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

int totalAnotado(Iterable<AnotacaoFalta>? anotacoes) =>
    (anotacoes ?? const <AnotacaoFalta>[]).fold(0, (soma, a) => soma + (a.quantidade > 0 ? a.quantidade : 0));

enum OrigemFaltas { portal, anotadas }

class FaltasCombinadas {
  const FaltasCombinadas({required this.portal, required this.anotadas, required this.origem});

  /// Null quando o portal ainda não publica faltas ("", "–").
  final int? portal;
  final int anotadas;
  final OrigemFaltas origem;

  int get consideradas => origem == OrigemFaltas.portal ? portal! : anotadas;
}

/// Vale o maior entre o portal e as anotações: quando o professor lança, as mesmas faltas entram no portal, e
/// somar contaria cada uma duas vezes. Empate fica com o portal, que é o número oficial. Null sem nenhum dos dois.
FaltasCombinadas? faltasCombinadas(String faltasPortal, Iterable<AnotacaoFalta>? anotacoes) {
  final t = faltasPortal.trim();
  final portal = RegExp(r'^\d+$').hasMatch(t) ? int.parse(t) : null;
  final anotadas = totalAnotado(anotacoes);
  if (portal == null && anotadas == 0) return null;
  final origem = portal != null && portal >= anotadas ? OrigemFaltas.portal : OrigemFaltas.anotadas;
  return FaltasCombinadas(portal: portal, anotadas: anotadas, origem: origem);
}

/// As faltas que valem para o limite: as do portal, ou as anotadas quando passam delas. Texto, como o portal manda.
String faltasConsideradas(NotasDisciplina nota, Iterable<AnotacaoFalta>? anotacoes) {
  final c = faltasCombinadas(nota.faltas, anotacoes);
  return c == null ? nota.faltas : '${c.consideradas}';
}

int horasAulaDoBloco(Aula aula) => ((aula.fimMin - aula.inicioMin) / _minutosHoraAula).round().clamp(1, 99);

/// Quantas faltas uma ausência nesse dia rende, pelos blocos da disciplina no quadro de horários. Null sem aula.
int? sugestaoDeFaltas(List<Aula>? aulas, String disciplina, DateTime dia) {
  final alvo = nomeDeDisciplinaComparavel(disciplina);
  final doDia = (aulas ?? const <Aula>[]).where(
    (a) => nomeDeDisciplinaComparavel(a.disciplina) == alvo && a.diaSemana == dia.weekday && a.valeNoDia(dia),
  );
  return doDia.isEmpty ? null : doDia.fold<int>(0, (soma, a) => soma + horasAulaDoBloco(a));
}

// ---------- Planejador de faltas (issue #54, como o web app) ----------
// Estimativa: o professor pode lançar de outro jeito. Nunca afirma aprovação; só converte o limite em encontros.

/// Faltas que ainda cabem até o limite. Null sem a carga horária ou já acima do limite.
int? faltasQueCabem(SituacaoFaltas? s) {
  if (s == null || s.estimado || s.faltas > s.permitidas) return null;
  return s.permitidas - s.faltas;
}

/// Encontros da disciplina por dia da semana no quadro, com as faltas que cada um rende (blocos de 50 min). Ignora
/// turma que já acabou. Em ordem de dia; [noite] quando a primeira aula do dia começa às 18h ou depois.
List<({int diaSemana, int faltas, bool noite})> encontrosDaDisciplina(List<Aula>? aulas, String disciplina, DateTime hoje) {
  final alvo = nomeDeDisciplinaComparavel(disciplina);
  final dia0 = DateTime(hoje.year, hoje.month, hoje.day);
  final porDia = <int, ({int faltas, int inicioMin})>{};
  for (final a in aulas ?? const <Aula>[]) {
    if (nomeDeDisciplinaComparavel(a.disciplina) != alvo) continue;
    if (a.valeAte != null && a.valeAte!.isBefore(dia0)) continue;
    final atual = porDia[a.diaSemana];
    porDia[a.diaSemana] = (
      faltas: (atual?.faltas ?? 0) + horasAulaDoBloco(a),
      inicioMin: atual == null || a.inicioMin < atual.inicioMin ? a.inicioMin : atual.inicioMin,
    );
  }
  final dias = porDia.keys.toList()..sort();
  return [for (final d in dias) (diaSemana: d, faltas: porDia[d]!.faltas, noite: porDia[d]!.inicioMin >= 18 * 60)];
}

/// As faltas que cabem em encontros. Com encontros de tamanhos diferentes, conta pelo maior, para não prometer
/// encontros a mais. Null sem horário da disciplina.
({int encontros, int faltasPorEncontro, int? diaSemana, bool noite, bool iguais})? encontrosQueCabem(
  int? restantes,
  List<({int diaSemana, int faltas, bool noite})> encontros,
) {
  if (restantes == null || encontros.isEmpty) return null;
  final porEncontro = encontros.map((e) => e.faltas).reduce((a, b) => a > b ? a : b);
  return (
    encontros: restantes ~/ porEncontro,
    faltasPorEncontro: porEncontro,
    diaSemana: encontros.length == 1 ? encontros.first.diaSemana : null,
    noite: encontros.every((e) => e.noite),
    iguais: encontros.every((e) => e.faltas == porEncontro),
  );
}

const _nomesDias = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

/// "Você ainda pode faltar 6 aulas: cerca de 3 noites de terça (2 faltas cada)." "Aulas" são horas-aula, como o
/// portal conta. Null quando não se aplica (sem carga horária ou acima do limite: a barra de faltas já diz).
String? frasePlanoDeFaltas(
  int? restantes,
  ({int encontros, int faltasPorEncontro, int? diaSemana, bool noite, bool iguais})? plano,
) {
  if (restantes == null) return null;
  if (restantes == 0) return 'Pelas contas do app, você já usou todas as faltas permitidas.';
  final aulas = restantes == 1 ? '1 aula' : '$restantes aulas';
  if (plano == null) return 'Você ainda pode faltar $aulas (horas-aula, como o portal conta).';
  final cada = plano.faltasPorEncontro == 1 ? '1 falta' : '${plano.faltasPorEncontro} faltas';
  if (plano.encontros == 0) {
    return 'Você ainda pode faltar $aulas: menos que um dia inteiro desta disciplina ($cada cada).';
  }
  final tipo = plano.noite
      ? (plano.encontros == 1 ? 'noite' : 'noites')
      : (plano.encontros == 1 ? 'dia de aula' : 'dias de aula');
  final dia = plano.diaSemana == null ? '' : ' de ${_nomesDias[plano.diaSemana! - 1]}';
  final conta = plano.iguais ? '$cada cada' : 'contando $cada por dia, o mais longo';
  return 'Você ainda pode faltar $aulas: cerca de ${plano.encontros} $tipo$dia ($conta).';
}

/// Disciplina já encerrada no portal (aprovado, reprovado, dispensa…): não há mais faltas a planejar.
bool disciplinaEncerrada(String situacao) =>
    RegExp(r'aprovad|reprovad|dispens|aproveitad|trancad|cancelad', caseSensitive: false).hasMatch(situacao);

String _chaveDe(String semestre, String disciplina) => '$semestre|${nomeDeDisciplinaComparavel(disciplina)}';

/// As anotações de todas as disciplinas, guardadas no cofre do celular.
class FaltasAnotadas extends ChangeNotifier {
  FaltasAnotadas._();
  static final instancia = FaltasAnotadas._();

  static const _cofre = FlutterSecureStorage();
  static const _chave = 'faltas_anotadas';

  /// Só para testes: guarda na memória em vez do cofre.
  @visibleForTesting
  static bool semCofre = false;

  Map<String, List<AnotacaoFalta>> _todas = {};

  /// Em ordem de data. Lista vazia sem semestre ou sem anotação.
  List<AnotacaoFalta> de(String? semestre, String disciplina) =>
      semestre == null ? const [] : _todas[_chaveDe(semestre, disciplina)] ?? const [];

  Future<void> carregar() async {
    if (semCofre) return;
    try {
      final salvo = await _cofre.read(key: _chave);
      final m = salvo == null ? const <String, dynamic>{} : jsonDecode(salvo) as Map<String, dynamic>;
      _todas = {
        for (final e in m.entries)
          e.key: [
            for (final a in e.value as List)
              ?AnotacaoFalta.deMapa(a as Map<String, dynamic>),
          ],
      };
    } catch (_) {
      _todas = {};
    }
    notifyListeners();
  }

  Future<void> _alterar(String semestre, String disciplina, List<AnotacaoFalta> Function(List<AnotacaoFalta>) fn) async {
    final chave = _chaveDe(semestre, disciplina);
    final lista = fn([...?_todas[chave]])..sort((a, b) => a.data.compareTo(b.data));
    _todas = {..._todas};
    if (lista.isEmpty) {
      _todas.remove(chave);
    } else {
      _todas[chave] = lista;
    }
    notifyListeners();
    if (!semCofre) {
      await _cofre.write(
        key: _chave,
        value: jsonEncode({for (final e in _todas.entries) e.key: [for (final a in e.value) a.paraMapa()]}),
      );
    }
  }

  /// Um registro por dia: anotar de novo no mesmo dia troca a quantidade. Dia futuro ou quantidade fora de 1 a
  /// [maximoFaltasPorDia] é recusado ([ArgumentError]).
  Future<void> anotar(String semestre, String disciplina, DateTime dia, int quantidade, {DateTime? agora}) async {
    final d = DateTime(dia.year, dia.month, dia.day);
    final hoje = agora ?? DateTime.now();
    if (d.isAfter(DateTime(hoje.year, hoje.month, hoje.day))) throw ArgumentError('Dia futuro');
    if (quantidade < 1 || quantidade > maximoFaltasPorDia) throw ArgumentError('Quantidade inválida');
    await _alterar(semestre, disciplina, (l) => [...l.where((a) => a.data != d), AnotacaoFalta(d, quantidade)]);
  }

  Future<void> remover(String semestre, String disciplina, DateTime dia) async {
    final d = DateTime(dia.year, dia.month, dia.day);
    await _alterar(semestre, disciplina, (l) => l.where((a) => a.data != d).toList());
  }

  /// "Sair": apaga tudo.
  Future<void> limpar() async {
    _todas = {};
    notifyListeners();
    if (!semCofre) await _cofre.delete(key: _chave);
  }
}
