import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../data/academico.dart';
import '../data/faltas_anotadas.dart';
import '../data/repositorio_portal.dart';
import '../theme/app_cores.dart';
import '../theme/app_medidas.dart';
import '../theme/app_texto.dart';
import '../ui/componentes.dart';
import '../ui/formatos.dart';

String rotuloFaltas(int n) => n == 1 ? '1 falta' : '$n faltas';

String _diaCurto(DateTime d) => formatarDiaMes(d, anoAtual: DateTime.now().year);

/// "No portal: X · Anotadas por você: Y" e de onde veio o número que vale (issue #33). Nada sem anotação.
class OrigemDasFaltas extends StatelessWidget {
  const OrigemDasFaltas({super.key, required this.nota, required this.semestre});

  final NotasDisciplina nota;
  final String? semestre;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: FaltasAnotadas.instancia,
    builder: (context, _) {
      final c = context.cores;
      final r = faltasCombinadas(nota.faltas, FaltasAnotadas.instancia.de(semestre, nota.disciplina));
      if (r == null || r.anotadas == 0) return const SizedBox.shrink();
      return Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'No portal: ${r.portal ?? '—'} · Anotadas por você: ${r.anotadas}',
              style: AppTexto.rotulo.copyWith(color: c.texto),
            ),
            const SizedBox(height: 2),
            Text(
              r.origem == OrigemFaltas.anotadas
                  ? 'Contando as suas anotações até o professor lançar no portal.'
                  : 'O portal já tem estas faltas: as suas anotações não somam.',
              style: AppTexto.rotulo.copyWith(color: c.secundario),
            ),
          ],
        ),
      );
    },
  );
}

/// Botão "Anotar falta" (ou "Faltas anotadas", quando já há) de uma disciplina do semestre atual.
class BotaoAnotarFalta extends StatelessWidget {
  const BotaoAnotarFalta({super.key, required this.nota, required this.semestre});

  final NotasDisciplina nota;
  final String semestre;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: FaltasAnotadas.instancia,
    builder: (context, _) {
      final c = context.cores;
      final tem = FaltasAnotadas.instancia.de(semestre, nota.disciplina).isNotEmpty;
      return Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          style: TextButton.styleFrom(foregroundColor: c.navAtivo, minimumSize: const Size(44, 44)),
          icon: const Icon(Icons.edit_calendar_rounded),
          label: Text(tem ? 'Faltas anotadas' : 'Anotar falta'),
          onPressed: () => abrirAnotarFalta(context, nota, semestre),
        ),
      );
    },
  );
}

/// Folha para anotar uma falta (dia + quantas horas-aula) e ver ou apagar as já anotadas. A quantidade começa pela
/// sugestão do quadro de horários; o portal lança uma falta por hora-aula.
Future<void> abrirAnotarFalta(BuildContext context, NotasDisciplina nota, String semestre) {
  final c = context.cores;
  return showModalBottomSheet<void>(
    context: context,
    backgroundColor: c.superficie,
    isScrollControlled: true,
    builder: (folha) => _FolhaAnotar(nota: nota, semestre: semestre),
  );
}

class _FolhaAnotar extends StatefulWidget {
  const _FolhaAnotar({required this.nota, required this.semestre});

  final NotasDisciplina nota;
  final String semestre;

  @override
  State<_FolhaAnotar> createState() => _FolhaAnotarState();
}

class _FolhaAnotarState extends State<_FolhaAnotar> {
  late final DateTime _hoje;
  late DateTime _dia;
  late int _quantidade;
  bool _tocouQuantidade = false;

  int? get _sugestao => sugestaoDeFaltas(RepositorioPortal.instancia.aulas, widget.nota.disciplina, _dia);

  @override
  void initState() {
    super.initState();
    final agora = DateTime.now();
    _hoje = DateTime(agora.year, agora.month, agora.day);
    _dia = _hoje;
    _quantidade = _sugestao ?? 2;
  }

  Future<void> _escolherDia() async {
    final escolhido = await showDatePicker(
      context: context,
      helpText: 'Dia da falta',
      initialDate: _dia,
      firstDate: DateTime(_hoje.year - 1, _hoje.month, _hoje.day),
      lastDate: _hoje,
    );
    if (escolhido == null || !mounted) return;
    setState(() {
      _dia = escolhido;
      if (!_tocouQuantidade) _quantidade = _sugestao ?? _quantidade;
    });
  }

  void _mudar(int delta) => setState(() {
    _tocouQuantidade = true;
    _quantidade = (_quantidade + delta).clamp(1, maximoFaltasPorDia);
  });

