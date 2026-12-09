import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Onde é cada aula, digitado pela pessoa em Horários. O portal tem o campo, mas ele nunca vem preenchido
/// (docs/reconhecimento.md). Fica só no celular, no cofre, como as faltas anotadas: "Limpar dados salvos"
/// não apaga (foi a pessoa que digitou); "Sair" apaga.
class LocaisDasAulas extends ChangeNotifier {
  LocaisDasAulas._();
  static final instancia = LocaisDasAulas._();

  static const _cofre = FlutterSecureStorage();
  static const _chave = 'locais_aulas';
  static const tamanhoMaximo = 40;

  /// Só para testes: guarda na memória em vez do cofre.
  @visibleForTesting
  static bool semCofre = false;

  Map<String, String> _locais = {};

  /// O local da disciplina, ou null se a pessoa não digitou.
  String? de(String disciplina) => _locais[_normalizar(disciplina)];

  static String _normalizar(String disciplina) => disciplina.trim().toUpperCase();

  Future<void> carregar() async {
    if (semCofre) return;
    try {
      final salvo = await _cofre.read(key: _chave);
      final m = salvo == null ? const <String, dynamic>{} : jsonDecode(salvo) as Map<String, dynamic>;
      _locais = {for (final e in m.entries) e.key: '${e.value}'};
    } catch (_) {
      _locais = {};
    }
    notifyListeners();
  }

  /// Texto vazio apaga o local.
  Future<void> definir(String disciplina, String local) async {
    final limpo = local.replaceAll(RegExp(r'\s+'), ' ').trim();
    final texto = limpo.length > tamanhoMaximo ? limpo.substring(0, tamanhoMaximo) : limpo;
    final chave = _normalizar(disciplina);
    if (texto.isEmpty) {
      _locais.remove(chave);
    } else {
      _locais[chave] = texto;
    }
    notifyListeners();
    if (!semCofre) await _cofre.write(key: _chave, value: jsonEncode(_locais));
  }

  /// "Sair": apaga tudo.
  Future<void> limpar() async {
    _locais = {};
    notifyListeners();
    if (!semCofre) await _cofre.delete(key: _chave);
  }
}
