import 'package:flutter/material.dart';

import '../data/calendario_academico.dart';
import '../data/feriados.dart';
import '../theme/app_cores.dart';
import '../theme/app_texto.dart';
import '../ui/componentes.dart';
import '../ui/formatos.dart';

/// Calendário acadêmico da graduação em formato de calendário: um cartão por mês, com a grade dos dias
/// (feriados, férias e datas da Ufac coloridos) e, embaixo, a lista do que acontece no mês.
/// Lista local conferida no PDF oficial (issue #16).
class TelaCalendario extends StatelessWidget {
  const TelaCalendario({super.key, this.agora});

  /// Só para testes; no app é a hora do celular.
  final DateTime? agora;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final hoje = agora ?? DateTime.now();
    final dia = DateTime(hoje.year, hoje.month, hoje.day);
    final esteMes = DateTime(hoje.year, hoje.month);
    final conferido = conferidoCalendario;
    final todas = etapasEmOrdem();

    // Do mês atual até o último mês do calendário, sem pular nenhum (como um calendário de parede).
    final meses = <DateTime>[];
    if (todas.isNotEmpty) {
      final ultimo = todas.map((p) => p.$2.fim).reduce((a, b) => a.isAfter(b) ? a : b);
      for (var m = esteMes; !m.isAfter(ultimo); m = DateTime(m.year, m.month + 1)) {
        meses.add(m);
      }
    }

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
          if (meses.isEmpty)
            const EstadoVazio(
              icone: Icons.event_rounded,
              titulo: 'Calendário ainda não publicado',
              texto: 'O app ainda não tem as datas do próximo calendário da Ufac. Elas chegam numa atualização.',
            )
          else ...[
            const _Legenda(),
            for (final mes in meses) _CartaoMes(mes: mes, hoje: dia, esteMes: esteMes, etapas: todas),
          ],
          Text(
            'Fonte: $fonteCalendario. Conferido em '
            '${conferido.day.toString().padLeft(2, '0')}/${conferido.month.toString().padLeft(2, '0')}/${conferido.year}. '
            'Férias são os intervalos sem aula entre as datas do calendário. '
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

enum _Marca { nenhuma, domingo, ferias, academica, semAula }

bool _dentro(DateTime d, EtapaCalendario e) => !d.isBefore(e.inicio) && !d.isAfter(e.fim);

/// Como pintar o dia na grade. Ordem de força: sem aula > data acadêmica > férias > domingo.
_Marca _marcaDoDia(DateTime d, List<(SemestreCalendario, EtapaCalendario)> etapas, List<Feriado> feriados) {
  if (feriados.any((f) => f.data == d && f.tipo == TipoFeriado.feriado)) return _Marca.semAula;
  var marca = d.weekday == DateTime.sunday ? _Marca.domingo : _Marca.nenhuma;
  for (final (_, e) in etapas) {
    if (!_dentro(d, e)) continue;
    switch (e.tipo) {
      case TipoEtapa.semAula:
        return _Marca.semAula;
      case TipoEtapa.ferias:
        if (marca.index < _Marca.ferias.index) marca = _Marca.ferias;
      case TipoEtapa.marco:
        marca = _Marca.academica;
      case TipoEtapa.prazo:
        // Prazo longo (trancamento vai de outubro a dezembro): só o primeiro e o último dia.
        if (d == e.inicio || d == e.fim) marca = _Marca.academica;
    }
  }
  return marca;
}

class _Legenda extends StatelessWidget {
  const _Legenda();

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    Widget item(Color fundo, Color texto, String rotulo) => Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 16,
          height: 16,
          decoration: BoxDecoration(color: fundo, borderRadius: BorderRadius.circular(5)),
          child: Center(
            child: Container(
              width: 6,
              height: 6,
              decoration: BoxDecoration(color: texto, shape: BoxShape.circle),
            ),
          ),
        ),
        const SizedBox(width: 6),
        Flexible(
          child: Text(rotulo, style: AppTexto.rotulo.copyWith(color: c.secundario)),
        ),
      ],
    );
    return Wrap(
      spacing: 14,
      runSpacing: 8,
      children: [
        item(c.perigoFundo, c.perigo, 'Feriado ou sem aula'),
        item(c.chipFundo, c.chipTexto, 'Férias e recesso'),
        item(c.navAtivoFundo, c.navAtivo, 'Data da Ufac'),
      ],
    );
  }
}

