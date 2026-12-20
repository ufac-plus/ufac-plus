import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import 'classroom.dart';
import 'perfil.dart';
import 'preferencias.dart';
import 'professor.dart';
import 'repositorio_professor.dart';

const _idSelo = 7200; // fora das faixas dos outros avisos

/// Quantas coisas esperam a pessoa: atividades do Classroom por entregar (aluno) ou aulas sem chamada (professor).
/// Só conta o que o app já leu; nunca faz leitura nova.
int pendenciasDoSelo({required bool professor, List<Atividade>? atividades, List<TurmaCompleta>? turmas, DateTime? agora}) {
  if (!professor) return atividades?.length ?? 0;
  final hoje = agora ?? DateTime.now();
  return (turmas ?? const <TurmaCompleta>[]).fold<int>(0, (n, t) => n + t.semChamada(hoje).length);
}

/// O Android não tem selo numérico próprio: o ponto no ícone aparece quando há uma notificação ativa, e
/// alguns celulares mostram o número. Então o selo é uma notificação **silenciosa** (sem som, sem vibração,
/// sem subir na tela) com a contagem. Só aparece com a chave ligada e a permissão de notificações.
/// Nada sai do celular e o texto traz só o número, nunca nome de atividade.
class SeloIcone {
  SeloIcone._();
  static final instancia = SeloIcone._();

  final _plugin = FlutterLocalNotificationsPlugin();
  bool _iniciado = false;
  bool _ouvindo = false;
  int _ultimo = -1;

  AndroidFlutterLocalNotificationsPlugin? get _android =>
      _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();

  Future<void> _iniciar() async {
    if (_iniciado) return;
    await _plugin.initialize(
      settings: const InitializationSettings(android: AndroidInitializationSettings('ic_notificacao')),
    );
    _iniciado = true;
  }

  /// Pede a permissão do Android 13+ (o próprio Android só pergunta uma vez).
  Future<bool> pedirPermissao() async {
    try {
      await _iniciar();
      return await _android?.requestNotificationsPermission() ?? false;
    } catch (_) {
      return false;
    }
  }

  /// Passa a acompanhar as leituras do Classroom e do portal do professor, a chave e o Sair.
  void iniciar() {
    if (_ouvindo) return;
    _ouvindo = true;
    AtividadesDaSemana.instancia.addListener(atualizar);
    RepositorioProfessor.instancia.addListener(atualizar);
    Preferencias.instancia.addListener(atualizar);
    atualizar();
  }

  Future<void> atualizar() async {
    try {
      final professor = Perfil.instancia.ehProfessor;
      var total = 0;
      if (Preferencias.instancia.seloIcone) {
        total = pendenciasDoSelo(
          professor: professor,
          atividades: AtividadesDaSemana.instancia.lista,
          turmas: RepositorioProfessor.instancia.turmas,
        );
      }
      if (total == _ultimo) return; // as leituras avisam várias vezes: só mexe quando o número muda
      await _iniciar();
      if (total == 0 || await _android?.areNotificationsEnabled() == false) {
        _ultimo = 0;
        await _plugin.cancel(id: _idSelo);
        return;
      }
      _ultimo = total;
      final texto = professor
          ? (total == 1 ? '1 aula sem chamada' : '$total aulas sem chamada')
          : (total == 1 ? '1 atividade do Classroom' : '$total atividades do Classroom');
      await _plugin.show(
        id: _idSelo,
        title: texto,
        body: 'Toque para abrir o MaisUfac',
        notificationDetails: NotificationDetails(
          android: AndroidNotificationDetails(
            'selo',
            'Selo no ícone',
            channelDescription: 'Um aviso silencioso só para mostrar o número no ícone do app',
            importance: Importance.low,
            priority: Priority.low,
            silent: true,
            onlyAlertOnce: true,
            showWhen: false,
            number: total,
            visibility: NotificationVisibility.private,
          ),
        ),
      );
    } catch (e) {
      debugPrint('Selo no ícone: não consegui atualizar (${e.runtimeType})');
    }
  }
}
