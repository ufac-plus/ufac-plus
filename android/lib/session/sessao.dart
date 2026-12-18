import 'dart:async';
import 'dart:ui' show Size;

import 'package:flutter/foundation.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../data/registro.dart';
import 'credenciais.dart';
import 'regras_sessao.dart';

enum ResultadoVerificacao { ativa, expirada, semResposta }

/// Página aberta em segundo plano. O HTML só existe com sessão ativa e nunca vai para log.
class PaginaLida {
  const PaginaLida(this.resultado, [this.html]) : repetivel = false, trocarSenha = false;

  /// O site não respondeu a tempo ou mostrou o certificado errado, antes de qualquer login enviado:
  /// pode ser repetida com uma conexão nova.
  const PaginaLida.falhaDeRede()
    : resultado = ResultadoVerificacao.semResposta,
      html = null,
      repetivel = true,
      trocarSenha = false;

  /// O Portal exige trocar a senha no site antes de abrir qualquer página. Para as telas, é como sessão vencida.
  const PaginaLida.trocarSenha()
    : resultado = ResultadoVerificacao.expirada,
      html = null,
      repetivel = false,
      trocarSenha = true;

  final ResultadoVerificacao resultado;
  final String? html;
  final bool repetivel;
  final bool trocarSenha;
}

// Issue #3: o eTICKET tem dois IPs; um entrega o certificado do portal e, no outro, cerca de metade das
// conexões novas nunca recebe resposta (as boas respondem em ~0,35 s). O iPhone repete cada salto no Worker;
// aqui cada tentativa é uma WebView nova, com prazo curto e crescente (o prazo vale para a navegação inteira).
// As WebViews do app dividem a mesma pilha de rede do Chromium (conexões e DNS reaproveitados), então a repetição
// ajuda mais com as conexões que não respondem do que com o IP de certificado errado. O Portal não repete.
const esperaEntreTentativas = Duration(seconds: 1);

List<Duration> prazosDasTentativas(Sistema sistema) => sistema == Sistema.eticket
    ? const [Duration(seconds: 6), Duration(seconds: 8), Duration(seconds: 9)]
    : const [Duration(seconds: 20)];

/// Repete [tentar] enquanto a falha for de rede, até [vezes], com [espera] entre uma e outra.
Future<PaginaLida> comNovasTentativas(
  Future<PaginaLida> Function() tentar, {
  required int vezes,
  Duration espera = esperaEntreTentativas,
}) async {
  var pagina = await tentar();
  for (var i = 1; i < vezes && pagina.repetivel; i++) {
    await Future<void>.delayed(espera);
    pagina = await tentar();
  }
  return pagina;
}

/// O certificado recusado é o do próprio site pedido (e não de um recurso de outro endereço)?
/// Em qualquer caso a resposta ao Android é sempre recusar: nunca se aceita certificado inválido.
bool certificadoDaPagina(Uri pagina, String? host) => host == null || host == pagina.host;

typedef Leitor = Future<PaginaLida> Function(Sistema sistema, String url);

/// Roda [script] numa página do sistema, em segundo plano, e espera a página seguinte (o envio). Devolve o que o
/// script respondeu (null se nem chegou a rodar) e como ficou a sessão.
typedef Executor = Future<(String?, ResultadoVerificacao)> Function(Sistema sistema, String url, String script);

/// Estado do login. A senha nunca passa por aqui: só existem os cookies da WebView
/// e a marca de que a pessoa já entrou.
class Sessao extends ChangeNotifier {
  Sessao._();
  static final instancia = Sessao._();

  static const _chaveLogin = 'login_concluido';
  static const _cofre = FlutterSecureStorage();

  /// Substituído nos testes, onde não existe WebView.
  Leitor leitor = _lerComWebView;
  Executor executor = _executarComWebView;

  final Set<Sistema> _expirados = {};
  Set<Sistema> get expirados => _expirados;

  /// Sistemas que a pessoa escolheu não conectar (ex.: só usa o RU, ou não usa o RU).
  /// O app não lê nada deles e mostra um botão "Conectar" no lugar dos dados.
  static const _chavePulados = 'sistemas_pulados';
  final Set<Sistema> _pulados = {};

  bool conectado(Sistema sistema) => !_pulados.contains(sistema);

  Future<void> carregarPulados() async {
    final salvo = await _cofre.read(key: _chavePulados) ?? '';
    _pulados
      ..clear()
      ..addAll(Sistema.values.where((s) => salvo.split(',').contains(s.name)));
  }

