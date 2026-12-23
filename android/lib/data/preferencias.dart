import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../config.dart';
import 'inicio_cartoes.dart';
import 'metricas.dart';
import 'nome_capivara.dart';

/// Escolhas da pessoa. Ficam fora do cache, para "Limpar dados salvos" não apagá-las.
class Preferencias extends ChangeNotifier {
  Preferencias._();
  static final instancia = Preferencias._();

  static const _cofre = FlutterSecureStorage();
  static const _chaveTema = 'pref_tema';
  static const _chaveFeriados = 'pref_avisar_feriados';
  static const _chaveClassroom = 'pref_avisar_classroom';
  static const _chaveSaldoBaixo = 'pref_avisar_saldo_baixo';
  static const _chaveMonitoria = 'pref_avisar_monitoria';
  static const _chaveCalendario = 'pref_avisar_calendario';
  static const _chaveLembrete = 'pref_lembrar_refeicao';
  static const _chaveAula = 'pref_avisar_aula';
  static const _chaveRefeicoes = 'pref_refeicoes_lembrete';
  static const _chaveSelo = 'pref_selo_icone';
  static const _chaveCartoes = 'pref_cartoes_inicio';
  static const _chaveCapivara = 'pref_mostrar_capivara';
  static const _chaveNomeCapivara = 'pref_nome_capivara';
  static const _chaveNotasNovas = 'pref_avisar_notas';

  /// Faixa "Nova nota em…" na Início (issue #52). Ligada por padrão, como no web app.
  bool avisarNotasNovas = true;

  /// Capivara em cima do cartão de identificação (issue #58). Ligada por padrão, como no web app.
  bool mostrarCapivara = true;

  /// Nome que aparece acima da cabeça dela; vazio não mostra nada. Fica só neste celular.
  String nomeCapivara = '';

  /// Cartões da Início, na ordem escolhida (issue #57).
  List<CartaoInicio> cartoesInicio = [...cartoesPadrao];

  ThemeMode tema = ThemeMode.system;
  bool avisarFeriados = true;

  /// Véspera das datas do calendário acadêmico (issue #16), na Início. Ligado por padrão.
  bool avisarCalendario = true;
  bool avisarClassroom = true;

  /// "Saldo baixo" no cartão do RU (issue #14, igual ao iPhone): ligado por padrão.
  bool avisarSaldoBaixo = true;

  /// Aviso de edital novo de monitoria da Prograd: desligado até a pessoa pedir (igual ao iPhone).
  bool avisarMonitoria = false;

  /// Lembrete 15 min antes da refeição (issue #14): desligado até a pessoa pedir. Almoço vem marcado.
  bool lembrarRefeicao = false;

  /// Aviso 15 min antes de cada aula (issue #34): desligado até a pessoa pedir (igual ao iPhone).
  bool avisarAula = false;

  /// Número de pendências no ícone, por uma notificação silenciosa. Desligado até a pessoa pedir.
  bool seloIcone = false;
  Set<Refeicao> refeicoesLembrete = {Refeicao.almoco};
  /// Estatísticas anônimas de uso (issue #25): ligada por padrão, com chave para desligar. A escolha mora
  /// em [metricasDoApp], fora do cofre, para continuar valendo depois do "Sair".
  bool get compartilharMetricas => metricasDoApp.ligado;

  bool get avisoMetricasPendente => metricasDoApp.carregado && !metricasDoApp.avisoVisto;

  Future<void> carregar() async {
    tema = ThemeMode.values.asNameMap()[await _cofre.read(key: _chaveTema)] ?? ThemeMode.system;
    avisarFeriados = await _cofre.read(key: _chaveFeriados) != 'nao';
    avisarCalendario = await _cofre.read(key: _chaveCalendario) != 'nao';
    avisarClassroom = await _cofre.read(key: _chaveClassroom) != 'nao';
    avisarSaldoBaixo = await _cofre.read(key: _chaveSaldoBaixo) != 'nao';
    avisarMonitoria = await _cofre.read(key: _chaveMonitoria) == 'sim';
    lembrarRefeicao = await _cofre.read(key: _chaveLembrete) == 'sim';
    avisarAula = await _cofre.read(key: _chaveAula) == 'sim';
    seloIcone = await _cofre.read(key: _chaveSelo) == 'sim';
    cartoesInicio = lerCartoes(await _cofre.read(key: _chaveCartoes));
    mostrarCapivara = await _cofre.read(key: _chaveCapivara) != 'nao';
    nomeCapivara = limparNomeCapivara(await _cofre.read(key: _chaveNomeCapivara));
    avisarNotasNovas = await _cofre.read(key: _chaveNotasNovas) != 'nao';
    final salvas = await _cofre.read(key: _chaveRefeicoes);
    if (salvas != null) {
      refeicoesLembrete = Refeicao.values.where((r) => salvas.split(',').contains(r.name)).toSet();
    }
    await metricasDoApp.carregar();
    notifyListeners();
  }

