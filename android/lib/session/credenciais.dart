import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'regras_sessao.dart';

/// CPF e senha do ID Ufac, guardados cifrados no cofre do Android (Keystore), só neste celular.
/// Servem para o app refazer o login sozinho, na página oficial, quando a sessão da Ufac cai.
/// Nunca vão para log, cache, servidor do app ou qualquer lugar que não seja o site da Ufac.
class Credenciais {
  Credenciais._();
  static final instancia = Credenciais._();

  static const _cofre = FlutterSecureStorage();
  static const _chaveCpf = 'login_cpf';
  /// Chave das versões antigas, com uma senha só. Vale para o site que ainda não tiver a sua.
  static const _chaveSenha = 'login_senha';
  static const _chaveLigado = 'login_automatico';
  static const _chaveRecusa = 'login_recusado';

  String? _cpf;

  /// Senhas pela chave do cofre: o Portal e o eTICKET podem ter senhas diferentes (issue #26).
  final Map<String, String> _senhas = {};
  bool _carregou = false;

  final Set<String> _recusas = {};

  static String _sistema(bool eticket) => eticket ? 'eticket' : 'portal';

  static String _chaveDoSite(bool eticket) => '${_chaveSenha}_${_sistema(eticket)}';

  static final _chavesDeSenha = [_chaveSenha, _chaveDoSite(false), _chaveDoSite(true)];

  /// Algum site recusou a senha guardada.
  bool get falhou => _recusas.isNotEmpty;

  /// Senha recusada num site: ela não volta para lá até a pessoa entrar de novo à mão, mesmo depois de
  /// fechar o app. O outro site continua entrando sozinho.
  Future<void> marcarRecusa({required bool eticket}) async {
    await _carregar();
    _recusas.add(_sistema(eticket));
    await _gravarRecusas();
  }

  Future<void> _carregar() async {
    if (_carregou) return;
    _cpf = await _cofre.read(key: _chaveCpf);
    _senhas.clear();
    for (final chave in _chavesDeSenha) {
      final senha = await _cofre.read(key: chave);
      if (senha != null) _senhas[chave] = senha;
    }
    final recusas = await _cofre.read(key: _chaveRecusa) ?? '';
    _recusas
      ..clear()
      ..addAll(recusas.split(',').where((r) => r.isNotEmpty));
    _carregou = true;
  }

  /// A chave "Entrar sozinho" da tela de login. Ligada por padrão.
  Future<bool> ligado() async => await _cofre.read(key: _chaveLigado) != 'nao';

  Future<void> definirLigado(bool valor) async {
    await _cofre.write(key: _chaveLigado, value: valor ? 'sim' : 'nao');
    if (!valor) await esquecer(manterChave: true);
  }

  Future<bool> temSalvas() async {
    await _carregar();
    return _cpf != null && _senhas.isNotEmpty;
  }

  Future<String?> cpfSalvo() async {
    await _carregar();
    return _cpf;
  }

  /// (cpf, senha) para o login automático num site. Usa a senha daquele site; sem ela, a antiga ou a do
  /// outro site (quem tem a mesma senha nos dois não precisa entrar duas vezes). Null se não houver, se a
  /// chave estiver desligada ou se aquele site recusou a última tentativa.
  Future<(String, String)?> paraLoginAutomatico({bool eticket = false}) async {
    if (!await ligado()) return null;
    await _carregar();
    if (_recusas.contains(_sistema(eticket))) return null;
    final cpf = _cpf;
    final senha = _senhas[_chaveDoSite(eticket)] ?? _senhas[_chaveSenha] ?? _senhas[_chaveDoSite(!eticket)];
    return cpf == null || senha == null ? null : (cpf, senha);
  }

  /// Guarda o que a pessoa digitou na página daquele site e libera a tentativa só nele.
  Future<void> guardar(String cpf, String senha, {required bool eticket}) async {
    final soDigitos = cpf.replaceAll(RegExp(r'\D'), '');
    if (soDigitos.length != 11 || senha.isEmpty) return;
    await _carregar();
    final chave = _chaveDoSite(eticket);
    await _cofre.write(key: _chaveCpf, value: soDigitos);
    await _cofre.write(key: chave, value: senha);
    _cpf = soDigitos;
    _senhas[chave] = senha;
    if (_recusas.remove(_sistema(eticket))) await _gravarRecusas();
  }

  Future<void> _gravarRecusas() => _recusas.isEmpty
      ? _cofre.delete(key: _chaveRecusa)
      : _cofre.write(key: _chaveRecusa, value: _recusas.join(','));

