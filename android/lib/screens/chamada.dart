import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../config.dart';
import '../data/chamada.dart';
import '../data/professor.dart';
import '../data/repositorio_chamada.dart';
import '../theme/app_cores.dart';
import '../theme/app_medidas.dart';
import '../theme/app_texto.dart';
import '../ui/componentes.dart';
import '../ui/formatos.dart';
import 'acoes_professor.dart';
import 'site_oficial.dart';

// Chamada feita no app (decisão de Arthur, 10/12/2026). O professor marca aqui; o app lança pela própria
// página do portal, relê e confere aluno por aluno. Antes de concluir, pode conferir no portal.

const _diasCurtos = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
String _dataCurta(DateTime d) => '${_diasCurtos[d.weekday - 1]}, ${d.day}/${d.month}';

enum _Etapa { carregando, marcando, lancando, resultado, sessaoExpirada, falhou }

class TelaChamada extends StatefulWidget {
  const TelaChamada({super.key, required this.turma, required this.aula});

  final TurmaProfessor turma;
  final AulaAgenda aula;

  @override
  State<TelaChamada> createState() => _TelaChamadaState();
}

class _TelaChamadaState extends State<TelaChamada> {
  var _etapa = _Etapa.carregando;
  ChamadaAula? _chamada;
  Marcacao _marcacao = {};
  bool _porHoraAula = false;
  bool _mexeu = false;
  ResultadoLancamento? _resultado;

  String get _idAgenda => widget.aula.idAgenda!;

  @override
  void initState() {
    super.initState();
    _ler();
  }

  Future<void> _ler() async {
    setState(() => _etapa = _Etapa.carregando);
    final leitura = await RepositorioChamada.instancia.ler(_idAgenda);
    if (!mounted) return;
    setState(() {
      switch (leitura.situacao) {
        case SituacaoLeitura.lida:
          _chamada = leitura.chamada;
          _marcacao = marcacaoInicial(leitura.chamada!);
          _mexeu = false;
          _etapa = _Etapa.marcando;
        case SituacaoLeitura.sessaoExpirada:
          _etapa = _Etapa.sessaoExpirada;
        case SituacaoLeitura.falhou:
          _etapa = _Etapa.falhou;
      }
    });
  }

  void _marcar(String aluno, bool presente, {int? periodo}) {
    HapticFeedback.selectionClick();
    setState(() {
      _mexeu = true;
      final dele = _marcacao[aluno]!;
      for (final p in dele.keys.toList()) {
        if (periodo == null || p == periodo) dele[p] = presente;
      }
    });
  }

  void _todosPresentes() {
    HapticFeedback.selectionClick();
    setState(() {
      _mexeu = true;
      for (final dele in _marcacao.values) {
        for (final p in dele.keys.toList()) {
          dele[p] = true;
        }
      }
    });
  }

  /// Faltas marcadas (alunos com falta em pelo menos uma hora-aula).
  int get _comFalta => _marcacao.values.where((d) => d.values.any((v) => !v)).length;

