// Issue #26: o Portal e o eTICKET podem ter senhas diferentes. Cada site guarda a sua.
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/session/credenciais.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const cpf = '12345678901';
  final c = Credenciais.instancia;

  setUp(() {
    FlutterSecureStorage.setMockInitialValues({});
    c.limparMemoria();
  });

  test('senhas diferentes: cada site recebe a sua, em qualquer ordem e depois de reabrir', () async {
    await c.guardar(cpf, 'do-portal', eticket: false);
    await c.guardar(cpf, 'do-ru', eticket: true);
    c.limparMemoria();
    expect(await c.paraLoginAutomatico(eticket: false), (cpf, 'do-portal'));
    expect(await c.paraLoginAutomatico(eticket: true), (cpf, 'do-ru'));
    await c.guardar(cpf, 'portal-nova', eticket: false);
    expect(await c.paraLoginAutomatico(eticket: true), (cpf, 'do-ru'));
  });

  test('entrou só num site: o outro tenta a mesma senha', () async {
    await c.guardar(cpf, 'unica', eticket: false);
    expect(await c.paraLoginAutomatico(eticket: true), (cpf, 'unica'));
  });

  test('quem atualiza mantém a senha antiga nos dois; entrar num site não troca a do outro', () async {
    FlutterSecureStorage.setMockInitialValues({'login_cpf': cpf, 'login_senha': 'do-ru', 'login_recusado': 'portal'});
    expect(await c.paraLoginAutomatico(eticket: true), (cpf, 'do-ru'));
    expect(await c.paraLoginAutomatico(eticket: false), isNull);
    await c.guardar(cpf, 'do-portal', eticket: false);
    expect(await c.paraLoginAutomatico(eticket: false), (cpf, 'do-portal'));
    expect(await c.paraLoginAutomatico(eticket: true), (cpf, 'do-ru'));
  });

  test('entrar num site não libera a senha recusada no outro', () async {
    await c.guardar(cpf, 'do-ru', eticket: true);
    await c.marcarRecusa(eticket: true);
    await c.guardar(cpf, 'do-portal', eticket: false);
    expect(await c.paraLoginAutomatico(eticket: true), isNull);
  });

  test('"Esquecer senha salva" apaga as senhas dos dois sites', () async {
    await c.guardar(cpf, 'a', eticket: false);
    await c.guardar(cpf, 'b', eticket: true);
    await c.esquecer(manterChave: true);
    c.limparMemoria();
    expect(await c.temSalvas(), isFalse);
    expect(await const FlutterSecureStorage().readAll(), isEmpty);
  });
}