  Future<void> _gravarPulados() => _cofre.write(key: _chavePulados, value: _pulados.map((s) => s.name).join(','));

  Future<void> pular(Sistema sistema) async {
    _pulados.add(sistema);
    _expirados.remove(sistema);
    await _gravarPulados();
    notifyListeners();
  }

  /// Chamado a cada login que deu certo naquele sistema.
  Future<void> conectar(Sistema sistema) async {
    if (!_pulados.remove(sistema)) return;
    await _gravarPulados();
    notifyListeners();
  }

  /// O Portal pediu para trocar a senha (vencida ou provisória). A Início mostra a faixa até uma leitura
  /// do Portal dar certo de novo. Igual ao iPhone 1.2.
  bool portalPedeSenha = false;

  Future<bool> loginConcluido() async => await _cofre.read(key: _chaveLogin) == 'sim';

  Future<void> concluirLogin() async {
    await _cofre.write(key: _chaveLogin, value: 'sim');
    _expirados.clear();
    notifyListeners();
  }

  /// Lê uma página de um sistema e atualiza o aviso. Sem internet não é sessão expirada.
  Future<PaginaLida> lerEMarcar(Sistema sistema, {String? url}) async {
    final pagina = await leitor(sistema, url ?? sistema.entrada);
    if (pagina.resultado == ResultadoVerificacao.expirada) {
      _expirados.add(sistema);
    } else if (pagina.resultado == ResultadoVerificacao.ativa) {
      _expirados.remove(sistema);
    }
    if (sistema != Sistema.eticket) {
      if (pagina.trocarSenha) {
        portalPedeSenha = true;
      } else if (pagina.resultado == ResultadoVerificacao.ativa) {
        portalPedeSenha = false;
      }
    }
    // Para o "Relatar um problema": só o que deu errado, sem parâmetros do endereço (lá vai o id interno).
    if (pagina.resultado != ResultadoVerificacao.ativa) {
      Registro.instancia.registrar('leitura', {
        'sistema': sistema.name,
        'resultado': pagina.trocarSenha ? 'trocarSenha' : pagina.resultado.name,
        'pagina': semParametros(url ?? sistema.entrada),
      });
    }
    notifyListeners();
    return pagina;
  }

  /// Roda ao abrir o app. Só o eTICKET: traz saldo e QR. A sessão do portal cai em menos
  /// de 1 hora, então ela só é conferida quando alguma tela precisa dele.
  Future<PaginaLida> verificar() async =>
      conectado(Sistema.eticket) ? lerEMarcar(Sistema.eticket) : const PaginaLida(ResultadoVerificacao.semResposta);

  /// Apaga sessão, número do QR e tudo que está no armazenamento seguro deste celular.
  Future<void> sair() async {
    await CookieManager.instance().deleteAllCookies();
    await _cofre.deleteAll(); // inclui CPF e senha do login automático
    Credenciais.instancia.limparMemoria();
    _expirados.clear();
    _pulados.clear();
    portalPedeSenha = false;
    notifyListeners();
  }
}

/// Fila das leituras escondidas: uma página por vez. Várias WebViews abertas juntas pesam na memória de
/// celulares simples e podiam fazer o Android fechar o app.
Future<void> _filaDeLeituras = Future.value();

Future<PaginaLida> _lerComWebView(Sistema sistema, String endereco) {
  final vez = _filaDeLeituras.then((_) => _lerAgora(sistema, endereco));
  _filaDeLeituras = vez.then((_) {}, onError: (_) {});
  return vez;
}

Future<PaginaLida> _lerAgora(Sistema sistema, String endereco) async {
  // Login automático: no máximo uma tentativa por leitura, só com senha guardada pela pessoa. Uma tentativa
  // que enviou o login nunca é repetida, então a senha não vai duas vezes.
  final login = await Credenciais.instancia.paraLoginAutomatico(eticket: sistema == Sistema.eticket);
  final prazos = prazosDasTentativas(sistema);
  var vez = 0;
  return comNovasTentativas(() => _umaLeitura(sistema, endereco, login, prazos[vez++]), vezes: prazos.length);
}

/// Prazo extra depois de enviar o login automático (envio, redirecionamento e volta à página pedida).
const _prazoDoLogin = Duration(seconds: 20);