  Future<void> _lancar() async {
    final total = _marcacao.length;
    final faltas = _comFalta;
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('Lançar a chamada?'),
        content: Text(
          '${_dataCurta(widget.aula.data)}, ${widget.turma.disciplina}.\n\n'
          '${total - faltas} com presença e $faltas com falta.\n\n'
          'O app salva no Portal do Professor e depois confere aluno por aluno.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(d).pop(false), child: const Text('Voltar')),
          TextButton(onPressed: () => Navigator.of(d).pop(true), child: const Text('Lançar')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _etapa = _Etapa.lancando);
    final resultado = await RepositorioChamada.instancia.lancar(_idAgenda, _marcacao);
    if (!mounted) return;
    HapticFeedback.mediumImpact();
    setState(() {
      _resultado = resultado;
      if (resultado.situacao == SituacaoLancamento.sessaoExpirada) {
        _etapa = _Etapa.sessaoExpirada;
      } else {
        _etapa = _Etapa.resultado;
        if (resultado.situacao == SituacaoLancamento.conferida) _mexeu = false;
      }
    });
  }

  Future<void> _abrirNoPortal() async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => TelaSiteOficial(
          titulo: 'Chamada · ${_dataCurta(widget.aula.data)}',
          endereco: urlProfessorChamada(_idAgenda),
          dica: 'Esta é a página oficial da chamada. Confira as marcações; se mudar algo, toque em Salvar no fim da página.',
        ),
      ),
    );
  }

  void _entrar() => entrarNoPortalProfessor(context, aoEntrar: _ler);

  Future<bool> _podeSair() async {
    if (!_mexeu || _etapa != _Etapa.marcando) return true;
    final sair = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('Sair sem lançar?'),
        content: const Text('As marcações desta chamada ainda não foram salvas no portal.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(d).pop(false), child: const Text('Continuar')),
          TextButton(onPressed: () => Navigator.of(d).pop(true), child: const Text('Sair')),
        ],
      ),
    );
    return sair == true;
  }

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final aula = widget.aula;
    return PopScope(
      canPop: !(_mexeu && _etapa == _Etapa.marcando) && _etapa != _Etapa.lancando,
      onPopInvokedWithResult: (saiu, _) async {
        if (saiu || _etapa == _Etapa.lancando) return;
        if (await _podeSair() && context.mounted) Navigator.of(context).pop();
      },
      child: Scaffold(
        backgroundColor: c.fundo,
        body: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(8, 8, AppMedidas.margem, 8),
                child: Row(
                  children: [
                    IconButton(
                      tooltip: 'Voltar',
                      icon: const Icon(Icons.arrow_back_rounded),
                      onPressed: _etapa == _Etapa.lancando ? null : () => Navigator.of(context).maybePop(),
                    ),
                    const SizedBox(width: 4),
                    Expanded(
                      child: CabecalhoTela(
                        sobretitulo: 'Chamada · ${_dataCurta(aula.data)}',
                        titulo: widget.turma.disciplina,
                        subtitulo: [
                          '${formatarHoraMin(aula.inicioMin)} às ${formatarHoraMin(aula.fimMin)}',
                          widget.turma.nome,
                        ].join(' · '),
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(child: _corpo(context)),
            ],
          ),
        ),
        bottomNavigationBar: _etapa == _Etapa.marcando && (_chamada?.permiteAlteracao ?? false)
            ? _BarraLancar(
                presentes: _marcacao.length - _comFalta,
                faltas: _comFalta,
                aoLancar: _lancar,
              )
            : null,
      ),
    );
  }

  Widget _corpo(BuildContext context) {
    final c = context.cores;
    switch (_etapa) {
      case _Etapa.carregando:
        return ListView(
          padding: const EdgeInsets.symmetric(horizontal: AppMedidas.margem),
          children: [
            for (var i = 0; i < 6; i++)
              const Padding(
                padding: EdgeInsets.only(bottom: 10),
                child: Skeleton(altura: 64, raio: AppMedidas.raioCartao),
              ),
          ],
        );
      case _Etapa.lancando:
        return Center(
          child: Padding(
            padding: const EdgeInsets.all(AppMedidas.margem),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Skeleton(largura: 64, altura: 64, raio: 32),
                const SizedBox(height: 16),
                Text('Lançando no portal…', style: AppTexto.tituloCartao),
                const SizedBox(height: 6),
                Text(
                  'Não feche o app. Depois de salvar, confiro aluno por aluno.',
                  textAlign: TextAlign.center,
                  style: AppTexto.apoio.copyWith(color: c.secundario),
                ),
              ],
            ),
          ),
        );
      case _Etapa.sessaoExpirada:
        return _Centro(
          child: EstadoVazio(
            icone: Icons.lock_clock_rounded,
            titulo: 'Entre de novo no Portal do Professor',
            texto: 'A sessão do portal caiu. Suas marcações continuam aqui.',
            acao: BotaoContorno(texto: 'Entrar', cor: c.navAtivo, aoTocar: _entrar),
          ),
        );
      case _Etapa.falhou:
        return _Centro(
          child: EstadoVazio(
            icone: Icons.cloud_off_rounded,
            titulo: 'Não consegui abrir a chamada desta aula',
            texto: 'Tente de novo ou faça a chamada na página oficial.',
            acao: Column(
              children: [
                BotaoContorno(texto: 'Tentar de novo', cor: c.navAtivo, aoTocar: _ler),
                const SizedBox(height: 8),
                BotaoContorno(texto: 'Fazer no portal', icone: Icons.open_in_new_rounded, cor: c.navAtivo, aoTocar: _abrirNoPortal),
              ],
            ),
          ),
        );
      case _Etapa.resultado:
        return _Resultado(
          resultado: _resultado!,
          aoConferir: _abrirNoPortal,
          aoTentarDeNovo: () => setState(() => _etapa = _Etapa.marcando),
          aoConcluir: () => Navigator.of(context).pop(),
        );
      case _Etapa.marcando:
        return _lista(context);
    }
  }

  Widget _lista(BuildContext context) {
    final c = context.cores;
    final chamada = _chamada!;
    final podeAlterar = chamada.permiteAlteracao;
    final variosPeriodos = chamada.periodos.length > 1;
    return ListView(
      padding: const EdgeInsets.fromLTRB(AppMedidas.margem, 0, AppMedidas.margem, 24),
      children: [
        if (!podeAlterar) ...[
          const FaixaAviso(
            icone: Icons.lock_rounded,
            texto: 'O portal não deixa mais alterar esta chamada. Você só pode ver.',
          ),
          const SizedBox(height: 12),
        ] else ...[
          if (chamada.lancada) ...[
            const FaixaAviso(
              icone: Icons.task_alt_rounded,
              texto: 'Esta chamada já foi lançada. Se mudar algo, lance de novo.',
            ),
            const SizedBox(height: 12),
          ],
          Row(
            children: [
              Expanded(
                child: Text(
                  '${chamada.alunos.length} alunos',
                  style: AppTexto.corpoForte,
                ),
              ),
              TextButton.icon(
                onPressed: _todosPresentes,
                icon: const Icon(Icons.done_all_rounded, size: 20),
                label: const Text('Todos presentes'),
              ),
            ],
          ),
          if (variosPeriodos)
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: Text('Marcar por hora-aula', style: AppTexto.corpo),
              subtitle: Text(
                'Esta aula tem ${chamada.periodos.length} horas-aula. Desligado, a marcação vale para todas.',
                style: AppTexto.apoio.copyWith(color: c.secundario),
              ),
              value: _porHoraAula,
              onChanged: (v) => setState(() => _porHoraAula = v),
            ),
          const SizedBox(height: 8),
        ],
        for (final aluno in chamada.alunos) ...[
          _LinhaAluno(
            aluno: aluno,
            marcado: _marcacao[aluno.id],
            porHoraAula: _porHoraAula && variosPeriodos,
            podeAlterar: podeAlterar,
            aoMarcar: (presente, {periodo}) => _marcar(aluno.id, presente, periodo: periodo),
          ),
          const SizedBox(height: 10),
        ],
        const SizedBox(height: 4),
        BotaoContorno(
          texto: 'Ver na página oficial',
          icone: Icons.open_in_new_rounded,
          cor: c.navAtivo,
          aoTocar: _abrirNoPortal,
        ),
      ],
    );
  }
}

