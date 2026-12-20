import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';

import '../config.dart';
import '../ui/componentes.dart';

/// Mesmo texto do iPhone. Só o link público do site: nenhum dado da pessoa vai junto.
const textoCompartilharApp = 'MaisUfac: Portal do Aluno e RU da Ufac num app só. Instale pelo site:';

String mensagemCompartilharApp() => '$textoCompartilharApp $urlSite';

/// Abre a folha de compartilhar do Android (WhatsApp, Telegram, Mensagens...).
/// Se ela não abrir, copia o link e avisa.
Future<void> compartilharApp(BuildContext context) async {
  final mensageiro = ScaffoldMessenger.of(context);
  try {
    await SharePlus.instance.share(ShareParams(text: mensagemCompartilharApp(), subject: 'MaisUfac'));
  } catch (_) {
    await Clipboard.setData(ClipboardData(text: mensagemCompartilharApp()));
    mensageiro
      ..hideCurrentSnackBar()
      ..showSnackBar(const SnackBar(content: Text('Link do MaisUfac copiado.')));
  }
}

/// Botão do cabeçalho da Início, antes dos outros.
class BotaoCompartilharApp extends StatelessWidget {
  const BotaoCompartilharApp({super.key});

  @override
  Widget build(BuildContext context) => BotaoRedondo(
        icone: Icons.share_rounded,
        descricao: 'Compartilhar o MaisUfac',
        aoTocar: () => compartilharApp(context),
      );
}
