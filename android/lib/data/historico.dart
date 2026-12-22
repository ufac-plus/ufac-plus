class RegistroRefeicao {
  const RegistroRefeicao({
    required this.data,
    required this.hora,
    required this.refeicao,
    required this.prato,
    required this.valor,
    required this.status,
  });

  final String data, hora, refeicao, prato, status;
  final double? valor;

  Map<String, Object?> paraMapa() =>
      {'data': data, 'hora': hora, 'refeicao': refeicao, 'prato': prato, 'valor': valor, 'status': status};

  static RegistroRefeicao deMapa(Map<String, dynamic> m) => RegistroRefeicao(
        data: m['data'] as String,
        hora: m['hora'] as String,
        refeicao: m['refeicao'] as String,
        prato: m['prato'] as String,
        valor: (m['valor'] as num?)?.toDouble(),
        status: m['status'] as String,
      );
}

class RegistroRecarga {
  const RegistroRecarga({
    required this.valor,
    required this.forma,
    required this.data,
    required this.hora,
    required this.situacao,
  });

  final double? valor;
  final String forma, data, hora, situacao;

  Map<String, Object?> paraMapa() =>
      {'valor': valor, 'forma': forma, 'data': data, 'hora': hora, 'situacao': situacao};

  static RegistroRecarga deMapa(Map<String, dynamic> m) => RegistroRecarga(
        valor: (m['valor'] as num?)?.toDouble(),
        forma: m['forma'] as String,
        data: m['data'] as String,
        hora: m['hora'] as String,
        situacao: m['situacao'] as String,
      );
}

class HistoricoRu {
  const HistoricoRu({required this.lidoEm, required this.refeicoes, required this.recargas});

  final DateTime lidoEm;
  final List<RegistroRefeicao> refeicoes;
  final List<RegistroRecarga> recargas;

  Map<String, Object> paraMapa() => {
        'lidoEm': lidoEm.toIso8601String(),
        'refeicoes': refeicoes.map((r) => r.paraMapa()).toList(),
        'recargas': recargas.map((r) => r.paraMapa()).toList(),
      };

  static HistoricoRu deMapa(Map<String, dynamic> m) => HistoricoRu(
        lidoEm: DateTime.parse(m['lidoEm'] as String),
        refeicoes: [for (final r in m['refeicoes'] as List) RegistroRefeicao.deMapa(r as Map<String, dynamic>)],
        recargas: [for (final r in m['recargas'] as List) RegistroRecarga.deMapa(r as Map<String, dynamic>)],
      );
}

/// "01/10/2026" (como o eTICKET escreve) vira data; o que não for data vira null.
DateTime? lerDataEticket(String texto) {
  final m = RegExp(r'^(\d{2})/(\d{2})/(\d{4})$').firstMatch(texto.trim());
  if (m == null) return null;
  final dia = int.parse(m[1]!), mes = int.parse(m[2]!), ano = int.parse(m[3]!);
  final data = DateTime(ano, mes, dia);
  return data.day == dia && data.month == mes ? data : null;
}

/// Quanto saiu e quanto entrou no RU num mês, só pelo que o histórico do eTICKET mostra.
class GastoMes {
  GastoMes(this.inicio);

  /// Primeiro dia do mês.
  final DateTime inicio;
  int refeicoes = 0, recargas = 0;
  double gastoRefeicoes = 0, recarregado = 0;

  int get mes => inicio.month;
  int get ano => inicio.year;
}

/// Valor da refeição mais recente que tem valor no histórico do eTICKET já guardado (issue #53). Null sem histórico
/// ou sem nenhum valor: o app nunca usa uma tabela de preços digitada.
double? valorDaUltimaRefeicao(HistoricoRu? historico) {
  ({DateTime quando, double valor})? melhor;
  for (final r in historico?.refeicoes ?? const <RegistroRefeicao>[]) {
    final valor = r.valor;
    if (valor == null || !valor.isFinite || valor <= 0) continue;
    final dia = lerDataEticket(r.data);
    if (dia == null) continue;
    final h = RegExp(r'^(\d{1,2}):(\d{2})').firstMatch(r.hora.trim());
    final quando = h == null ? dia : dia.add(Duration(hours: int.parse(h[1]!), minutes: int.parse(h[2]!)));
    if (melhor == null || quando.isAfter(melhor.quando)) melhor = (quando: quando, valor: valor);
  }
  return melhor?.valor;
}

/// "Dá para cerca de 7 refeições, pelo valor da sua última (R$ 1,00)" (estimativa: o preço pode mudar por refeição
/// ou categoria). Null sem saldo ou sem valor no histórico. [moeda] formata o valor.
String? fraseRefeicoesNoSaldo(double? saldo, HistoricoRu? historico, String Function(double) moeda) {
  final valor = valorDaUltimaRefeicao(historico);
  if (saldo == null || !saldo.isFinite || valor == null) return null;
  // Em centavos, para R$ 3,00 ÷ R$ 0,10 não virar 29,999…
  final quantidade = ((saldo * 100).round() ~/ (valor * 100).round()).clamp(0, 1 << 30);
  final preco = moeda(valor);
  if (quantidade == 0) return 'Não dá para uma refeição pelo valor da sua última ($preco)';
  return 'Dá para cerca de ${quantidade == 1 ? '1 refeição' : '$quantidade refeições'}, pelo valor da sua última ($preco)';
}

/// Um item por mês com refeição ou recarga, do mais recente ao mais antigo.
/// Linha sem data legível fica de fora; sem valor, conta na quantidade mas não soma.
List<GastoMes> gastosPorMes(HistoricoRu historico) {
  final meses = <DateTime, GastoMes>{};
  GastoMes? doMes(String data) {
    final d = lerDataEticket(data);
    if (d == null) return null;
    final chave = DateTime(d.year, d.month);
    return meses.putIfAbsent(chave, () => GastoMes(chave));
  }

  for (final r in historico.refeicoes) {
    final m = doMes(r.data);
    if (m == null) continue;
    m.refeicoes++;
    m.gastoRefeicoes += r.valor ?? 0;
  }
  for (final r in historico.recargas) {
    final m = doMes(r.data);
    if (m == null) continue;
    m.recargas++;
    m.recarregado += r.valor ?? 0;
  }
  return meses.values.toList()..sort((a, b) => b.inicio.compareTo(a.inicio));
}
