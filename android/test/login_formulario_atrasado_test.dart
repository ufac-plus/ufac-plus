// Issue #26: com a sessão do eTICKET caída, o app desistia porque o aviso de "página carregada" chegava
// com o documento ainda em branco (visto no celular: o formulário apareceu cerca de 0,7 s depois).
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/session/credenciais.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  final login = Uri.parse('https://sistemas.ufac.br/eticket/login/?next=/eticket/');

  setUp(() async {
    FlutterSecureStorage.setMockInitialValues({});
    Credenciais.instancia.limparMemoria();
    await Credenciais.instancia.guardar('12345678901', 'segredo', eticket: false);
  });

  test('espera o formulário aparecer e envia uma única vez', () async {
    var tentativas = 0, envios = 0;
    final enviou = await EntradaAutomatica().aoCarregar(login, (s) async {
      if (++tentativas < 3) return 'sem-formulario';
      envios++;
      return 'enviado';
    });
    expect(enviou, isTrue);
    expect(envios, 1);
  });

  test('aviso atrasado da mesma página, depois do envio, não conta como senha recusada', () async {
    final entrada = EntradaAutomatica();
    await entrada.aoCarregar(login, (s) async => 'enviado');
    await entrada.aoCarregar(login, (s) async => s.contains('__ufacmaisEnviado') ? 'mesma' : 'recusado');
    expect(Credenciais.instancia.falhou, isFalse);
  });

  test('outro aviso enquanto ainda procura o formulário não envia de novo', () async {
    final entrada = EntradaAutomatica();
    var envios = 0, tentativas = 0;
    Future<Object?> pagina(String s) async {
      if (++tentativas < 2) return 'sem-formulario';
      envios++;
      return 'enviado';
    }

    await Future.wait([entrada.aoCarregar(login, pagina), entrada.aoCarregar(login, pagina)]);
    expect(envios, 1);
  });

  test('recusa no eTICKET não desliga o Portal nem reenvia a senha ao reabrir o app', () async {
    final entrada = EntradaAutomatica();
    await entrada.aoCarregar(login, (s) async => 'enviado');
    await entrada.aoCarregar(login, (s) async => s.contains('__ufacmaisEnviado') ? 'outra' : 'recusado');
    Credenciais.instancia.limparMemoria(); // como fechar e abrir o app: o cofre fica
    expect(await Credenciais.instancia.paraLoginAutomatico(eticket: true), isNull);
    expect(await Credenciais.instancia.paraLoginAutomatico(), isNotNull);
    // Entrar à mão de novo no eTICKET guarda a senha dele e libera a tentativa.
    await Credenciais.instancia.guardar('12345678901', 'nova', eticket: true);
    expect(await Credenciais.instancia.paraLoginAutomatico(eticket: true), isNotNull);
  });

  test('com CAPTCHA não insiste nem envia', () async {
    var tentativas = 0;
    final enviou = await EntradaAutomatica().aoCarregar(login, (s) async {
      tentativas++;
      return 'captcha';
    });
    expect(enviou, isFalse);
    expect(tentativas, 1);
  });
}
