import 'dart:ui' show PlatformDispatcher;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'data/faltas_anotadas.dart';
import 'data/rede.dart';
import 'data/carteira.dart';
import 'data/foto_perfil.dart';
import 'data/metricas.dart';
import 'data/perfil.dart';
import 'data/preferencias.dart';
import 'data/registro.dart';
import 'data/repositorio_portal.dart';
import 'data/repositorio_biblioteca.dart';
import 'data/repositorio_professor.dart';
import 'data/repositorio_ru.dart';
import 'pdf/servico_pdf.dart';
import 'screens/boas_vindas.dart';
import 'screens/casca.dart';
import 'session/sessao.dart';
import 'theme/app_cores.dart';
import 'theme/app_tema.dart';
import 'theme/app_texto.dart';

// Só para tirar prints nos dois temas sem mexer no celular: --dart-define=TEMA=claro|escuro.
const _temaForcado = String.fromEnvironment('TEMA');

/// Anota um erro inesperado no registro do "Relatar um problema" (só o tipo do erro, nunca dados).
void _anotarErro(String onde, Object erro) {
  Registro.instancia
      .registrar('erro', {'onde': onde, 'tipo': erro.runtimeType.toString()})
      .catchError((Object _) {}); // o registro nunca pode derrubar o app
}

/// Roda um passo da abertura sem deixar um erro dele travar o app na tela de abertura.
Future<void> _semTravar(String etapa, Future<void> Function() passo) async {
  try {
    await passo();
  } catch (e) {
    _anotarErro('abertura: $etapa', e);
  }
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  Rede.instancia.iniciar();
  // Proteção geral: um erro que escapou vira uma anotação no registro, e o app continua aberto.
  FlutterError.onError = (detalhes) {
    FlutterError.presentError(detalhes);
    _anotarErro('tela', detalhes.exception);
  };
  PlatformDispatcher.instance.onError = (erro, _) {
    _anotarErro('geral', erro);
    return true;
  };
  // Se uma parte da tela não conseguir ser desenhada, aparece um aviso pequeno no lugar do bloco cinza.
  ErrorWidget.builder = (_) => const _ParteComErro();
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);

  var loginConcluido = false;
  await _semTravar('login', () async => loginConcluido = await Sessao.instancia.loginConcluido());
  // A escolha sobre as estatísticas vale mesmo depois do "Sair", então é lida sempre.
  await _semTravar('métricas', metricasDoApp.carregar);
  if (loginConcluido) {
    // Passos independentes rodam juntos: o app abre mais rápido em celular lento.
    await Future.wait([
      _semTravar('pdf', ServicoPdf.limparTemporarios),
      _semTravar('preferências', Preferencias.instancia.carregar),
      _semTravar('perfil', Perfil.instancia.carregar),
      _semTravar('sistemas', Sessao.instancia.carregarPulados),
      _semTravar('foto', FotoPerfil.instancia.carregar),
      _semTravar('carteira', CarteiraEstudante.instancia.carregar),
      _semTravar('ru', RepositorioRu.instancia.carregarSalvos),
    ]);
    if (Perfil.instancia.ehProfessor) {
      await _semTravar('professor', RepositorioProfessor.instancia.carregarSalvos);
    } else {
      await Future.wait([
        _semTravar('portal', RepositorioPortal.instancia.carregarSalvos),
        _semTravar('biblioteca', RepositorioBiblioteca.instancia.carregarSalvos),
        _semTravar('faltas', FaltasAnotadas.instancia.carregar),
      ]);
    }
  }
  runApp(UfacNoBolso(loginConcluido: loginConcluido));
}

class _ParteComErro extends StatelessWidget {
  const _ParteComErro();

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(16),
    child: Text(
      'Não consegui mostrar esta parte. Feche e abra o app de novo.',
      textDirection: TextDirection.ltr,
      // Pode acontecer fora do tema; aí fica a cor padrão do texto.
      style: AppTexto.apoio.copyWith(color: Theme.of(context).extension<AppCores>()?.secundario),
    ),
  );
}

class UfacNoBolso extends StatelessWidget {
  const UfacNoBolso({super.key, required this.loginConcluido});

  final bool loginConcluido;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([Preferencias.instancia, Perfil.instancia]),
      builder: (context, _) => MaterialApp(
        title: 'MaisUfac',
        debugShowCheckedModeBanner: false,
        // Alunos em azul, professores em âmbar. O ícone é o mesmo para todos.
        theme: Perfil.instancia.ehProfessor ? AppTema.professorClaro : AppTema.claro,
        darkTheme: Perfil.instancia.ehProfessor ? AppTema.professorEscuro : AppTema.escuro,
        themeMode: switch (_temaForcado) {
          'claro' => ThemeMode.light,
          'escuro' => ThemeMode.dark,
          _ => Preferencias.instancia.tema,
        },
        home: loginConcluido ? const Casca() : const TelaBoasVindas(),
      ),
    );
  }
}