  Future<void> _anotar() async {
    final mensageiro = ScaffoldMessenger.of(context);
    final navegador = Navigator.of(context);
    await FaltasAnotadas.instancia.anotar(widget.semestre, widget.nota.disciplina, _dia, _quantidade);
    navegador.pop();
    mensageiro
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        content: Text(
          '${rotuloFaltas(_quantidade)} anotada${_quantidade == 1 ? '' : 's'} em ${_diaCurto(_dia)}',
        ),
      ));
  }

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final sugestao = _sugestao;
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          AppMedidas.margem,
          AppMedidas.margem,
          AppMedidas.margem,
          AppMedidas.margem + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: ListenableBuilder(
          listenable: FaltasAnotadas.instancia,
          builder: (context, _) {
            final anotadas = FaltasAnotadas.instancia.de(widget.semestre, widget.nota.disciplina);
            return ListView(
              shrinkWrap: true,
              children: [
                Text('Anotar falta', style: AppTexto.tituloCartao),
                const SizedBox(height: 2),
                Text(widget.nota.disciplina, style: AppTexto.apoio.copyWith(color: c.secundario)),
                const SizedBox(height: 16),
                Text('Dia', style: AppTexto.rotulo.copyWith(color: c.secundario)),
                const SizedBox(height: 4),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: c.texto,
                    minimumSize: const Size.fromHeight(48),
                    alignment: Alignment.centerLeft,
                    side: BorderSide(color: c.borda),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppMedidas.raioBotao)),
                  ),
                  icon: const Icon(Icons.calendar_today_rounded, size: 18),
                  label: Text(_dia == _hoje ? 'Hoje, ${_diaCurto(_dia)}' : formatarData(_dia)),
                  onPressed: _escolherDia,
                ),
                const SizedBox(height: 14),
                Text('Faltas nesse dia', style: AppTexto.rotulo.copyWith(color: c.secundario)),
                const SizedBox(height: 4),
                Row(
                  children: [
                    IconButton.filledTonal(
                      tooltip: 'Menos uma',
                      onPressed: _quantidade <= 1 ? null : () => _mudar(-1),
                      icon: const Icon(Icons.remove_rounded),
                    ),
                    SizedBox(
                      width: 56,
                      child: Semantics(
                        liveRegion: true,
                        child: Text('$_quantidade', textAlign: TextAlign.center, style: AppTexto.tituloCartao),
                      ),
                    ),
                    IconButton.filledTonal(
                      tooltip: 'Mais uma',
                      onPressed: _quantidade >= maximoFaltasPorDia ? null : () => _mudar(1),
                      icon: const Icon(Icons.add_rounded),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  sugestao != null
                      ? 'Pelos seus horários, a aula desse dia tem '
                            '${sugestao == 1 ? '1 hora-aula' : '$sugestao horas-aula'}.'
                      : 'Não achei aula desta disciplina nesse dia nos seus horários. '
                            'O portal conta uma falta por hora-aula.',
                  style: AppTexto.apoio.copyWith(color: c.secundario),
                ),
                const SizedBox(height: 16),
                FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: c.navAtivo,
                    foregroundColor: c.superficie,
                    minimumSize: const Size.fromHeight(48),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppMedidas.raioBotao)),
                  ),
                  onPressed: _anotar,
                  child: const Text('Anotar'),
                ),
                const SizedBox(height: 20),
                if (anotadas.isEmpty)
                  Text(
                    'Use quando o professor faz a chamada no papel e só lança no portal no fim do semestre. '
                    'Fica só neste celular.',
                    style: AppTexto.apoio.copyWith(color: c.secundario),
                  )
                else ...[
                  Text(
                    'Anotadas por você · ${rotuloFaltas(totalAnotado(anotadas))}',
                    style: AppTexto.rotulo.copyWith(color: c.secundario),
                  ),
                  for (final a in anotadas.reversed)
                    Row(
                      children: [
                        Expanded(child: Text(formatarData(a.data), style: AppTexto.corpo)),
                        Text(rotuloFaltas(a.quantidade), style: AppTexto.apoio.copyWith(color: c.secundario)),
                        IconButton(
                          tooltip: 'Apagar a falta de ${_diaCurto(a.data)}',
                          icon: Icon(Icons.close_rounded, color: c.secundario),
                          onPressed: () {
                            HapticFeedback.lightImpact();
                            FaltasAnotadas.instancia.remover(widget.semestre, widget.nota.disciplina, a.data);
                          },
                        ),
                      ],
                    ),
                ],
                const SizedBox(height: 14),
                BotaoContorno(texto: 'Fechar', cor: c.navAtivo, aoTocar: () => Navigator.of(context).pop()),
              ],
            );
          },
        ),
      ),
    );
  }
}
