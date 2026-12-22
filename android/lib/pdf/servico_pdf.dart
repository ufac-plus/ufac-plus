import 'dart:io';

import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:path/path.dart' as caminho;
import 'package:path_provider/path_provider.dart';

import '../config.dart';
import '../data/academico.dart';
import '../data/repositorio_portal.dart';
import '../extractors/portal.dart';
import '../session/regras_sessao.dart';
import '../session/sessao.dart';
import 'baixar_pdf.dart';

/// [naoGerado]: a sessão está ativa, mas o Portal devolveu uma página no lugar do PDF (issue #47).
enum StatusPdf { pronto, sessaoExpirada, semConexao, naoGerado }

class ResultadoPdf {
  const ResultadoPdf(this.status, [this.arquivo, this.mensagem]);
  final StatusPdf status;
  final File? arquivo;

  /// Com [StatusPdf.naoGerado]: o que o Portal disse, quando disse.
  final String? mensagem;
}

/// Relatórios presos ao "Período de Matrícula": no período especial (DPLE) o Portal pode não gerá-los.
const _relatoriosDaMatricula = {'atestadoMatricula', 'comprovanteMatricula', 'solicitacaoMatricula'};

/// O que dizer quando o Portal não gerou o PDF, como o web app.
String fraseDoPdfQueFalhou(String? acao, String? mensagem, String? semestreMatricula) {
  if (mensagem != null) return 'O Portal não gerou o PDF: “$mensagem”';
  if (_relatoriosDaMatricula.contains(acao) && ehPeriodoEspecial(semestreMatricula)) {
    return 'O Portal não gerou este PDF. Ele já está no período de matrícula $semestreMatricula, '
        'e você pode não ter matrícula nele.';
  }
  return 'O Portal não gerou o PDF agora. Tente de novo.';
}

/// A página que veio no lugar do PDF é da sessão ativa (e não o login)?
bool paginaDeSessaoAtiva(String pagina, Uri urlFinal) =>
    classificar(Sistema.portal, urlFinal) == EstadoPagina.logado &&
    !RegExp(r'''type\s*=\s*["']?password''', caseSensitive: false).hasMatch(pagina);

/// Baixa para a pasta temporária do app. Quem pede apaga depois de usar.
class ServicoPdf {
  static Future<Directory> _pasta() async {
    final pasta = Directory(caminho.join((await getTemporaryDirectory()).path, 'pdfs'));
    return pasta.create(recursive: true);
  }

  /// Substituído nos testes, onde não existe WebView nem rede.
  static Future<ResultadoPdf> Function(Uri endereco, String nomeArquivo) baixador = deEndereco;

  static Future<ResultadoPdf> deEndereco(Uri endereco, String nomeArquivo) async {
    try {
      final cookies = await CookieManager.instance().getCookies(url: WebUri.uri(endereco));
      final cabecalho = cookies.map((c) => '${c.name}=${c.value}').join('; ');
      final resposta = await baixarPdfOuPagina(endereco, cabecalho);
      final bytes = resposta?.pdf;
      if (bytes == null) {
        final pagina = resposta?.pagina, urlFinal = resposta?.urlFinal;
        if (pagina != null && urlFinal != null && paginaDeSessaoAtiva(pagina, urlFinal)) {
          return ResultadoPdf(StatusPdf.naoGerado, null, mensagemDoPortal(pagina));
        }
        return const ResultadoPdf(StatusPdf.sessaoExpirada);
      }
      final arquivo = File(caminho.join((await _pasta()).path, nomeArquivo));
      await arquivo.writeAsBytes(bytes, flush: true);
      return ResultadoPdf(StatusPdf.pronto, arquivo);
    } on IOException {
      return const ResultadoPdf(StatusPdf.semConexao);
    }
  }

  static Future<ResultadoPdf> deRelatorio(RelatorioPortal relatorio) async {
    final id = await RepositorioPortal.instancia.garantirIdInterno();
    if (id == null) return const ResultadoPdf(StatusPdf.sessaoExpirada);
    final endereco = Uri.parse(relatorio.url(id));
    final primeira = await baixador(endereco, relatorio.arquivo);
    if (primeira.status != StatusPdf.sessaoExpirada) return primeira;
    // A sessão do Portal caiu: ler o Portal em segundo plano refaz o login com a senha guardada (issue #26).
    // Se entrar, baixa de novo, uma vez só.
    final portal = await Sessao.instancia.lerEMarcar(Sistema.portal);
    return portal.resultado == ResultadoVerificacao.ativa ? baixador(endereco, relatorio.arquivo) : primeira;
  }

  /// Sobra de uma sessão anterior (app fechado à força com um PDF aberto).
  static Future<void> limparTemporarios() async {
    final pasta = await _pasta();
    await pasta.delete(recursive: true);
  }
}