class _Centro extends StatelessWidget {
  const _Centro({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(AppMedidas.margem),
    children: [Cartao(child: child)],
  );
}

typedef _AoMarcar = void Function(bool presente, {int? periodo});

class _LinhaAluno extends StatelessWidget {
  const _LinhaAluno({
    required this.aluno,
    required this.marcado,
    required this.porHoraAula,
    required this.podeAlterar,
    required this.aoMarcar,
  });

  final AlunoChamada aluno;
  final Map<int, bool>? marcado;
  final bool porHoraAula, podeAlterar;
  final _AoMarcar aoMarcar;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final faltas = aluno.faltas;
    final detalhe = [
      if (faltas != null) faltas == 1 ? '1 falta na disciplina' : '$faltas faltas na disciplina',
      if (aluno.situacao != null && aluno.situacao != 'Matrícula') aluno.situacao!,
    ].join(' · ');
    final m = marcado;
    return Cartao(
      preenchimento: const EdgeInsets.fromLTRB(16, 12, 12, 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(aluno.nome, style: AppTexto.corpoForte),
                    if (detalhe.isNotEmpty) Text(detalhe, style: AppTexto.apoio.copyWith(color: c.secundario)),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              if (aluno.justificado || m == null)
                Selo(texto: 'Justificada', cor: c.chipTexto, fundo: c.chipFundo)
              else if (!porHoraAula)
                _Alternador(
                  presente: m.values.every((v) => v),
                  misto: m.values.toSet().length > 1,
                  ativo: podeAlterar,
                  aoMarcar: (p) => aoMarcar(p),
                ),
            ],
          ),
          if (porHoraAula && m != null && !aluno.justificado) ...[
            const SizedBox(height: 10),
            for (final p in m.keys.toList()..sort())
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Row(
                  children: [
                    Expanded(child: Text('$pª hora-aula', style: AppTexto.apoio)),
                    _Alternador(
                      presente: m[p]!,
                      ativo: podeAlterar,
                      aoMarcar: (v) => aoMarcar(v, periodo: p),
                    ),
                  ],
                ),
              ),
          ],
        ],
      ),
    );
  }
}