Future<PaginaLida> _umaLeitura(Sistema sistema, String endereco, (String, String)? login, Duration prazo) async {
  final fim = Completer<PaginaLida>();
  void concluir(PaginaLida p) {
    if (!fim.isCompleted) fim.complete(p);
  }

  final envio = login == null
      ? null
      : EnvioDoLogin(eticket: sistema == Sistema.eticket, cpf: login.$1, senha: login.$2);
  var tentouLogin = false, recarregou = false;
  // Sem resposta: repetível só se o login ainda não foi enviado.
  PaginaLida semResposta() => envio?.enviou == true
      ? const PaginaLida(ResultadoVerificacao.semResposta)
      : const PaginaLida.falhaDeRede();
  var relogio = Timer(prazo, () => concluir(semResposta()));
  final webview = HeadlessInAppWebView(
    initialUrlRequest: URLRequest(url: WebUri(endereco)),
    initialSettings: InAppWebViewSettings(useShouldOverrideUrlLoading: true),
    shouldOverrideUrlLoading: (controle, acao) async {
      final destino = acao.request.url;
      // Sem sessão, a Biblioteca manda para /biblioteca/login.action e de lá para logout.action, que derruba
      // também a sessão do Portal (visto pelo Matheus no iPhone 1.8.2). Para antes: é sessão vencida.
      if (destino != null && sairDaBiblioteca(destino)) {
        concluir(const PaginaLida(ResultadoVerificacao.expirada));
        return NavigationActionPolicy.CANCEL;
      }
      final https = destino == null ? null : versaoHttps(destino);
      if (https == null) return NavigationActionPolicy.ALLOW;
      await controle.loadUrl(urlRequest: URLRequest(url: WebUri.uri(https)));
      return NavigationActionPolicy.CANCEL;
    },
    // Certificado errado (um dos IPs do eTICKET entrega o do portal): recusa sempre. Sem isto, o Android recusa
    // em silêncio e a página de erro chegava ao onLoadStop com o endereço do eTICKET, como se estivesse logado.
    onReceivedServerTrustAuthRequest: (_, desafio) async {
      if (certificadoDaPagina(Uri.parse(endereco), desafio.protectionSpace.host)) concluir(semResposta());
      return ServerTrustAuthResponse(action: ServerTrustAuthResponseAction.CANCEL);
    },
    onLoadStop: (controle, url) async {
      if (fim.isCompleted || url == null || url.scheme != 'https') return;
      switch (classificar(sistema, url)) {
        case EstadoPagina.logado:
          // Depois do login automático, o site pode cair na página inicial: volta para a pedida.
          if (envio?.enviou == true && !recarregou) {
            recarregou = true;
            await controle.loadUrl(urlRequest: URLRequest(url: WebUri(endereco)));
            return;
          }
          try {
            concluir(PaginaLida(ResultadoVerificacao.ativa, await controle.getHtml()));
          } catch (_) {
            concluir(semResposta()); // a página sumiu enquanto era lida
          }
        case EstadoPagina.naLogin:
          if (envio == null) {
            concluir(const PaginaLida(ResultadoVerificacao.expirada));
            return;
          }
          if (!tentouLogin) {
            tentouLogin = true;
            relogio.cancel();
            relogio = Timer(_prazoDoLogin, () => concluir(semResposta()));
          }
          final passo = await envio.aoCarregar((s) => controle.evaluateJavascript(source: s));
          switch (passo) {
            case PassoDoLogin.esperar:
            case PassoDoLogin.enviado:
              return; // espera a próxima página
            case PassoDoLogin.semEnvio:
              break;
            // Voltou ao login. Só desliga o login automático se a Ufac recusou a senha (senha trocada no
            // site); se foi algo passageiro, a próxima leitura tenta de novo (issue #26).
            case PassoDoLogin.voltou:
            case PassoDoLogin.recusado:
              final recusou = passo == PassoDoLogin.recusado;
              if (recusou) await Credenciais.instancia.marcarRecusa(eticket: sistema == Sistema.eticket);
              Registro.instancia.registrar('login', {
                'sistema': sistema.name,
                'resultado': recusou ? 'automático recusado' : 'automático voltou ao login',
              });
          }
          concluir(const PaginaLida(ResultadoVerificacao.expirada));
        case EstadoPagina.trocarSenha:
          // A senha foi aceita, mas o Portal exige trocar no site: tentar de novo não adianta.
          concluir(const PaginaLida.trocarSenha());
        case EstadoPagina.outra:
          concluir(const PaginaLida(ResultadoVerificacao.semResposta));
      }
    },
    onReceivedError: (_, pedido, erro) {
      if (pedido.isForMainFrame == true && erro.type != WebResourceErrorType.CANCELLED) concluir(semResposta());
    },
    // O motor da página parou (falta de memória em celular simples). Sem isto, o Android fecha o app inteiro.
    onRenderProcessGone: (_, _) {
      Registro.instancia.registrar('leitura', {'sistema': sistema.name, 'resultado': 'motor da página parou'});
      concluir(semResposta());
    },
  );
  try {
    await webview.run();
    return await fim.future;
  } catch (e) {
    // WebView do Android desligada, em atualização ou ausente: vira "sem resposta", nunca um erro solto
    // que deixaria a tela carregando para sempre.
    Registro.instancia.registrar('leitura', {'sistema': sistema.name, 'resultado': 'erro ${e.runtimeType}'});
    return semResposta();
  } finally {
    relogio.cancel();
    try {
      await webview.dispose();
    } catch (_) {}
  }
}

