// Sem internet não é culpa da Ufac (issue #51, como o web app 1.12): quando o celular está sem conexão, as
// falhas dizem "Sem internet agora." em vez de "Não consegui falar com o eTICKET/Portal/Biblioteca".
// Quem diz se há rede é o próprio Android (ConnectivityManager); nada é enviado para testar.
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

const semInternetAgora = 'Sem internet agora.';

class Rede extends ChangeNotifier {
  Rede._();
  static final instancia = Rede._();

  static const _canal = EventChannel('maisufac/rede');

  /// Sem resposta do Android (nos testes, por exemplo), vale como conectado: a frase de antes continua.
  bool conectado = true;

  void iniciar() {
    _canal.receiveBroadcastStream().listen((v) {
      if (v is! bool || v == conectado) return;
      conectado = v;
      notifyListeners();
    }, onError: (_) {});
  }
}

/// [frase] quando há internet; sem ela, "Sem internet agora." seguido de [resto] (o que continua valendo, como
/// "Mostrando os dados salvos.").
String fraseDeFalha(String frase, {String resto = ''}) =>
    Rede.instancia.conectado ? frase : (resto.isEmpty ? semInternetAgora : '$semInternetAgora $resto');
