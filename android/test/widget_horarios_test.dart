// Issue #15: o que o app grava para o widget da tela inicial.
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/config.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/data/biblioteca.dart';
import 'package:ufac_no_bolso/data/calendario_academico.dart';
import 'package:ufac_no_bolso/data/cardapio.dart';
import 'package:ufac_no_bolso/data/classroom.dart';
import 'package:ufac_no_bolso/data/locais_aulas.dart';
import 'package:ufac_no_bolso/data/widget_horarios.dart';

void main() {
  final segunda = DateTime(2026, 11, 30, 8);
  final aulas = [
    const Aula(disciplina: 'Direito Civil', diaSemana: 1, inicioMin: 20 * 60 + 40, fimMin: 22 * 60 + 20),
    const Aula(disciplina: 'Direito Penal', diaSemana: 1, inicioMin: 19 * 60, fimMin: 20 * 60 + 40),
    Aula(
      disciplina: 'Optativa que acabou',
      diaSemana: 1,
      inicioMin: 18 * 60,
      fimMin: 19 * 60,
      valeAte: DateTime(2026, 11, 20),
    ),
  ];
  Map dia(Map<String, Object?> dados, String chave) => (dados['dias'] as Map)[chave] as Map;

  test('sem leitura, o widget mostra "ainda não li seus horários"', () {
    expect(dadosDoWidget(null, segunda), {'lido': false});
  });

  test('aulas do dia em ordem, só as válidas, com horário e disciplina', () {
    final dados = dadosDoWidget(aulas, segunda);
    final aulasDoDia = dia(dados, '2026-11-30')['aulas'] as List;
    expect([for (final a in aulasDoDia) (a as Map)['d']], ['Direito Penal', 'Direito Civil']);
    expect(aulasDoDia.first, {'h': '19h', 'ate': '20h40', 'ini': 1140, 'fim': 1240, 'd': 'Direito Penal'});
    expect(dia(dados, '2026-12-01')['aulas'], isEmpty);
    expect(dia(dados, '2026-12-01')['volta'], 'Volta segunda, 19h · Direito Penal');
    expect((dados['dias'] as Map).length, diasNoWidget);
    expect((dados['refeicoes'] as List).length, 3);
  });

  test('feriado e calendário da Ufac deixam o dia sem aula, com o motivo', () {
    // 28/12/2026 é segunda e Aniversário de Rio Branco; 04/01/2027 é segunda, nas férias até a volta (16/02).
    final dados = dadosDoWidget(aulas, segunda);
    expect(dia(dados, '2026-12-28')['semAula'], 'Aniversário de Rio Branco');
    expect(dia(dados, '2026-12-28')['aulas'], isEmpty);
    expect(dia(dados, '2027-01-04')['semAula'], 'Férias');
    expect(dia(dados, '2027-01-04')['aulas'], isEmpty);
    expect(semAulaNoCalendario(DateTime(2027, 3, 8)), 'Dia Internacional da Mulher');
    expect(semAulaNoCalendario(DateTime(2027, 2, 9)), 'Carnaval');
    expect(semAulaNoCalendario(DateTime(2027, 2, 16)), isNull);
    expect(semAulaNoCalendario(DateTime(2026, 12, 22)), isNull);
  });

  test('local digitado pela pessoa vai junto com a aula; sem local, nada', () {
    final dados = dadosDoWidget(aulas, segunda, localDe: (d) => d == 'Direito Penal' ? 'Bloco B, sala 12' : null);
    final aulasDoDia = dia(dados, '2026-11-30')['aulas'] as List;
    expect((aulasDoDia[0] as Map)['l'], 'Bloco B, sala 12');
    expect((aulasDoDia[1] as Map).containsKey('l'), isFalse);
  });

  test('locais: guarda, troca, apaga com texto vazio e não diferencia maiúsculas', () async {
    LocaisDasAulas.semCofre = true;
    final l = LocaisDasAulas.instancia;
    await l.definir('Direito Penal', '  Bloco   B,  sala 12 ');
    expect(l.de('DIREITO PENAL'), 'Bloco B, sala 12');
    await l.definir('Direito Penal', '');
    expect(l.de('Direito Penal'), isNull);
    await l.definir('Direito Civil', 'x' * 60);
    expect(l.de('Direito Civil')!.length, LocaisDasAulas.tamanhoMaximo);
    await l.limpar();
    expect(l.de('Direito Civil'), isNull);
  });

  test('cardápio só no dia em que foi lido', () {
    final dados = dadosDoWidget(
      aulas,
      segunda,
      cardapio: CardapioDoDia(DateTime(2026, 11, 30, 12), {Refeicao.jantar: 'Frango, arroz, feijão.'}),
    );
    expect((dia(dados, '2026-11-30')['cardapio'] as Map)['jantar'], 'Frango, arroz, feijão');
    expect(dia(dados, '2026-12-01').containsKey('cardapio'), isFalse);
  });

  test('avisos: livro, atividades e o próximo dia sem aula', () {
    final dados = dadosDoWidget(
      aulas,
      DateTime(2026, 12, 20, 8),
      emprestimos: [
        EmprestimoHistorico(titulo: 'Livro de teste', retirada: DateTime(2026, 12, 11), entrega: DateTime(2026, 12, 21)),
      ],
      atividades: [
        Atividade(id: '1', titulo: 'T', prazo: DateTime(2026, 12, 21, 23), situacao: SituacaoEntrega.pendente),
        Atividade(id: '2', titulo: 'T', prazo: DateTime(2026, 12, 22), situacao: SituacaoEntrega.entregue),
      ],
    );
    expect(dia(dados, '2026-12-20')['avisos'], [
      {'i': 'livro', 't': 'Devolver livro', 'v': 'amanhã', 'forte': true},
      {'i': 'atividade', 't': '1 atividade', 'v': 'amanhã', 'forte': true},
      {'i': 'calendario', 't': 'Recesso acadêmico', 'v': '23/12', 'forte': false},
    ]);
    // Depois do prazo, o livro some sozinho.
    expect((dia(dados, '2026-12-22')['avisos'] as List).where((a) => (a as Map)['i'] == 'livro'), isEmpty);
  });

  test('nada de matrícula, QR ou saldo no que vai para o widget', () {
    final texto = jsonEncode(dadosDoWidget(aulas, segunda)).toLowerCase();
    for (final proibido in ['matr', 'qr', 'saldo', 'cpf']) {
      expect(texto, isNot(contains(proibido)));
    }
  });
}