/// Envio de formulário pela página oficial (chamada do professor). Usa a mesma fila das leituras. Nunca
/// repete: se não houver resposta, quem chamou relê a página para saber se salvou.
Future<(String?, ResultadoVerificacao)> _executarComWebView(Sistema sistema, String endereco, String script) {
  final vez = _filaDeLeituras.then((_) => _executarAgora(sistema, endereco, script));
  _filaDeLeituras = vez.then((_) {}, onError: (_) {});
  return vez;
}

/// Prazo para a página abrir, rodar o script e o site responder ao envio.
const _prazoDoEnvio = Duration(seconds: 40);

Future<(String?, ResultadoVerificacao)> _executarAgora(Sistema sistema, String endereco, String script) async {
  final fim = Completer<(String?, ResultadoVerificacao)>();
  String? resposta;
  void concluir(ResultadoVerificacao r) {
    if (!fim.isCompleted) fim.complete((resposta, r));
  }

  final relogio = Timer(_prazoDoEnvio, () => concluir(ResultadoVerificacao.semResposta));
  var rodou = false;
  final webview = HeadlessInAppWebView(
    // Tamanho de celular: sem tamanho, a página pode não montar a tabela (um dos motivos da falha de 11/11).
    initialSize: const Size(412, 915),
    initialUrlRequest: URLRequest(url: WebUri(endereco)),
    initialSettings: InAppWebViewSettings(useShouldOverrideUrlLoading: true),
    shouldOverrideUrlLoading: (controle, acao) async {
      final destino = acao.request.url;
      final https = destino == null ? null : versaoHttps(destino);
      if (https == null) return NavigationActionPolicy.ALLOW;
      await controle.loadUrl(urlRequest: URLRequest(url: WebUri.uri(https)));
      return NavigationActionPolicy.CANCEL;
    },
    onReceivedServerTrustAuthRequest: (_, desafio) async =>
        ServerTrustAuthResponse(action: ServerTrustAuthResponseAction.CANCEL),
    onLoadStop: (controle, url) async {
      if (fim.isCompleted || url == null || url.scheme != 'https') return;
      final estado = classificar(sistema, url);
      if (estado == EstadoPagina.naLogin || estado == EstadoPagina.trocarSenha) {
        return concluir(ResultadoVerificacao.expirada);
      }
      if (rodou) return concluir(ResultadoVerificacao.ativa); // a página depois do envio
      if (estado != EstadoPagina.logado) return concluir(ResultadoVerificacao.semResposta);
      rodou = true;
      try {
        resposta = '${await controle.evaluateJavascript(source: script)}';
      } catch (_) {
        resposta = 'erro:script';
      }
      // Erro: nada foi enviado e não vem outra página.
      if (!(resposta ?? '').startsWith('enviado')) concluir(ResultadoVerificacao.ativa);
    },
    onReceivedError: (_, pedido, erro) {
      if (pedido.isForMainFrame == true && erro.type != WebResourceErrorType.CANCELLED) {
        concluir(ResultadoVerificacao.semResposta);
      }
    },
    onRenderProcessGone: (_, _) => concluir(ResultadoVerificacao.semResposta),
  );
  try {
    await webview.run();
    return await fim.future;
  } catch (e) {
    return (resposta, ResultadoVerificacao.semResposta);
  } finally {
    relogio.cancel();
    try {
      await webview.dispose();
    } catch (_) {}
  }
}