class _CartaoMes extends StatelessWidget {
  const _CartaoMes({required this.mes, required this.hoje, required this.esteMes, required this.etapas});

  final DateTime mes, hoje, esteMes;
  final List<(SemestreCalendario, EtapaCalendario)> etapas;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final proximo = DateTime(mes.year, mes.month + 1);
    final diasNoMes = DateTime(mes.year, mes.month + 1, 0).day;
    final feriados = feriadosDoAno(mes.year).where((f) => f.data.month == mes.month).toList();

    // O que entra na lista embaixo da grade: etapas que começam no mês (ou que começaram antes e
    // continuam valendo, no mês atual) e feriados que o calendário da Ufac ainda não cita.
    final doMes = <_Item>[
      for (final (s, e) in etapas)
        if (!e.fim.isBefore(mes) && e.inicio.isBefore(proximo) && (!e.inicio.isBefore(mes) || mes == esteMes))
          _Item(e.inicio, etapa: e, semestre: s.nome),
      for (final f in feriados)
        if (!etapas.any((p) => p.$2.tipo == TipoEtapa.semAula && _dentro(f.data, p.$2))) _Item(f.data, feriado: f),
    ]..sort((a, b) => a.data.compareTo(b.data));

    // Segunda = 1 … domingo = 7; a grade começa no domingo.
    final vazios = DateTime(mes.year, mes.month, 1).weekday % 7;
    final celulas = <DateTime?>[
      for (var i = 0; i < vazios; i++) null,
      for (var d = 1; d <= diasNoMes; d++) DateTime(mes.year, mes.month, d),
    ];
    while (celulas.length % 7 != 0) {
      celulas.add(null);
    }

    return Cartao(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(formatarMesAno(mes), style: AppTexto.tituloCartao)),
              if (mes == esteMes) Selo(texto: 'Este mês', cor: c.verde, fundo: c.verdeFundo),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              for (final (i, l) in const ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].indexed)
                Expanded(
                  child: Text(
                    l,
                    textAlign: TextAlign.center,
                    style: AppTexto.rotulo.copyWith(color: i == 0 ? c.perigo : c.secundario),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 4),
          for (var linha = 0; linha < celulas.length; linha += 7)
            Row(
              children: [
                for (final d in celulas.sublist(linha, linha + 7))
                  Expanded(
                    child: d == null
                        ? const SizedBox(height: 38)
                        : _Dia(dia: d, marca: _marcaDoDia(d, etapas, feriados), hoje: d == hoje),
                  ),
              ],
            ),
          if (doMes.isNotEmpty) ...[
            const SizedBox(height: 8),
            Divider(height: 1, color: c.borda),
            const SizedBox(height: 4),
            for (final item in doMes)
              item.etapa != null
                  ? _LinhaEtapa(etapa: item.etapa!, semestre: item.semestre!, passou: item.etapa!.fim.isBefore(hoje))
                  : _LinhaFeriado(feriado: item.feriado!, passou: item.feriado!.data.isBefore(hoje)),
          ],
        ],
      ),
    );
  }
}

class _Item {
  _Item(this.data, {this.etapa, this.semestre, this.feriado});
  final DateTime data;
  final EtapaCalendario? etapa;
  final String? semestre;
  final Feriado? feriado;
}

class _Dia extends StatelessWidget {
  const _Dia({required this.dia, required this.marca, required this.hoje});

