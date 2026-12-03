// Issue #26: com a sessão do Portal vencida, abrir um PDF também tem de entrar sozinho.
import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/config.dart';
import 'package:ufac_no_bolso/pdf/servico_pdf.dart';
import 'package:ufac_no_bolso/session/regras_sessao.dart';
import 'package:ufac_no_bolso/session/sessao.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final leitorOriginal = Sessao.instancia.leitor;
  final baixadorOriginal = ServicoPdf.baixador;

  setUp(() => FlutterSecureStorage.setMockInitialValues({'id_interno': '1'}));
  tearDown(() {
    Sessao.instancia.leitor = leitorOriginal;
    ServicoPdf.baixador = baixadorOriginal;
  });

  test('sessão vencida: refaz o login pelo Portal e baixa de novo, uma vez', () async {
    var baixadas = 0;
    final lidos = <Sistema>[];
    ServicoPdf.baixador = (_, _) async => ++baixadas == 1
        ? const ResultadoPdf(StatusPdf.sessaoExpirada)
        : ResultadoPdf(StatusPdf.pronto, File('x.pdf'));
    Sessao.instancia.leitor = (sistema, _) async {
      lidos.add(sistema);
      return const PaginaLida(ResultadoVerificacao.ativa, '<html></html>');
    };

    final r = await ServicoPdf.deRelatorio(RelatorioPortal.values.first);

    expect(r.status, StatusPdf.pronto);
    expect(baixadas, 2);
    expect(lidos, [Sistema.portal]);
  });

  test('sem conseguir entrar, pede o login sem repetir o download', () async {
    var baixadas = 0;
    ServicoPdf.baixador = (_, _) async {
      baixadas++;
      return const ResultadoPdf(StatusPdf.sessaoExpirada);
    };
    Sessao.instancia.leitor = (_, _) async => const PaginaLida(ResultadoVerificacao.expirada);

    final r = await ServicoPdf.deRelatorio(RelatorioPortal.values.first);

    expect(r.status, StatusPdf.sessaoExpirada);
    expect(baixadas, 1);
  });
}