/// Dois botões grandes: Presente (verde) e Faltou (vermelho). [misto]: horas-aula diferentes entre si.
class _Alternador extends StatelessWidget {
  const _Alternador({required this.presente, required this.ativo, required this.aoMarcar, this.misto = false});

  final bool presente, ativo, misto;
  final ValueChanged<bool> aoMarcar;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    Widget botao(String texto, IconData icone, bool marcado, Color cor, Color fundo, bool valor) => Semantics(
      button: true,
      selected: marcado,
      child: Material(
        color: marcado ? fundo : c.superficie,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppMedidas.raioBotao),
          side: BorderSide(color: marcado ? cor : c.borda, width: marcado ? 1.5 : 1),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: ativo ? () => aoMarcar(valor) : null,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: AppMedidas.toqueMinimo, minWidth: 92),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(icone, size: 18, color: marcado ? cor : c.secundario),
                  const SizedBox(width: 4),
                  Text(texto, style: AppTexto.rotulo.copyWith(color: marcado ? cor : c.secundario)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        botao('Presente', Icons.check_rounded, !misto && presente, c.verde, c.verdeFundo, true),
        const SizedBox(width: 6),
        botao(misto ? 'Parcial' : 'Faltou', Icons.close_rounded, misto || !presente, c.perigo, c.perigoFundo, false),
      ],
    );
  }
}

class _BarraLancar extends StatelessWidget {
  const _BarraLancar({required this.presentes, required this.faltas, required this.aoLancar});

