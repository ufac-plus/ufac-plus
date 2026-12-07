import 'package:flutter/material.dart';

import '../config.dart';
import '../data/academico.dart';
import '../data/faltas_anotadas.dart';
import '../theme/app_cores.dart';
import '../theme/app_texto.dart';

/// "6 de 16 faltas permitidas", em âmbar perto do limite e em vermelho ao passar dele. Conta as faltas anotadas
/// pelo aluno no [semestre] quando passam das do portal (issue #33).
class AvisoFaltas extends StatelessWidget {
  const AvisoFaltas({super.key, required this.nota, this.semestre});

  final NotasDisciplina nota;

  /// Semestre das notas, para achar as anotações. Null: só o portal.
  final String? semestre;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: FaltasAnotadas.instancia,
    builder: (context, _) => _desenhar(context),
  );

  Widget _desenhar(BuildContext context) {
    final c = context.cores;
    final faltas = faltasConsideradas(nota, FaltasAnotadas.instancia.de(semestre, nota.disciplina));
    // Limite pela carga horária da turma; sem ela, as 16 de uma disciplina de 60 h (issue #22).
    final s = situacaoFaltas(faltas, cargaHoraria: nota.cargaHoraria, permitidasSemCarga: limiteFaltas);
    if (s == null) return const SizedBox.shrink();
    final restam = s.permitidas - s.faltas;
    final (cor, fundo, icone, texto) = switch (s.nivel) {
      NivelFaltas.limite => (
        c.perigo,
        c.perigoFundo,
        Icons.error_rounded,
        '${s.faltas} faltas · passou do limite de ${s.permitidas}',
      ),
      NivelFaltas.atencao => (
        c.chipTexto,
        c.chipFundo,
        Icons.warning_rounded,
        restam == 0
            ? '${s.faltas} de ${s.permitidas} faltas · no limite'
            : '${s.faltas} de ${s.permitidas} faltas · ${restam == 1 ? 'resta 1' : 'restam $restam'}',
      ),
      NivelFaltas.tranquilo => (
        c.secundario,
        c.chrome,
        Icons.event_busy_rounded,
        '${s.faltas} de ${s.permitidas} faltas permitidas',
      ),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(color: fundo, borderRadius: BorderRadius.circular(99)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icone, size: 16, color: cor),
          const SizedBox(width: 6),
          Flexible(
            child: Text(texto, style: AppTexto.rotulo.copyWith(color: cor)),
          ),
        ],
      ),
    );
  }
}
