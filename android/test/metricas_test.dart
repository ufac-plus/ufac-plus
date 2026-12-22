// Métricas anônimas de uso (issue #25): um aviso por dia, um aviso de login por instalação, nada pessoal.
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/metricas.dart';
import 'package:ufac_no_bolso/data/preferencias.dart';

class _GuardaEmMemoria implements GuardaMetricas {
  final valores = <String, String>{};
  @override
  Future<String?> ler(String chave) async => valores[chave];
  @override
  Future<void> gravar(String chave, String? valor) async =>
      valor == null ? valores.remove(chave) : valores[chave] = valor;
}

const _dados = DadosDoAviso(versao: '0.1.16', perfil: 'aluno', curso: 'Bacharelado em Direito', periodo: '8');

void main() {
  late _GuardaEmMemoria guarda;
  late List<Map<String, Object>> enviados;
  late DateTime agora;
  late bool respostaOk;
  late Metricas metricas;

  setUp(() {
    guarda = _GuardaEmMemoria();
    enviados = [];
    agora = DateTime(2026, 12, 3, 10);
    respostaOk = true;
    metricas = Metricas(
      guarda: guarda,
      enviar: (aviso) async {
        enviados.add(aviso);
        return respostaOk;
      },
      agora: () => agora,
    );
    // A pessoa já respondeu "Entendi" ao aviso da Início (sem isso nada é enviado).
    guarda.valores['metricas_aviso_visto'] = '1';
  });

  test('o aviso só tem os campos permitidos, nunca nome, CPF ou matrícula', () {
    final aviso = montarAviso(tipo: 'dia', dados: _dados, areas: {'ru', 'notas'});
    expect(aviso.keys.toSet(), {'tipo', 'plataforma', 'versao', 'perfil', 'curso', 'periodo', 'areas'});
    expect(aviso['plataforma'], 'android');
    expect(aviso['areas'], ['notas', 'ru']);
    expect(montarAviso(tipo: 'login', dados: _dados).containsKey('areas'), isFalse);
    final semCurso = montarAviso(
      tipo: 'dia',
      dados: const DadosDoAviso(versao: '0.1.16', perfil: 'professor'),
    );
    expect(semCurso.containsKey('curso'), isFalse);
    expect(semCurso.containsKey('periodo'), isFalse);
  });

  test('na primeira saída manda o login (uma vez por instalação) e o aviso do dia', () async {
    await metricas.aoSairDoApp(_dados);
    expect(enviados.map((a) => a['tipo']), ['login', 'dia']);
    await metricas.aoSairDoApp(_dados);
    expect(enviados, hasLength(2));
  });

  test('no dia seguinte manda o aviso do dia de novo, mas não o login', () async {
    await metricas.aoSairDoApp(_dados);
    agora = DateTime(2026, 12, 4, 8);
    await metricas.aoSairDoApp(_dados);
    expect(enviados.map((a) => a['tipo']), ['login', 'dia', 'dia']);
  });

  test('as áreas usadas no dia vão no aviso; área fora da lista é ignorada; zeram no dia seguinte', () async {
    await metricas.usouArea('qr');
    await metricas.usouArea('qr');
    await metricas.usouArea('notas');
    await metricas.usouArea('senha');
    await metricas.aoSairDoApp(_dados);
    expect(enviados.last['areas'], ['notas', 'qr']);

    agora = DateTime(2026, 12, 4, 8);
    await metricas.usouArea('ru');
    await metricas.aoSairDoApp(_dados);
    expect(enviados.last['areas'], ['ru']);
  });

  test('áreas de ontem não enviadas não passam para hoje', () async {
    await metricas.usouArea('notas');
    agora = DateTime(2026, 12, 4, 8);
    await metricas.aoSairDoApp(_dados);
    expect(enviados.last['areas'], isEmpty);
  });

  test('com a chave desligada não manda nada nem guarda áreas', () async {
    await metricas.escolher(false);
    await metricas.usouArea('qr');
    await metricas.aoSairDoApp(_dados);
    expect(enviados, isEmpty);
    expect(guarda.valores.keys.toSet(), {'metricas_desligado', 'metricas_aviso_visto'});
  });

  test('se o envio falhar, tenta de novo na próxima saída do mesmo dia', () async {
    respostaOk = false;
    await metricas.aoSairDoApp(_dados);
    respostaOk = true;
    await metricas.aoSairDoApp(_dados);
    expect(enviados.map((a) => a['tipo']), ['login', 'login', 'dia']);
  });

  test('se o envio der erro de rede, não quebra o app', () async {
    final comErro = Metricas(guarda: guarda, enviar: (_) async => throw Exception('sem rede'), agora: () => agora);
    await comErro.aoSairDoApp(_dados);
    expect(guarda.valores.containsKey('metricas_login_enviado'), isFalse);
  });

  group('chave "Compartilhar estatísticas anônimas de uso"', () {
    setUp(() => FlutterSecureStorage.setMockInitialValues({}));

    test('vem ligada e liga a instância do app', () async {
      await Preferencias.instancia.carregar();
      expect(Preferencias.instancia.compartilharMetricas, isTrue);
      expect(metricasDoApp.ligado, isTrue);
    });

    test('desligar vale na hora e continua desligada ao abrir de novo', () async {
      await Preferencias.instancia.carregar();
      await Preferencias.instancia.definirCompartilharMetricas(false);
      expect(metricasDoApp.ligado, isFalse);
      await Preferencias.instancia.carregar();
      expect(Preferencias.instancia.compartilharMetricas, isFalse);
      expect(metricasDoApp.ligado, isFalse);
    });
  });

  group('número aleatório do aparelho (sem ligação com o CPF), migração e concorrência', () {
    test('sortearConta: 64 hex minúsculos, diferente a cada sorteio', () {
      final a = sortearConta();
      expect(a, matches(RegExp(r'^[0-9a-f]{64}$')));
      expect(sortearConta(), isNot(a));
    });

    test('o mesmo número vai no login e no dia, e continua igual nos dias seguintes', () async {
      await metricas.aoSairDoApp(_dados);
      agora = DateTime(2026, 12, 4, 9);
      await metricas.aoSairDoApp(_dados);
      expect(enviados, hasLength(3));
      expect(enviados.map((a) => a['conta']).toSet(), hasLength(1));
      expect(enviados.first['conta'], matches(RegExp(r'^[0-9a-f]{64}$')));
    });

    test('o código antigo, tirado do CPF, é apagado ao abrir e nunca vai no aviso', () async {
      final g = _GuardaEmMemoria();
      g.valores['metricas_conta_token'] = '8350aa50bbf25ebeface32cd1bdf64dca2f96d228415a809efdef7c8ffed9f54';
      g.valores['metricas_desligado'] = '1'; // mesmo com as estatísticas desligadas
      await Metricas(guarda: g, enviar: (_) async => true, agora: () => agora).carregar();
      expect(g.valores.containsKey('metricas_conta_token'), isFalse);
    });

    test('migração de versão antiga: envia loginJaContado: true no primeiro dia e depois omite', () async {
      final g = _GuardaEmMemoria();
      g.valores['metricas_aviso_visto'] = '1';
      g.valores['metricas_login_enviado'] = '1';
      g.valores['metricas_conta_token'] = '8350aa50bbf25ebeface32cd1bdf64dca2f96d228415a809efdef7c8ffed9f54';
      final migrado = Metricas(
        guarda: g,
        enviar: (a) async {
          enviados.add(a);
          return true;
        },
        agora: () => agora,
        sortear: () => 'a' * 64,
      );
      await migrado.aoSairDoApp(_dados);
      expect(enviados, hasLength(1));
      expect(enviados.single['tipo'], 'dia');
      expect(enviados.single['conta'], 'a' * 64);
      expect(enviados.single['loginJaContado'], isTrue);

      agora = DateTime(2026, 12, 4, 9);
      await migrado.aoSairDoApp(_dados);
      expect(enviados, hasLength(2));
      expect(enviados.last.containsKey('loginJaContado'), isFalse);
    });

    test('Sair apaga o número (o próximo login sorteia outro) mas preserva a escolha de privacidade', () async {
      await metricas.aoSairDoApp(_dados);
      final primeiro = enviados.first['conta'];
      await metricas.escolher(false);
      await metricas.limparConta();
      expect(guarda.valores.containsKey('metricas_aparelho'), isFalse);
      expect(metricas.ligado, isFalse);
      expect(metricas.avisoVisto, isTrue);
      await metricas.escolher(true);
      enviados.clear();
      await metricas.aoSairDoApp(_dados);
      expect(enviados.first['conta'], isNot(primeiro));
    });

    test('chamadas concorrentes a aoSairDoApp não disparam envios duplicados', () async {
      var disparos = 0;
      final g = _GuardaEmMemoria();
      g.valores['metricas_aviso_visto'] = '1';
      final conc = Metricas(
        guarda: g,
        enviar: (a) async {
          disparos++;
          await Future<void>.delayed(const Duration(milliseconds: 20));
          enviados.add(a);
          return true;
        },
        agora: () => agora,
      );
      await Future.wait([conc.aoSairDoApp(_dados), conc.aoSairDoApp(_dados)]);
      expect(disparos, 2);
      expect(enviados.map((a) => a['tipo']), ['login', 'dia']);
    });
  });
}
