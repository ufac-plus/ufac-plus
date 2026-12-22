import 'package:flutter/material.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../data/atualizacoes.dart';
import '../data/aviso_monitoria.dart';
import '../data/classroom.dart';
import '../data/lembrete_aula.dart';
import '../data/lembrete_devolucao.dart';
import '../data/lembrete_refeicao.dart';
import '../data/metricas.dart';
import '../data/perfil.dart';
import '../data/repositorio_biblioteca.dart';
import '../data/repositorio_portal.dart';
import '../data/repositorio_professor.dart';
import '../data/repositorio_ru.dart';
import '../data/selo_icone.dart';
import '../data/widget_horarios.dart';
import '../theme/app_medidas.dart';
import '../ui/barra_inferior.dart';
import '../ui/tela_atual.dart';
import 'horarios.dart';
import 'inicio.dart';
import 'notas.dart';
import 'professor.dart';
import 'biblioteca.dart';
import 'ru.dart';

/// Estrutura principal: as 5 abas e a barra inferior.
class Casca extends StatefulWidget {
  const Casca({super.key});

  @override
  State<Casca> createState() => _CascaState();
}

const _nomesDasAbas = ['Início', 'Horários', 'Notas', 'Biblioteca', 'RU'];
const _nomesDasAbasProfessor = ['Início', 'Horários', 'Turmas', 'Relatórios', 'RU'];

// Área de cada aba nas métricas anônimas (lista em data/metricas.dart).
const _areasDasAbas = ['inicio', 'horarios', 'notas', 'biblioteca', 'ru'];
const _areasDasAbasProfessor = ['inicio', 'horarios', 'turmas', 'relatorios', 'ru'];

class _CascaState extends State<Casca> with WidgetsBindingObserver {
  int _indice = 0;
  final _abertas = <int>{};

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    metricasDoApp.usouArea('inicio');
    RepositorioRu.instancia.aoAbrirApp();
    // Refaz os lembretes de refeição dos próximos 14 dias (com o saldo guardado; a leitura nova atualiza).
    LembreteRefeicao.instancia.reagendar(saldo: RepositorioRu.instancia.saldo);
    // E os de "Próxima aula" dos próximos 7 dias, com os horários salvos (issue #34).
    LembreteAula.instancia.reagendar();
    final professor = Perfil.instancia.ehProfessor;
    if (professor) {
      RepositorioProfessor.instancia.aoAbrirApp();
    } else {
      RepositorioPortal.instancia.aoAbrirApp();
      // O Classroom do app lê como aluno; para professor ainda não serve.
      AtividadesDaSemana.instancia.aoAbrirApp();
      // Lista pública da Prograd, só com o aviso ligado e no máximo a cada 6 h.
      AvisoMonitoria.instancia.conferir();
    }
    Atualizacoes.instancia.aoAbrirApp();
    // Widget "Aulas de hoje": regrava os próximos dias e passa a acompanhar as leituras, o Sair e o Limpar.
    WidgetHorarios.instancia.iniciar();
    LembretesDevolucao.instancia.aoAbrirApp();
    // Número de pendências no ícone (só com a chave ligada nas Configurações).
    SeloIcone.instancia.iniciar();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState estado) {
    if (estado == AppLifecycleState.resumed) {
      RepositorioRu.instancia.aoVoltarParaOApp();
      if (!Perfil.instancia.ehProfessor) AtividadesDaSemana.instancia.aoVoltarParaOApp();
    } else if (estado == AppLifecycleState.paused) {
      _avisarMetricas();
    }
  }

  /// Métricas anônimas (issue #25): ao sair do app, no máximo um aviso por dia. Só curso e período da Ufac,
  /// nunca nome ou matrícula.
  Future<void> _avisarMetricas() async {
    final professor = Perfil.instancia.ehProfessor;
    final id = professor ? null : RepositorioPortal.instancia.identificacao;
    final versao = (await PackageInfo.fromPlatform()).version;
    await metricasDoApp.aoSairDoApp(
      DadosDoAviso(versao: versao, perfil: professor ? 'professor' : 'aluno', curso: id?.curso, periodo: id?.periodo),
    );
  }

  @override
  Widget build(BuildContext context) {
    final professor = Perfil.instancia.ehProfessor;
    final abas = professor
        ? [
            TelaInicioProfessor(abrirRu: () => setState(() => _indice = 4)),
            const TelaHorarios(professor: true),
            const TelaTurmasProfessor(),
            const TelaRelatoriosProfessor(),
            const TelaRu(),
          ]
        : [
            TelaInicio(
              abrirRu: () => setState(() => _indice = 4),
              abrirBiblioteca: () {
                RepositorioBiblioteca.instancia.aoAbrirAba();
                setState(() => _indice = 3);
              },
              abrirNotas: () {
                RepositorioPortal.instancia.verNovidades();
                setState(() => _indice = 2);
              },
            ),
            const TelaHorarios(),
            const TelaNotas(),
            const TelaBiblioteca(),
            const TelaRu(),
          ];
    // Cada aba só é montada na primeira vez que a pessoa a abre: o app abre mais rápido.
    _abertas.add(_indice);
    return Scaffold(
      body: IndexedStack(
        index: _indice,
        children: [
          for (var i = 0; i < abas.length; i++)
            // Aba escondida fica parada: sem animação rodando por trás (bateria e processador).
            TickerMode(
              enabled: i == _indice,
              child: AnimatedOpacity(
                opacity: i == _indice ? 1 : 0,
                duration: AppMedidas.transicao,
                child: _abertas.contains(i) ? abas[i] : const SizedBox.shrink(),
              ),
            ),
        ],
      ),
      bottomNavigationBar: BarraInferior(
        indice: _indice,
        professor: professor,
        aoEscolher: (i) {
          telaAtual = (professor ? _nomesDasAbasProfessor : _nomesDasAbas)[i];
          metricasDoApp.usouArea((professor ? _areasDasAbasProfessor : _areasDasAbas)[i]);
          // A Biblioteca só lê o site quando a pessoa abre a aba (e no máximo a cada 6 horas).
          if (!professor && i == 3) RepositorioBiblioteca.instancia.aoAbrirAba();
          if (!professor && i == 2) RepositorioPortal.instancia.verNovidades();
          setState(() => _indice = i);
        },
      ),
    );
  }
}