  Future<void> definirTema(ThemeMode novo) async {
    tema = novo;
    notifyListeners();
    await _cofre.write(key: _chaveTema, value: novo.name);
  }

  Future<void> definirAvisarFeriados(bool novo) async {
    avisarFeriados = novo;
    notifyListeners();
    await _cofre.write(key: _chaveFeriados, value: novo ? 'sim' : 'nao');
  }

  Future<void> definirAvisarCalendario(bool novo) async {
    avisarCalendario = novo;
    notifyListeners();
    await _cofre.write(key: _chaveCalendario, value: novo ? 'sim' : 'nao');
  }

  Future<void> definirAvisarClassroom(bool novo) async {
    avisarClassroom = novo;
    notifyListeners();
    await _cofre.write(key: _chaveClassroom, value: novo ? 'sim' : 'nao');
  }

  Future<void> definirSeloIcone(bool novo) async {
    seloIcone = novo;
    notifyListeners();
    await _cofre.write(key: _chaveSelo, value: novo ? 'sim' : 'nao');
  }

  Future<void> definirAvisarSaldoBaixo(bool novo) async {
    avisarSaldoBaixo = novo;
    notifyListeners();
    await _cofre.write(key: _chaveSaldoBaixo, value: novo ? 'sim' : 'nao');
  }

  Future<void> definirAvisarMonitoria(bool novo) async {
    avisarMonitoria = novo;
    notifyListeners();
    await _cofre.write(key: _chaveMonitoria, value: novo ? 'sim' : 'nao');
  }

  Future<void> definirLembrarRefeicao(bool novo) async {
    lembrarRefeicao = novo;
    notifyListeners();
    await _cofre.write(key: _chaveLembrete, value: novo ? 'sim' : 'nao');
  }

  Future<void> definirAvisarAula(bool novo) async {
    avisarAula = novo;
    notifyListeners();
    await _cofre.write(key: _chaveAula, value: novo ? 'sim' : 'nao');
  }

  Future<void> definirRefeicoesLembrete(Set<Refeicao> novas) async {
    refeicoesLembrete = novas;
    notifyListeners();
    await _cofre.write(key: _chaveRefeicoes, value: novas.map((r) => r.name).join(','));
  }

  Future<void> definirAvisarNotasNovas(bool novo) async {
    avisarNotasNovas = novo;
    notifyListeners();
    await _cofre.write(key: _chaveNotasNovas, value: novo ? 'sim' : 'nao');
  }

  Future<void> definirMostrarCapivara(bool novo) async {
    mostrarCapivara = novo;
    notifyListeners();
    await _cofre.write(key: _chaveCapivara, value: novo ? 'sim' : 'nao');
  }

  Future<void> definirNomeCapivara(String novo) async {
    nomeCapivara = limparNomeCapivara(novo);
    notifyListeners();
    await _cofre.write(key: _chaveNomeCapivara, value: nomeCapivara);
  }

  Future<void> definirCartoesInicio(List<CartaoInicio> novos) async {
    cartoesInicio = novos;
    notifyListeners();
    await _cofre.write(key: _chaveCartoes, value: gravarCartoes(novos));
  }

  Future<void> definirCompartilharMetricas(bool novo) async {
    final gravar = metricasDoApp.escolher(novo);
    notifyListeners();
    await gravar;
    notifyListeners();
  }

  void limpar() {
    tema = ThemeMode.system;
    avisarFeriados = true;
    avisarCalendario = true;
    avisarClassroom = true;
    avisarSaldoBaixo = true;
    avisarMonitoria = false;
    lembrarRefeicao = false;
    avisarAula = false;
    seloIcone = false;
    refeicoesLembrete = {Refeicao.almoco};
    cartoesInicio = [...cartoesPadrao];
    mostrarCapivara = true;
    nomeCapivara = '';
    avisarNotasNovas = true;
    notifyListeners();
  }
}