  final int presentes, faltas;
  final VoidCallback aoLancar;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    return Material(
      color: c.superficie,
      child: SafeArea(
        top: false,
        child: Container(
          decoration: BoxDecoration(border: Border(top: BorderSide(color: c.borda))),
          padding: const EdgeInsets.fromLTRB(AppMedidas.margem, 12, AppMedidas.margem, 12),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('$presentes presentes', style: AppTexto.corpoForte.copyWith(color: c.verde)),
                    Text(faltas == 1 ? '1 com falta' : '$faltas com falta', style: AppTexto.apoio.copyWith(color: c.perigo)),
                  ],
                ),
              ),
              SizedBox(
                width: 190,
                child: BotaoDestaque(texto: 'Lançar chamada', icone: Icons.send_rounded, aoTocar: aoLancar),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Resultado extends StatelessWidget {
  const _Resultado({
    required this.resultado,
    required this.aoConferir,
    required this.aoTentarDeNovo,
    required this.aoConcluir,
  });

  final ResultadoLancamento resultado;
  final VoidCallback aoConferir, aoTentarDeNovo, aoConcluir;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final (icone, cor, fundo, titulo, texto) = switch (resultado.situacao) {
      SituacaoLancamento.conferida => (
        Icons.task_alt_rounded,
        c.verde,
        c.verdeFundo,
        'Chamada lançada e conferida',
        'O portal já mostra as presenças e faltas que você marcou. Se quiser, confira na página oficial antes de concluir.',
      ),
      SituacaoLancamento.divergente => (
        Icons.report_problem_rounded,
        c.perigo,
        c.perigoFundo,
        resultado.divergentes.length == 1
            ? 'O portal ficou diferente em 1 aluno'
            : 'O portal ficou diferente em ${resultado.divergentes.length} alunos',
        'Confira na página oficial e corrija lá, ou volte e lance de novo.',
      ),
      SituacaoLancamento.semConfirmacao => (
        Icons.help_outline_rounded,
        c.chipTexto,
        c.chipFundo,
        'Não consegui confirmar se salvou',
        'O portal demorou a responder. Abra a página oficial e veja se as marcações estão lá.',
      ),
      _ => (
        Icons.block_rounded,
        c.perigo,
        c.perigoFundo,
        'Nada foi lançado',
        _motivo(resultado.motivo),
      ),
    };
    final conferida = resultado.situacao == SituacaoLancamento.conferida;
    return ListView(
      padding: const EdgeInsets.all(AppMedidas.margem),
      children: [
        Cartao(
          child: Column(
            children: [
              IconeQuadrado(icone: icone, cor: cor, fundo: fundo, lado: 64),
              const SizedBox(height: 12),
              Text(titulo, textAlign: TextAlign.center, style: AppTexto.tituloCartao),
              const SizedBox(height: 6),
              Text(texto, textAlign: TextAlign.center, style: AppTexto.apoio.copyWith(color: c.secundario)),
              if (resultado.divergentes.isNotEmpty) ...[
                const SizedBox(height: 12),
                for (final a in resultado.divergentes)
                  Text(a.nome, style: AppTexto.corpoForte.copyWith(color: c.perigo)),
              ],
            ],
          ),
        ),
        const SizedBox(height: 16),
        if (conferida) ...[
          BotaoContorno(texto: 'Conferir no portal', icone: Icons.open_in_new_rounded, cor: c.navAtivo, aoTocar: aoConferir),
          const SizedBox(height: 10),
          BotaoDestaque(texto: 'Concluir', icone: Icons.check_rounded, aoTocar: aoConcluir),
        ] else ...[
          BotaoDestaque(texto: 'Conferir no portal', icone: Icons.open_in_new_rounded, aoTocar: aoConferir),
          const SizedBox(height: 10),
          if (resultado.situacao == SituacaoLancamento.naoEnviada || resultado.situacao == SituacaoLancamento.divergente)
            BotaoContorno(texto: 'Voltar e lançar de novo', cor: c.navAtivo, aoTocar: aoTentarDeNovo),
          const SizedBox(height: 10),
          BotaoContorno(texto: 'Fechar', cor: c.secundario, aoTocar: aoConcluir),
        ],
      ],
    );
  }

  static String _motivo(String? motivo) => switch (motivo) {
    'bloqueada' => 'O portal não deixa mais alterar esta chamada.',
    'aluno' => 'A lista de alunos do portal mudou. Volte, a lista será lida de novo, e lance outra vez.',
    'branco' => 'Ficou aluno sem marcação. Volte, marque todos e lance de novo.',
    'expirada' => 'A sessão do portal caiu. Entre de novo e lance outra vez.',
    _ => 'A página da chamada não respondeu como esperado. Tente de novo ou faça na página oficial.',
  };
}
