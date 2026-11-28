import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest.dart' as fusos;
import 'package:timezone/timezone.dart' as tz;

import '../config.dart';
import '../screens/ru.dart' show saldoBaixo;
import '../ui/formatos.dart';
import 'avisos_classroom.dart' show AvisoPlanejado;
import 'feriados.dart';
import 'preferencias.dart';

// Lembrete de refeição (issue #14): aviso local 15 min antes, de segunda a sexta, fora dos feriados.
// Agenda 14 dias de uma vez e refaz a cada abertura do app; nada roda em segundo plano nos sites da Ufac.
const _primeiroId = 7200; // faixa só destes avisos (os do Classroom são 7100–7106)
const _dias = 14;
const antecedenciaLembrete = 15; // minutos

int _id(int dia, Refeicao r) => _primeiroId + dia * Refeicao.values.length + r.index;

/// Os lembretes dos próximos [_dias] dias. Ponto facultativo (Carnaval, Corpus Christi) continua tendo
/// lembrete, porque pode haver aula; feriado não. O texto nunca diz que o RU está aberto: só o horário.
/// Com [saldoBaixo], acrescenta o pedido de recarga, sem valor (nem matrícula, nem QR).
List<AvisoPlanejado> planejarLembretes(Set<Refeicao> refeicoes, DateTime agora, {bool saldoBaixo = false}) {
  final avisos = <AvisoPlanejado>[];
  for (var d = 0; d < _dias; d++) {
    final dia = DateTime(agora.year, agora.month, agora.day + d);
    if (dia.weekday > DateTime.friday || semAulaPorFeriado(dia)) continue;
    for (final r in Refeicao.values) {
      if (!refeicoes.contains(r)) continue;
      final h = r.horario;
      final quando = DateTime(dia.year, dia.month, dia.day, 0, h.inicioMin - antecedenciaLembrete);
      if (!quando.isAfter(agora)) continue;
      avisos.add(AvisoPlanejado(
        id: _id(d, r),
        quando: quando,
        titulo: '${r.nome} às ${formatarHoraMin(h.inicioMin)}',
        texto: 'Horário do ${r.nomeMinusculo} no RU: ${formatarHoraMin(h.inicioMin)} às ${formatarHoraMin(h.fimMin)}.'
            '${saldoBaixo ? ' Saldo baixo, recarregue.' : ''}',
      ));
    }
  }
  return avisos;
}

/// Agenda os lembretes no Android. Com alarme exato permitido, chegam na hora; sem ele, o Android pode
/// atrasar alguns minutos.
class LembreteRefeicao {
  LembreteRefeicao._();
  static final instancia = LembreteRefeicao._();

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

  /// Ao ligar: pede a permissão de notificação e a de alarme exato. Devolve se o alarme exato ficou
  /// permitido (se não, a tela avisa que pode atrasar).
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

  /// Refaz a agenda inteira com as escolhas e o saldo de agora. [saldo] null = ainda não lido.
  Future<void> reagendar({double? saldo}) async {
    try {
      await _iniciar();
      await cancelar();
      final prefs = Preferencias.instancia;
      if (!prefs.lembrarRefeicao || prefs.refeicoesLembrete.isEmpty) return;
      if (await _android?.areNotificationsEnabled() == false) return;
      final exato = await _android?.canScheduleExactNotifications() ?? false;
      final baixo = prefs.avisarSaldoBaixo && saldo != null && saldoBaixo(saldo);
      for (final a in planejarLembretes(prefs.refeicoesLembrete, DateTime.now(), saldoBaixo: baixo)) {
        await _plugin.zonedSchedule(
          id: a.id,
          scheduledDate: tz.TZDateTime.from(a.quando, tz.UTC),
          title: a.titulo,
          body: a.texto,
          notificationDetails: const NotificationDetails(
            android: AndroidNotificationDetails(
              'refeicao',
              'Lembrete de refeição',
              channelDescription: '15 minutos antes do café, almoço ou jantar escolhido',
              visibility: NotificationVisibility.private,
            ),
          ),
          androidScheduleMode:
              exato ? AndroidScheduleMode.exactAllowWhileIdle : AndroidScheduleMode.inexactAllowWhileIdle,
        );
      }
    } catch (e) {
      debugPrint('Lembrete de refeição: não consegui agendar (${e.runtimeType})');
    }
  }

  Future<void> cancelar() async {
    try {
      await _iniciar();
      for (var d = 0; d < _dias; d++) {
        for (final r in Refeicao.values) {
          await _plugin.cancel(id: _id(d, r));
        }
      }
    } catch (_) {}
  }
}
