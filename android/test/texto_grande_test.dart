// #51: com a fonte do sistema no máximo (200%) e tela estreita, as telas principais não podem cortar nem estourar.
// O Flutter acusa "A RenderFlex overflowed" como falha do teste, então basta montar cada tela.
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/data/repositorio_portal.dart';
import 'package:ufac_no_bolso/data/repositorio_ru.dart';
import 'package:ufac_no_bolso/screens/biblioteca.dart';
import 'package:ufac_no_bolso/screens/boas_vindas.dart';
import 'package:ufac_no_bolso/screens/carteira.dart';
import 'package:ufac_no_bolso/screens/configuracoes.dart';
import 'package:ufac_no_bolso/screens/creditos.dart';
import 'package:ufac_no_bolso/screens/historico.dart';
import 'package:ufac_no_bolso/screens/menu.dart';
import 'package:ufac_no_bolso/screens/calendario.dart';
import 'package:ufac_no_bolso/screens/casca.dart';
import 'package:ufac_no_bolso/screens/horarios.dart';
import 'package:ufac_no_bolso/screens/notas.dart';
import 'package:ufac_no_bolso/screens/ru.dart';
import 'package:ufac_no_bolso/session/sessao.dart';
import 'package:ufac_no_bolso/theme/app_tema.dart';
import 'package:ufac_no_bolso/ui/edicao_inicio.dart';

Future<void> montar(WidgetTester t, Widget tela, {double largura = 320, double escala = 2}) async {
  t.view.physicalSize = Size(largura * 2, 1400);
  t.view.devicePixelRatio = 2;
  addTearDown(t.view.reset);
  await t.pumpWidget(const SizedBox());
  await t.pumpWidget(
    MediaQuery(
      data: MediaQueryData(size: Size(largura, 700), textScaler: TextScaler.linear(escala)),
      child: MaterialApp(theme: AppTema.claro, home: tela),
    ),
  );
  await t.pump(const Duration(milliseconds: 300));
}

void main() {
  setUpAll(() {
    FlutterSecureStorage.setMockInitialValues({});
    Sessao.instancia.leitor = (_, _) async => const PaginaLida(ResultadoVerificacao.semResposta);
    RepositorioRu.instancia.saldo = 1234.5;
    final agora = DateTime.now();
    final m = agora.hour * 60 + agora.minute;
    RepositorioPortal.instancia
      ..identificacao = const Identificacao(
        nome: 'Maria Aparecida dos Santos Albuquerque',
        curso: 'Licenciatura em Ciências Biológicas',
        periodo: '10',
        semestre: '2° Semestre / 2026',
      )
      ..matricula = '20261234567890'
      ..aulas = [
        Aula(
          disciplina: 'FUNDAMENTOS DE BIOQUÍMICA E BIOLOGIA MOLECULAR',
          diaSemana: agora.weekday,
          inicioMin: m - 30,
          fimMin: m + 60,
        ),
        Aula(disciplina: 'ESTÁGIO SUPERVISIONADO III', diaSemana: agora.weekday, inicioMin: m + 90, fimMin: m + 200),
      ]
      ..notas = [
        NotasDisciplina(
          disciplina: 'Fundamentos de Bioquímica e Biologia Molecular',
          situacao: 'Matrícula',
          faltas: '12',
          cargaHoraria: 72,
        ),
      ]
      ..semestreDasNotas = 's'
      ..notasLidasEm = agora;
  });

  for (final escala in [1.0, 1.5, 2.0]) {
    testWidgets('Início com texto em ${(escala * 100).round()}%', (t) async {
      await montar(t, const Casca(), escala: escala);
    });
  }
  testWidgets('Início personalizando com texto em 200%', (t) async {
    editandoInicio.value = true;
    addTearDown(() => editandoInicio.value = false);
    await montar(t, const Casca());
  });
  testWidgets('Horários com texto em 200%', (t) async {
    await montar(t, const Scaffold(body: TelaHorarios()));
  });
  testWidgets('Notas com texto em 200%', (t) async {
    await montar(t, const Scaffold(body: TelaNotas()));
  });
  testWidgets('RU com texto em 200%', (t) async {
    await montar(t, const Scaffold(body: TelaRu()));
  });
  testWidgets('Calendário com texto em 200%', (t) async {
    await montar(t, const TelaCalendario());
  });
  // Classroom e Recarga ficam de fora: abrem página da web, que não existe no teste.
  final outras = <String, Widget>{
    'Biblioteca': const Scaffold(body: TelaBiblioteca()),
    'Boas-vindas': const TelaBoasVindas(),
    'Carteira': const TelaCarteira(),
    'Configurações': const TelaConfiguracoes(),
    'Créditos': const TelaCreditos(),
    'Histórico': const TelaHistorico(),
    'Menu': const Scaffold(body: TelaMenu()),
  };
  for (final MapEntry(:key, :value) in outras.entries) {
    testWidgets('$key com texto em 200%', (t) => montar(t, value));
  }
}