  Future<void> esquecer({bool manterChave = false}) async {
    await _cofre.delete(key: _chaveCpf);
    for (final chave in _chavesDeSenha) {
      await _cofre.delete(key: chave);
    }
    await _cofre.delete(key: _chaveRecusa);
    if (!manterChave) await _cofre.delete(key: _chaveLigado);
    limparMemoria();
    _carregou = true;
  }

  /// Depois de "Sair": o cofre inteiro já foi apagado; aqui só a memória.
  void limparMemoria() {
    _cpf = null;
    _senhas.clear();
    _carregou = false;
    _recusas.clear();
  }
}

/// CPF com pontos e traço, como o eTICKET espera ver no campo.
String cpfFormatado(String digitos) => digitos.length != 11
    ? digitos
    : '${digitos.substring(0, 3)}.${digitos.substring(3, 6)}.${digitos.substring(6, 9)}-${digitos.substring(9)}';

/// Script que preenche o formulário oficial de login e aperta Entrar.
/// Os valores entram como texto JSON, então nada do CPF ou da senha vira código.
/// Não preenche nada se a página tiver CAPTCHA (regra 1: CAPTCHA é sempre da pessoa).
String scriptLoginAutomatico({required bool eticket, required String cpf, required String senha}) {
  final c = jsonEncode(eticket ? cpfFormatado(cpf) : cpf);
  final s = jsonEncode(senha);
  final campoCpf = eticket ? 'input[name="cpf"]' : 'input[name="j_username"]';
  final campoSenha = eticket ? 'input[name="password"]' : 'input[name="j_password"]';
  return '''
(function () {
  if (document.querySelector('.g-recaptcha, iframe[src*="recaptcha"], iframe[src*="hcaptcha"], [name*="captcha" i]')) return 'captcha';
  var u = document.querySelector('$campoCpf'), p = document.querySelector('$campoSenha');
  if (!u || !p) return 'sem-formulario';
  u.value = $c;
  p.value = $s;
  u.dispatchEvent(new Event('input', { bubbles: true }));
  p.dispatchEvent(new Event('input', { bubbles: true }));
  var f = p.form || u.form;
  if (!f) return 'sem-formulario';
  var b = f.querySelector('[type="submit"]');
  window.__ufacmaisEnviado = true;
  if (b) { b.click(); } else { f.submit(); }
  return 'enviado';
})();
''';
}

/// Script que, na tela de login visível, passa ao app o CPF e a senha que a pessoa mesma digitou
/// (só se a chave estiver ligada), para guardar quando o login der certo.
/// Avisa a cada mudança nos campos (digitação ou preenchimento automático do Android), e não só no
/// "Entrar": no envio a página já está saindo e a mensagem podia não chegar (issue #26). O app só guarda
/// na memória até a Ufac aceitar o login; nada disso vai para log.
String scriptCapturarLogin({required bool eticket}) {
  final campoCpf = eticket ? 'input[name="cpf"]' : 'input[name="j_username"]';
  final campoSenha = eticket ? 'input[name="password"]' : 'input[name="j_password"]';
  return '''
(function () {
  var p = document.querySelector('$campoSenha');
  if (!p || !p.form || p.form.__ufacmais) return;
  p.form.__ufacmais = true;
  function avisar() {
    var u = document.querySelector('$campoCpf');
    if (u && u.value && p.value && window.flutter_inappwebview) {
      window.flutter_inappwebview.callHandler('loginDigitado', u.value, p.value);
    }
  }
  ['input', 'change', 'blur', 'keyup'].forEach(function (ev) {
    p.addEventListener(ev, avisar, true);
    var u = document.querySelector('$campoCpf');
    if (u) u.addEventListener(ev, avisar, true);
  });
  p.form.addEventListener('submit', avisar, true);
  setInterval(avisar, 1500); // preenchimento automático às vezes não dispara evento
})();
''';
}

/// Quem pode avisar o app do login digitado: só a página de login da Ufac, nunca um conteúdo de fora embutido nela.
final origensDoLogin = {r'https://(portal|sistemas)\.ufac\.br'};

/// Depois de enviar o login automático, a página voltou para o login. Só é senha recusada quando a Ufac
/// diz isso (Portal: `?error=` no endereço; eTICKET: mensagem de erro no formulário). Fora isso foi algo
/// passageiro, e o login automático não pode ser desligado por causa dele (issue #26).
const scriptLoginRecusado = '''
(function () {
  if (/[?&]error=/.test(location.search)) return 'recusado';
  var t = (document.body && document.body.innerText || '').toLowerCase();
  if (document.querySelector('.errorlist, .alert-danger, .alert-error, .erro, .error') ||
      /incorret|inv[aá]lid|n[aã]o confere/.test(t)) return 'recusado';
  return 'nao';
})();
''';