  final DateTime dia;
  final _Marca marca;
  final bool hoje;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final (Color? fundo, Color texto, bool forte) = switch (marca) {
      _Marca.semAula => (c.perigoFundo, c.perigo, true),
      _Marca.academica => (c.navAtivoFundo, c.navAtivo, true),
      _Marca.ferias => (c.chipFundo, c.chipTexto, false),
      _Marca.domingo => (null, c.perigo, false),
      _Marca.nenhuma => (null, c.texto, false),
    };
    return Padding(
      padding: const EdgeInsets.all(2),
      child: Container(
        height: 34,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: fundo,
          borderRadius: BorderRadius.circular(10),
          border: hoje ? Border.all(color: c.navAtivo, width: 2) : null,
        ),
        child: Text('${dia.day}', style: (forte || hoje ? AppTexto.corpoForte : AppTexto.corpo).copyWith(color: texto)),
      ),
    );
  }
}

class _LinhaEtapa extends StatelessWidget {
  const _LinhaEtapa({required this.etapa, required this.semestre, required this.passou});

  final EtapaCalendario etapa;
  final String semestre;
  final bool passou;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final diaSemAula = etapa.tipo == TipoEtapa.semAula;
    final ferias = etapa.tipo == TipoEtapa.ferias;
    final cor = passou ? c.secundario : c.texto;
    final corIcone = passou
        ? c.secundario
        : diaSemAula
        ? c.perigo
        : ferias
        ? c.chipTexto
        : c.navAtivo;
    return _Linha(
      icone: diaSemAula || ferias ? Icons.event_busy_rounded : Icons.event_rounded,
      corIcone: corIcone,
      titulo: diaSemAula ? 'Sem aula · ${etapa.nome}' : etapa.nome,
      apoio: 'Semestre $semestre',
      data: periodoCurto(etapa),
      cor: cor,
    );
  }
}

class _LinhaFeriado extends StatelessWidget {
  const _LinhaFeriado({required this.feriado, required this.passou});

  final Feriado feriado;
  final bool passou;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final ponto = feriado.tipo == TipoFeriado.pontoFacultativo;
    final d = feriado.data;
    return _Linha(
      icone: Icons.event_busy_rounded,
      corIcone: passou ? c.secundario : (ponto ? c.chipTexto : c.perigo),
      titulo: feriado.nome,
      apoio: ponto ? 'Ponto facultativo · confira se há aula' : 'Feriado',
      data: '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}',
      cor: passou ? c.secundario : c.texto,
    );
  }
}

class _Linha extends StatelessWidget {
  const _Linha({
    required this.icone,
    required this.corIcone,
    required this.titulo,
    required this.apoio,
    required this.data,
    required this.cor,
  });

  final IconData icone;
  final Color corIcone, cor;
  final String titulo, apoio, data;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    // Texto grande: a data desce para a linha de baixo em vez de espremer o nome (como no web app, issue #51).
    if (textoGrande(context)) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icone, size: 18, color: corIcone),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(titulo, style: AppTexto.corpo.copyWith(color: cor)),
                  Text(apoio, style: AppTexto.apoio.copyWith(color: c.secundario)),
                  Text(data, style: AppTexto.corpoForte.copyWith(color: cor)),
                ],
              ),
            ),
          ],
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icone, size: 18, color: corIcone),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(titulo, style: AppTexto.corpo.copyWith(color: cor)),
                Text(apoio, style: AppTexto.apoio.copyWith(color: c.secundario)),
              ],
            ),
          ),
          const SizedBox(width: 10),
          // Flexível: com texto grande a data quebra em vez de empurrar o resto para fora (issue #51).
          Flexible(
            child: Text(
              data,
              textAlign: TextAlign.end,
              style: AppTexto.corpoForte.copyWith(color: cor),
            ),
          ),
        ],
      ),
    );
  }
}
