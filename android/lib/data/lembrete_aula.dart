import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest.dart' as fusos;
import 'package:timezone/timezone.dart' as tz;

import '../ui/formatos.dart';
import 'academico.dart';
import 'avisos_classroom.dart' show AvisoPlanejado;
import 'calendario_academico.dart';
import 'perfil.dart';
import 'preferencias.dart';
import 'professor.dart';
import 'repositorio_portal.dart';
import 'repositorio_professor.dart';

// Aviso de "Próxima aula" (issue #34, paridade com o iPhone): notificação local 15 min antes de cada aula, para
// alunos e professores, fora dos feriados. Monta a agenda com os horários já salvos no celular, para os próximos
// 7 dias, e refaz a cada abertura do app e a cada leitura nova dos horários; nada roda em segundo plano nos sites
// da Ufac. O texto só tem a disciplina e o horário (nunca matrícula, QR ou saldo).
const _primeiroId = 7500; // Classroom: 7100–7106; refeição: 7200–7241; devolução: a partir de 7300
const _maximo = 100;
const _dias = 7;
const antecedenciaAula = 15; // minutos, como no iPhone

/// Os avisos dos próximos [_dias] dias. Ponto facultativo (Carnaval, Corpus Christi) continua tendo aviso,
/// porque pode haver aula; feriado não. Aula fora do período dela (valeDe/valeAte) também não.
List<AvisoPlanejado> planejarAvisosAula(List<Aula> aulas, DateTime agora) {
  final avisos = <AvisoPlanejado>[];
  for (var d = 0; d < _dias; d++) {
    final dia = DateTime(agora.year, agora.month, agora.day + d);
    if (semAula(dia)) continue; // feriado, recesso ou férias
    final doDia = aulas.where((a) => a.diaSemana == dia.weekday && a.valeNoDia(dia)).toList()
      ..sort((a, b) => a.inicioMin.compareTo(b.inicioMin));
    final vistos = <int>{};
    for (final a in doDia) {
      // Duas linhas do quadro no mesmo horário (turma dividida) viram um aviso só.
      if (!vistos.add(a.inicioMin)) continue;
      final quando = DateTime(dia.year, dia.month, dia.day, 0, a.inicioMin - antecedenciaAula);
      if (!quando.isAfter(agora) || avisos.length >= _maximo) continue;
      avisos.add(AvisoPlanejado(
        id: _primeiroId + avisos.length,
        quando: quando,
        titulo: a.disciplina,
        texto: 'Começa às ${formatarHoraMin(a.inicioMin)}, daqui a $antecedenciaAula minutos.',
      ));
    }
  }
  return avisos;
}

/// Os horários de quem está usando: as aulas do aluno ou as turmas do professor.
List<Aula> aulasDoPerfil() => Perfil.instancia.ehProfessor
    ? aulasDoProfessor(RepositorioProfessor.instancia.turmas ?? const [])
    : RepositorioPortal.instancia.aulas ?? const [];

class LembreteAula {
  LembreteAula._();
  static final instancia = LembreteAula._();

  final _plugin = FlutterLocalNotificationsPlugin();
  bool _iniciado = false;

  AndroidFlutterLocalNotificationsPlugin? get _android =>
      _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();

  Future<void> _iniciar() async {
    if (_iniciado) return;
    fusos.initializeTimeZones();
    await _plugin.initialize(
      settings: const InitializationSettings(android: AndroidInitializationSettings('ic_notificacao')),
    );
    _iniciado = true;
  }

  /// Ao ligar: pede a permissão de notificação e a de alarme exato. Devolve se o alarme exato ficou permitido.
  Future<bool> pedirPermissoes() async {
    try {
      await _iniciar();
      await _android?.requestNotificationsPermission();
      if (await _android?.canScheduleExactNotifications() == true) return true;
      await _android?.requestExactAlarmsPermission();
      return await _android?.canScheduleExactNotifications() ?? false;
    } catch (_) {
      return false;
    }
  }

  /// Refaz a agenda inteira com os horários salvos de agora.
  Future<void> reagendar() async {
    try {
      await _iniciar();
      await cancelar();
      if (!Preferencias.instancia.avisarAula) return;
      if (await _android?.areNotificationsEnabled() == false) return;
      final exato = await _android?.canScheduleExactNotifications() ?? false;
      for (final a in planejarAvisosAula(aulasDoPerfil(), DateTime.now())) {
        await _plugin.zonedSchedule(
          id: a.id,
          scheduledDate: tz.TZDateTime.from(a.quando, tz.UTC),
          title: a.titulo,
          body: a.texto,
          notificationDetails: const NotificationDetails(
            android: AndroidNotificationDetails(
              'aula',
              'Próxima aula',
              channelDescription: '15 minutos antes de cada aula',
              visibility: NotificationVisibility.private,
            ),
          ),
          androidScheduleMode:
              exato ? AndroidScheduleMode.exactAllowWhileIdle : AndroidScheduleMode.inexactAllowWhileIdle,
        );
      }
    } catch (e) {
      debugPrint('Aviso de aula: não consegui agendar (${e.runtimeType})');
    }
  }

  Future<void> cancelar() async {
    try {
      await _iniciar();
      for (var i = 0; i < _maximo; i++) {
        await _plugin.cancel(id: _primeiroId + i);
      }
    } catch (_) {}
  }
}
