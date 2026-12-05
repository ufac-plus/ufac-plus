// Issue #26: o login automático no Android não guardava a senha nem entrava sozinho.
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/session/credenciais.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    Credenciais.instancia.limparMemoria();
  });

  test('a captura acompanha a digitação, não só o "Entrar"', () {
    final s = scriptCapturarLogin(eticket: false);
    expect(s, contains("'input'"));
    expect(s, contains("'change'"));
    expect(s, contains("addEventListener('submit'"));
    expect(s, contains('setInterval'), reason: 'preenchimento automático às vezes não dispara evento');
    expect(s, contains("callHandler('loginDigitado'"));
  });

  test('reconhece as páginas de login da Ufac', () {
    expect(loginDaPagina(Uri.parse('https://sistemas.ufac.br/eticket/login/')), isTrue);
    expect(loginDaPagina(Uri.parse('https://portal.ufac.br/aluno/login.action')), isFalse);
    expect(loginDaPagina(Uri.parse('https://portal.ufac.br/aluno/index.action')), isNull);
  });

  group('entrada automática numa página oficial', () {
    final login = Uri.parse('https://portal.ufac.br/aluno/login.action');

    test('sem senha guardada, não faz nada', () async {
      final scripts = <String>[];
      final enviou = await EntradaAutomatica().aoCarregar(login, (s) async {
        scripts.add(s);
        return 'enviado';
      });
      expect(enviou, isFalse);
      expect(scripts, isEmpty);
    });

    test('com a senha guardada, envia uma vez; voltar ao login sem erro não desliga', () async {
      await Credenciais.instancia.guardar('12345678901', 'segredo', eticket: false);
      final entrada = EntradaAutomatica();
      final scripts = <String>[];
      expect(
        await entrada.aoCarregar(login, (s) async {
          scripts.add(s);
          return 'enviado';
        }),
        isTrue,
      );
      expect(scripts.single, contains('"12345678901"'));
      // Voltou ao login, mas a Ufac não disse que a senha está errada: algo passageiro.
      expect(await entrada.aoCarregar(login, (s) async => 'nao'), isFalse);
      expect(Credenciais.instancia.falhou, isFalse);
      expect(await Credenciais.instancia.paraLoginAutomatico(), isNotNull);
    });

    test('a Ufac recusou a senha: para de tentar até a pessoa entrar de novo', () async {
      await Credenciais.instancia.guardar('12345678901', 'antiga', eticket: false);
      final entrada = EntradaAutomatica();
      await entrada.aoCarregar(login, (s) async => 'enviado');
      await entrada.aoCarregar(login, (s) async => 'recusado');
      expect(Credenciais.instancia.falhou, isTrue);
      expect(await Credenciais.instancia.paraLoginAutomatico(), isNull);
      // Ao digitar a senha nova e entrar, ela é guardada e o login automático volta.
      await Credenciais.instancia.guardar('12345678901', 'nova', eticket: false);
      expect(await Credenciais.instancia.paraLoginAutomatico(), isNotNull);
    });
  });

  test('a detecção de senha recusada olha o ?error= do Portal e a mensagem do eTICKET', () {
    expect(scriptLoginRecusado, contains('error='));
    expect(scriptLoginRecusado, contains('.errorlist'));
  });
}
