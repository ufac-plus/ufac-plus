import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:timezone/data/latest.dart' as fusos;
import 'package:timezone/timezone.dart' as tz;

import 'avisos_classroom.dart' show AvisoPlanejado;
import 'biblioteca.dart';

// "Lembrar devolução" (issue #8): aviso local 2 dias antes do prazo de um livro "Com você". O prazo vem do
// próprio site (campo dataEntrega do empréstimo ativo) ou, se o site não trouxer, a pessoa informa. O app
// nunca calcula prazo. Fica no cofre do celular, que "Sair" apaga; nada sai do aparelho.
const _primeiroId = 7300; // Classroom: 7100–7106; refeição: 7200–7241
const _maximo = 20;
const diasAntesDevolucao = 2;
const horaAvisoDevolucao = 9;

class LembreteDevolucao {
  const LembreteDevolucao({required this.titulo, required this.retirada, required this.prazo});
  final String titulo;
  final DateTime retirada, prazo;

  bool eDo(EmprestimoHistorico e) => e.titulo == titulo && e.retirada == retirada;

  Map<String, Object?> paraMapa() =>
      {'t': titulo, 'r': retirada.toIso8601String(), 'p': prazo.toIso8601String()};

  static LembreteDevolucao deMapa(Map<String, dynamic> m) => LembreteDevolucao(
        titulo: m['t'] as String,
        retirada: DateTime.parse(m['r'] as String),
        prazo: DateTime.parse(m['p'] as String),
      );
}

String _diaMes(DateTime d) => '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}';

/// Às [horaAvisoDevolucao]h, [diasAntesDevolucao] dias antes do prazo. Se esse momento já passou, não agenda.
List<AvisoPlanejado> planejarDevolucoes(List<LembreteDevolucao> lista, DateTime agora) => [
      for (var i = 0; i < lista.length && i < _maximo; i++)
        if (DateTime(lista[i].prazo.year, lista[i].prazo.month, lista[i].prazo.day - diasAntesDevolucao,
            horaAvisoDevolucao)
            case final quando when quando.isAfter(agora))
          AvisoPlanejado(
            id: _primeiroId + i,
            quando: quando,
            titulo: 'Devolver livro em $diasAntesDevolucao dias',
            texto: '${lista[i].titulo} · devolva ou renove até ${_diaMes(lista[i].prazo)}',
          ),
    ];

/// Depois de ler o histórico: segue o prazo novo do site (ex.: renovação) e larga o livro que saiu do
/// "Com você". Livro que não aparece na leitura fica como está.
List<LembreteDevolucao> sincronizarDevolucoes(
  List<LembreteDevolucao> lista,
  List<EmprestimoHistorico> historico,
  DateTime agora,
) {
  final novos = <LembreteDevolucao>[];
  for (final l in lista) {
    final e = historico.where(l.eDo).firstOrNull;
    if (e == null) {
      novos.add(l);
    } else if (e.comVoce(agora)) {
      final p = e.prazo(agora);
      novos.add(p == null ? l : LembreteDevolucao(titulo: l.titulo, retirada: l.retirada, prazo: p));
    }
  }
  return novos;
}

class LembretesDevolucao extends ChangeNotifier {
  LembretesDevolucao._();
  static final instancia = LembretesDevolucao._();

  static const _cofre = FlutterSecureStorage();
  static const _chave = 'lembretes_devolucao';

  final _plugin = FlutterLocalNotificationsPlugin();
  bool _iniciado = false;
  List<LembreteDevolucao> lista = [];

  LembreteDevolucao? doEmprestimo(EmprestimoHistorico e) => lista.where((l) => l.eDo(e)).firstOrNull;

  Future<void> carregar() async {
    try {
      final salvo = await _cofre.read(key: _chave);
      lista = salvo == null
          ? []
          : [for (final m in jsonDecode(salvo) as List) LembreteDevolucao.deMapa(m as Map<String, dynamic>)];
    } catch (_) {
      lista = [];
    }
    notifyListeners();
  }

  Future<void> _gravar() async {
    await _cofre.write(key: _chave, value: jsonEncode([for (final l in lista) l.paraMapa()]));
    notifyListeners();
    await _reagendar();
  }

  /// Liga o lembrete. Devolve false se já faltam menos de [diasAntesDevolucao] dias (não há o que agendar).
  Future<bool> ligar(EmprestimoHistorico e, DateTime prazo) async {
    await _pedirPermissao();
    lista = [...lista.where((l) => !l.eDo(e)), LembreteDevolucao(titulo: e.titulo, retirada: e.retirada, prazo: prazo)];
    await _gravar();
    return planejarDevolucoes([lista.last], DateTime.now()).isNotEmpty;
  }

  Future<void> desligar(EmprestimoHistorico e) async {
    lista = lista.where((l) => !l.eDo(e)).toList();
    await _gravar();
  }

  Future<void> sincronizar(List<EmprestimoHistorico> historico) async {
    if (lista.isEmpty) return;
    final novos = sincronizarDevolucoes(lista, historico, DateTime.now());
    if (jsonEncode([for (final l in novos) l.paraMapa()]) == jsonEncode([for (final l in lista) l.paraMapa()])) return;
    lista = novos;
    await _gravar();
  }

  /// Ao abrir o app: refaz a agenda (o Android pode ter perdido algo).
  Future<void> aoAbrirApp() async {
    await carregar();
    await _reagendar();
  }

  /// "Sair": o cofre já foi apagado; aqui a memória e os avisos agendados.
  Future<void> limpar() async {
    lista = [];
    notifyListeners();
    await _reagendar();
  }

  Future<void> _iniciar() async {
    if (_iniciado) return;
    fusos.initializeTimeZones();
    await _plugin.initialize(
      settings: const InitializationSettings(android: AndroidInitializationSettings('ic_notificacao')),
    );
    _iniciado = true;
  }

  AndroidFlutterLocalNotificationsPlugin? get _android =>
      _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();

  Future<void> _pedirPermissao() async {
    try {
      await _iniciar();
      await _android?.requestNotificationsPermission();
    } catch (_) {}
  }

  Future<void> _reagendar() async {
    try {
      await _iniciar();
      for (var i = 0; i < _maximo; i++) {
        await _plugin.cancel(id: _primeiroId + i);
      }
      for (final a in planejarDevolucoes(lista, DateTime.now())) {
        await _plugin.zonedSchedule(
          id: a.id,
          scheduledDate: tz.TZDateTime.from(a.quando, tz.UTC),
          title: a.titulo,
          body: a.texto,
          notificationDetails: NotificationDetails(
            android: AndroidNotificationDetails(
              'devolucao',
              'Devolução de livros',
              channelDescription: '2 dias antes do prazo de um livro da Biblioteca',
              styleInformation: BigTextStyleInformation(a.texto),
              visibility: NotificationVisibility.private,
            ),
          ),
          androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
        );
      }
    } catch (e) {
      debugPrint('Lembrete de devolução: não consegui agendar (${e.runtimeType})');
    }
  }
}
