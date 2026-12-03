import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as caminho;
import 'package:path_provider/path_provider.dart';

import '../config.dart';

/// Métricas anônimas de uso (issue #25, decisão de Arthur e Matheus em 03/12/2026).
/// Só dois avisos, ao sair do app: 'login' uma vez por instalação e 'dia' uma vez por dia.
/// Levam só plataforma, versão, perfil, curso, período e as áreas usadas no dia (sim ou não).
/// Nunca: nome, CPF, matrícula, QR, senha, cookies, notas, faltas, saldo, foto ou qualquer ID.
/// O Worker só soma contadores por dia (iphone/worker/src/metricas.js).

/// Mesma lista do Worker; outra área é ignorada.
const areasDeMetricas = {
  'inicio', 'horarios', 'notas', 'biblioteca', 'ru', 'qr', 'recarga', //
  'historico', 'relatorios', 'classroom', 'editais', 'mapa', 'turmas',
};

class DadosDoAviso {
  const DadosDoAviso({required this.versao, required this.perfil, this.curso, this.periodo});
  final String versao, perfil;
  final String? curso, periodo;
}

Map<String, Object> montarAviso({required String tipo, required DadosDoAviso dados, Set<String> areas = const {}}) => {
  'tipo': tipo,
  'plataforma': 'android',
  'versao': dados.versao,
  'perfil': dados.perfil,
  if (dados.curso?.trim().isNotEmpty ?? false) 'curso': dados.curso!.trim(),
  if (dados.periodo?.trim().isNotEmpty ?? false) 'periodo': dados.periodo!.trim(),
  if (tipo == 'dia') 'areas': (areas.toList()..sort()),
};

/// Onde o app lembra o que já mandou. Fora do cofre e do cache: "Sair" e "Limpar dados" não zeram o login,
/// senão a mesma instalação contaria duas vezes.
abstract class GuardaMetricas {
  Future<String?> ler(String chave);
  Future<void> gravar(String chave, String? valor);
}

typedef EnviarAviso = Future<bool> Function(Map<String, Object> aviso);

class Metricas {
  Metricas({required this.guarda, required this.enviar, DateTime Function()? agora}) : _agora = agora ?? DateTime.now;

  static const _login = 'metricas_login_enviado';
  static const _diaEnviado = 'metricas_dia_enviado';
  static const _areas = 'metricas_areas';
  static const _desligado = 'metricas_desligado';
  static const _visto = 'metricas_aviso_visto';

  final GuardaMetricas guarda;
  final EnviarAviso enviar;
  final DateTime Function() _agora;

  /// Chave "Compartilhar estatísticas anônimas de uso" das Configurações.
  bool ligado = true;

  /// A pessoa já respondeu ao aviso da Início (ou mexeu na chave). Antes disso nada é enviado.
  bool avisoVisto = false;
  bool carregado = false;
  Future<void>? _carga;

  /// Lê a escolha guardada. Ela fica fora do cofre: "Sair" não religa o que a pessoa desligou.
  Future<void> carregar() => _carga ??= _ler();

  Future<void> _ler() async {
    ligado = await guarda.ler(_desligado) == null;
    avisoVisto = await guarda.ler(_visto) != null;
    carregado = true;
  }

  /// Resposta ao aviso ou chave das Configurações.
  Future<void> escolher(bool compartilhar) async {
    await carregar();
    ligado = compartilhar;
    avisoVisto = true;
    await guarda.gravar(_desligado, compartilhar ? null : '1');
    await guarda.gravar(_visto, '1');
    if (!compartilhar) await guarda.gravar(_areas, null);
  }

  String get _hoje {
    final d = _agora();
    return '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
  }

  Future<Set<String>> _areasDeHoje() async {
    final salvo = await guarda.ler(_areas);
    if (salvo == null) return {};
    final partes = salvo.split('|');
    if (partes.length != 2 || partes.first != _hoje || partes.last.isEmpty) return {};
    return partes.last.split(',').toSet();
  }

  Future<void> usouArea(String area) async {
    await carregar();
    if (!ligado || !areasDeMetricas.contains(area)) return;
    final areas = await _areasDeHoje();
    if (areas.add(area)) await guarda.gravar(_areas, '$_hoje|${areas.join(',')}');
  }

  Future<bool> _tentar(Map<String, Object> aviso) async {
    try {
      return await enviar(aviso);
    } catch (_) {
      return false; // sem rede: tenta na próxima saída
    }
  }

  Future<void> aoSairDoApp(DadosDoAviso dados) async {
    await carregar();
    if (!ligado || !avisoVisto) return;
    if (await guarda.ler(_login) == null) {
      if (!await _tentar(montarAviso(tipo: 'login', dados: dados))) return;
      await guarda.gravar(_login, '1');
    }
    final hoje = _hoje;
    if (await guarda.ler(_diaEnviado) == hoje) return;
    if (await _tentar(montarAviso(tipo: 'dia', dados: dados, areas: await _areasDeHoje()))) {
      await guarda.gravar(_diaEnviado, hoje);
    }
  }
}

/// Guarda num arquivo JSON da pasta privada do app.
class GuardaEmArquivo implements GuardaMetricas {
  Map<String, dynamic>? _valores;

  Future<File> _arquivo() async => File(caminho.join((await getApplicationSupportDirectory()).path, 'metricas.json'));

  Future<Map<String, dynamic>> _carregar() async {
    if (_valores != null) return _valores!;
    try {
      _valores = jsonDecode(await (await _arquivo()).readAsString()) as Map<String, dynamic>;
    } catch (_) {
      _valores = {};
    }
    return _valores!;
  }

  @override
  Future<String?> ler(String chave) async => (await _carregar())[chave] as String?;

  @override
  Future<void> gravar(String chave, String? valor) async {
    final v = await _carregar();
    valor == null ? v.remove(chave) : v[chave] = valor;
    try {
      await (await _arquivo()).writeAsString(jsonEncode(v));
    } catch (_) {
      // Sem conseguir gravar, a escolha vale até fechar o app.
    }
  }
}

/// POST com o JSON do aviso. Só o aviso: sem cookie, sem cabeçalho com dado da pessoa.
Future<bool> enviarAvisoAoWorker(Map<String, Object> aviso) async {
  if (urlMetricas.isEmpty) return false;
  final cliente = HttpClient()..connectionTimeout = const Duration(seconds: 10);
  try {
    final pedido = await cliente.postUrl(Uri.parse(urlMetricas));
    pedido.headers.contentType = ContentType.json;
    pedido.headers.set(HttpHeaders.userAgentHeader, 'ufac-plus');
    pedido.write(jsonEncode(aviso));
    final resposta = await pedido.close();
    await resposta.drain<void>();
    return resposta.statusCode == HttpStatus.noContent || resposta.statusCode == HttpStatus.ok;
  } finally {
    cliente.close();
  }
}

/// A instância do app.
final metricasDoApp = Metricas(guarda: GuardaEmArquivo(), enviar: enviarAvisoAoWorker);
