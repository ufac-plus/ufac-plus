// #45 com a Ufac falsa (quadro vazio no DPLE, quadro cheio com ?turmas=) e #48 (Sair no meio da leitura).
// Arquivo próprio: os repositórios são únicos no app.
import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/banco.dart';
import 'package:ufac_no_bolso/data/repositorio_portal.dart';
import 'package:ufac_no_bolso/data/repositorio_ru.dart';
import 'package:ufac_no_bolso/session/sessao.dart';

String fixture(String nome) => File('fixtures/$nome').readAsStringSync().replaceAll('\r\n', '\n');

List<String> ufacFalsa({Duration atraso = Duration.zero}) {
  final pedidos = <String>[];
  Sessao.instancia.leitor = (_, url) async {
    pedidos.add(url);
    await Future<void>.delayed(atraso);
    final corpo = url.contains('nota/nota.action')
        ? fixture('portal_notas.html')
        : url.contains('notaturma.action')
        ? fixture('portal_notaturma_ajax.html')
        : url.contains('turma.action')
        ? fixture('portal_turma.html')
        : url.contains('relatorios.action')
        ? fixture('portal_relatorios.html')
        : url.contains('quadrohorario')
        // Sem ?turmas=, o Portal no DPLE devolve "Nenhum horário encontrado!".
        ? fixture(url.contains('turmas=') ? 'portal_horarios_ajax.html' : 'portal_horarios_vazio_ajax.html')
        : fixture('portal_inicio.html');
    return PaginaLida(ResultadoVerificacao.ativa, corpo);
  };
  return pedidos;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  final portal = RepositorioPortal.instancia;

  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    Banco.memoria = {};
    portal
      ..limpar()
      ..carregando = false;
  });

  test('#45: quadro vazio pede de novo com as turmas do semestre das Notas', () async {
    final pedidos = ufacFalsa();
    await portal.atualizar();
    expect(portal.aulas, isNotEmpty);
    expect(pedidos.where((p) => p.contains('quadrohorario')).last, endsWith('&turmas=10001,10002'));
  });

  test('#48: Sair no meio da leitura do Portal não grava nada de volta', () async {
    ufacFalsa(atraso: const Duration(milliseconds: 30));
    final leitura = portal.atualizar();
    await Future<void>.delayed(const Duration(milliseconds: 45)); // a página inicial já voltou
    portal.limpar();
    await leitura;
    expect(portal.identificacao, isNull);
    expect(portal.aulas, isNull);
    expect(portal.notas, isNull);
    expect(await const FlutterSecureStorage().read(key: 'matricula'), isNull);
    expect(Banco.memoria, isEmpty);
  });

  test('#48: página do eTICKET que chega depois do Sair não grava QR nem saldo', () async {
    final ru = RepositorioRu.instancia;
    await ru.limpar();
    await ru.aplicarPagina(PaginaLida(ResultadoVerificacao.ativa, fixture('eticket_home.html')), geracao: -1);
    expect(ru.numeroQr, isNull);
    expect(ru.saldo, isNull);
    expect(await const FlutterSecureStorage().read(key: 'numero_qr'), isNull);
  });
}
