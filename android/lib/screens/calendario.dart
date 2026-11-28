import 'package:flutter/material.dart';

import '../data/calendario_academico.dart';
import '../theme/app_cores.dart';
import '../theme/app_texto.dart';
import '../ui/componentes.dart';

/// Datas do calendário acadêmico da graduação, da lista local conferida no PDF oficial (issue #16).
class TelaCalendario extends StatelessWidget {
  const TelaCalendario({super.key, this.agora});

  /// Só para testes; no app é a hora do celular.
  final DateTime? agora;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final hoje = agora ?? DateTime.now();
    final atual = semestreAtual(hoje);
    final dia = DateTime(hoje.year, hoje.month, hoje.day);
    final conferido = conferidoCalendario;
    return Scaffold(
      body: ListaDaTela(
        children: [
          Row(
            children: [
              BotaoRedondo(
                icone: Icons.arrow_back_rounded,
                descricao: 'Voltar',
                aoTocar: () => Navigator.of(context).maybePop(),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Calendário acadêmico', style: AppTexto.tituloTela),
                    Text('Graduação · Ufac', style: AppTexto.apoio.copyWith(color: c.secundario)),
                  ],
                ),
              ),
            ],
          ),
          for (final s in semestresCalendario)
            if (!s.ultimoDia.isBefore(dia))
              Cartao(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(child: Text('Semestre ${s.nome}', style: AppTexto.tituloCartao)),
                        if (s == atual) Selo(texto: 'Agora', cor: c.verde, fundo: c.verdeFundo),
                      ],
                    ),
                    const SizedBox(height: 8),
                    for (final e in [...s.etapas]..sort((a, b) => a.inicio.compareTo(b.inicio)))
                      _LinhaEtapa(etapa: e, passou: e.fim.isBefore(dia)),
                  ],
                ),
              ),
          Text(
            'Fonte: $fonteCalendario. Conferido em '
            '${conferido.day.toString().padLeft(2, '0')}/${conferido.month.toString().padLeft(2, '0')}/${conferido.year}. '
            'Se a Ufac mudar alguma data, vale o calendário oficial.',
            style: AppTexto.apoio.copyWith(color: c.secundario),
          ),
          BotaoContorno(
            texto: 'Abrir o PDF oficial',
            icone: Icons.open_in_new_rounded,
            cor: c.navAtivo,
            aoTocar: () => abrirForaDoApp(
              context,
              Uri.parse(urlCalendarioAcademico),
              falha: 'Não consegui abrir o navegador neste celular.',
            ),
          ),
        ],
      ),
    );
  }
}

class _LinhaEtapa extends StatelessWidget {
  const _LinhaEtapa({required this.etapa, required this.passou});

  final EtapaCalendario etapa;
  final bool passou;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final semAula = etapa.tipo == TipoEtapa.semAula;
    final cor = passou ? c.secundario : c.texto;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            semAula ? Icons.event_busy_rounded : Icons.event_rounded,
            size: 18,
            color: passou ? c.secundario : (semAula ? c.chipTexto : c.navAtivo),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              semAula ? 'Sem aula · ${etapa.nome}' : etapa.nome,
              style: AppTexto.corpo.copyWith(color: cor),
            ),
          ),
          const SizedBox(width: 10),
          Text(periodoCurto(etapa), style: AppTexto.corpoForte.copyWith(color: cor)),
        ],
      ),
    );
  }
}