/// A página é um formulário de login da Ufac? true = do eTICKET, false = do Portal (aluno, professor ou
/// Biblioteca), null = não é login. Usado nas páginas oficiais abertas na tela.
bool? loginDaPagina(Uri url) {
  if (classificar(Sistema.eticket, url) == EstadoPagina.naLogin) return true;
  if (url.host == 'portal.ufac.br' && classificar(Sistema.professor, url) == EstadoPagina.naLogin) return false;
  return null;
}

/// A página que avisou que carregou é a mesma em que o login acabou de ser enviado (aviso atrasado) ou
/// ainda está em branco?
const scriptPaginaDoEnvio = '''
(function () {
  if (location.href === 'about:blank' || !document.body || !document.body.innerHTML) return 'em-branco';
  return window.__ufacmaisEnviado ? 'mesma' : 'outra';
})();
''';

/// [esperar]: nada a concluir ainda. [enviado]: o login acabou de ir. [semEnvio]: não dá para preencher
/// (sem formulário ou com CAPTCHA). [voltou] e [recusado]: depois do envio, o site mostrou o login de novo.
enum PassoDoLogin { esperar, enviado, semEnvio, voltou, recusado }

/// Um envio do login automático, usado pela leitura escondida e pelas páginas abertas na tela.
/// Envia no máximo uma vez.
class EnvioDoLogin {
  EnvioDoLogin({required this.eticket, required this.cpf, required this.senha});

  final bool eticket;
  final String cpf, senha;

  bool enviou = false;
  bool _ocupado = false;

  static const _vezes = 20;
  static const _espera = Duration(milliseconds: 300);

  /// Chamar a cada "página carregada" num endereço de login. No celular, o primeiro aviso pode chegar com o
  /// documento ainda em branco e o formulário aparecer depois (issue #26): por isso espera até uns 6 s.
  Future<PassoDoLogin> aoCarregar(Future<Object?> Function(String script) executar) async {
    if (_ocupado) return PassoDoLogin.esperar;
    _ocupado = true;
    try {
      if (enviou) {
        final pagina = await executar(scriptPaginaDoEnvio);
        if (pagina == 'mesma' || pagina == 'em-branco') return PassoDoLogin.esperar;
        return await executar(scriptLoginRecusado) == 'recusado' ? PassoDoLogin.recusado : PassoDoLogin.voltou;
      }
      final script = scriptLoginAutomatico(eticket: eticket, cpf: cpf, senha: senha);
      for (var i = 0; i < _vezes; i++) {
        if (i > 0) await Future<void>.delayed(_espera);
        final r = await executar(script);
        if (r == 'enviado') {
          enviou = true;
          return PassoDoLogin.enviado;
        }
        // Só insiste quando o próprio script diz que nada foi enviado por falta do formulário.
        if (r != 'sem-formulario') break;
      }
      return PassoDoLogin.semEnvio;
    } finally {
      _ocupado = false;
    }
  }
}

/// Login automático numa página oficial aberta na tela (issue #26): com a senha guardada, preenche e envia
/// uma vez; se a página voltar ao login, para e deixa a pessoa digitar.
class EntradaAutomatica {
  EnvioDoLogin? _envio;
  Future<EnvioDoLogin?>? _preparo;

  Future<EnvioDoLogin?> _preparar(bool eticket) async {
    final login = await Credenciais.instancia.paraLoginAutomatico(eticket: eticket);
    return login == null ? null : EnvioDoLogin(eticket: eticket, cpf: login.$1, senha: login.$2);
  }

  /// Chamar no fim de cada carregamento. [executar] roda um script na página e devolve o resultado.
  /// Devolve true enquanto o app está entrando (a tela não precisa pedir nada à pessoa).
  Future<bool> aoCarregar(Uri url, Future<Object?> Function(String script) executar) async {
    final eticket = loginDaPagina(url);
    if (eticket == null) return false;
    final envio = _envio ??= await (_preparo ??= _preparar(eticket));
    if (envio == null) {
      _preparo = null;
      return false;
    }
    switch (await envio.aoCarregar(executar)) {
      case PassoDoLogin.esperar:
      case PassoDoLogin.enviado:
        return true;
      case PassoDoLogin.recusado:
        await Credenciais.instancia.marcarRecusa(eticket: eticket);
        return false;
      case PassoDoLogin.semEnvio:
      case PassoDoLogin.voltou:
        return false;
    }
  }
}
