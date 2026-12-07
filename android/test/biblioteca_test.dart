import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/biblioteca.dart';
import 'package:ufac_no_bolso/extractors/biblioteca.dart';
import 'package:ufac_no_bolso/session/regras_sessao.dart';

String fixture(String nome) => File('fixtures/$nome').readAsStringSync();

void main() {
  test('resultado da pesquisa no acervo', () {
    final r = lerResultadoAcervo(fixture('biblioteca_resultado.html'))!;
    expect(r, hasLength(2));
    expect(r[0].idRegistro, '1001');
    expect(r[0].titulo, 'Curso de direito civil de exemplo');
    expect(r[0].subtitulo, 'parte geral');
    expect(r[0].tituloCompleto, 'Curso de direito civil de exemplo: parte geral');
    expect(r[0].autor, 'SOUZA, Maria de Teste.');
    expect(r[0].ano, '2019');
    expect(r[0].biblioteca, 'Biblioteca Central');
    expect(r[1].autor, isNull);
    expect(r[1].ano, isNull);
  });

  test('pesquisa sem resultado é lista vazia; outra página é null', () {
    expect(lerResultadoAcervo(fixture('biblioteca_resultado_vazio.html')), isEmpty);
    expect(lerResultadoAcervo('<html><body>Requisição Incompleta</body></html>'), isNull);
  });

  test('exemplares de um título', () {
    final e = lerExemplares(fixture('biblioteca_itens.html'))!;
    expect(e, hasLength(3));
    expect(e[0].localizacao, 'CLA 00001-1');
    expect(e[0].biblioteca, 'CENTRAL');
    expect(e[0].regulamento, 'Empréstimo Normal - 10 Dias');
    expect(e[0].disponivel, isTrue);
    expect(e[1].disponivel, isFalse);
    expect(e[2].colecao, 'REFERÊNCIA');
    expect(lerExemplares('<div>nada</div>'), isNull);
  });

  test('histórico de empréstimos (JSON dentro do <pre> da WebView)', () {
    final h = lerHistoricoBiblioteca(fixture('biblioteca_historico.html'))!;
    expect(h, hasLength(2));
    expect(h[0].titulo, 'Curso de direito civil de exemplo: parte geral / Souza, Maria de Teste.');
    expect(h[0].retirada, DateTime(2026, 10, 3, 14, 5));
    expect(h[0].entrega, DateTime(2026, 10, 13, 9, 30));
    expect(h[1].titulo, 'Manual fictício de contratos');
    expect(h[1].entrega, isNull);
    expect(lerHistoricoBiblioteca('{"rows":[]}'), isEmpty);
    expect(lerHistoricoBiblioteca('<html>erro</html>'), isNull);
  });

  test('empréstimo ativo: dataEntrega no futuro é o prazo, não a devolução', () {
    const json = '{"rows":[{"dataRetirada":"24/11/2026 15:10:00","dataEntrega":"04/12/2026 00:00:00","nome":"Livro de teste /"}]}';
    final e = lerHistoricoBiblioteca(json)!.single;
    final agora = DateTime(2026, 11, 29, 10);
    expect(e.comVoce(agora), isTrue);
    expect(e.comVoce(DateTime(2026, 12, 4, 18)), isTrue, reason: 'no próprio dia do prazo ainda está com a pessoa');
    expect(e.comVoce(DateTime(2026, 12, 5, 8)), isFalse, reason: 'sem ler a Renovação, o app não sabe se devolveu');
  });

  // Caso real (07/12/2026): livro com o Arthur, prazo vencido. O histórico traz o prazo em dataEntrega, igual a um
  // livro devolvido; só a página Renovação diz que ele ainda está com a pessoa.
  const historicoAtrasado = '{"rows":['
      '{"dataRetirada":"24/11/2026 15:10:42","dataEntrega":"04/12/2026 15:10:42","nome":"Curso de direito civil de exemplo : parte geral /"},'
      '{"dataRetirada":"20/08/2026 10:00:00","dataEntrega":"28/08/2026 16:20:00","nome":"Manual fictício de contratos /"}]}';
  final hoje = DateTime(2026, 12, 7, 10);

  test('Renovação: lê o empréstimo ativo e a marca de atraso', () {
    final r = lerRenovacao(fixture('biblioteca_renovacao_atrasado.html'))!;
    expect(r, hasLength(1));
    expect(r[0].titulo, 'Curso de direito civil de exemplo : parte geral');
    expect(r[0].retirada, DateTime(2026, 11, 24, 15, 10));
    expect(r[0].prazo, DateTime(2026, 12, 4, 15, 10));
    expect(r[0].atrasado, isTrue);
  });

  test('Renovação sem empréstimo volta para o Meu Espaço: lista vazia; outra página é null', () {
    expect(lerRenovacao(fixture('biblioteca_meu_espaco.html')), isEmpty);
    expect(lerRenovacao('<html><body>Requisição Incompleta</body></html>'), isNull);
    expect(lerRenovacao('<html><body><form><input type="password"></form></body></html>'), isNull);
  });

  test('empréstimo atrasado aparece como atrasado, com o prazo, e não como devolvido', () {
    final historico = lerHistoricoBiblioteca(historicoAtrasado)!;
    final ativos = lerRenovacao(fixture('biblioteca_renovacao_atrasado.html'))!;
    final lista = cruzarComRenovacao(historico, ativos);
    final atrasado = lista[0], devolvido = lista[1];
    expect(atrasado.comVoce(hoje), isTrue);
    expect(atrasado.atrasado(hoje), isTrue);
    expect(atrasado.prazo(hoje), DateTime(2026, 12, 4, 15, 10));
    expect(devolvido.comVoce(hoje), isFalse);
    expect(devolvido.atrasado(hoje), isFalse);
    expect(devolvido.prazo(hoje), isNull);
  });

  test('sem empréstimo na Renovação, prazo vencido é devolvido; prazo futuro continua com a pessoa', () {
    final historico = cruzarComRenovacao(lerHistoricoBiblioteca(historicoAtrasado)!, const []);
    expect(historico.every((e) => !e.comVoce(hoje)), isTrue);
    const futuro = '{"rows":[{"dataRetirada":"01/12/2026 09:00:00","dataEntrega":"11/12/2026 09:00:00","nome":"X /"}]}';
    final e = cruzarComRenovacao(lerHistoricoBiblioteca(futuro)!, const []).single;
    expect(e.comVoce(hoje), isTrue, reason: 'a Renovação pode demorar a mostrar um empréstimo novo');
    expect(e.atrasado(hoje), isFalse);
  });

  test('Renovação ilegível: mantém o que a última leitura disse e sobrevive ao cache', () {
    final historico = lerHistoricoBiblioteca(historicoAtrasado)!;
    final antes = cruzarComRenovacao(historico, lerRenovacao(fixture('biblioteca_renovacao_atrasado.html')));
    final salvo = [for (final e in antes) EmprestimoHistorico.deMapa(e.paraMapa())];
    final depois = cruzarComRenovacao(historico, null, anterior: salvo);
    expect(depois[0].atrasado(hoje), isTrue);
    expect(depois[1].comVoce(hoje), isFalse);
  });

  test('páginas da Biblioteca contam como logadas; login do portal não', () {
    expect(
      classificar(Sistema.biblioteca, Uri.parse('https://portal.ufac.br/biblioteca/usuario/index.action')),
      EstadoPagina.logado,
    );
    expect(classificar(Sistema.biblioteca, Uri.parse('https://portal.ufac.br/aluno/login.action')), EstadoPagina.naLogin);
    expect(classificar(Sistema.biblioteca, Uri.parse('https://portal.ufac.br/biblioteca/500.action')), EstadoPagina.outra);
    expect(classificar(Sistema.biblioteca, Uri.parse('https://sistemas.ufac.br/eticket/')), EstadoPagina.outra);
  });
}

