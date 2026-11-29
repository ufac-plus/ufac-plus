/// Um título do acervo, como aparece em "Pesquisar Acervo". Dados públicos da Biblioteca.
class TituloAcervo {
  const TituloAcervo({
    required this.idRegistro,
    required this.titulo,
    this.subtitulo,
    this.autor,
    this.ano,
    this.biblioteca,
  });

  /// Número do registro no acervo (vai no endereço dos exemplares).
  final String idRegistro;
  final String titulo;
  final String? subtitulo, autor, ano, biblioteca;

  String get tituloCompleto => subtitulo == null ? titulo : '$titulo: $subtitulo';
}

/// Um exemplar físico de um título.
class Exemplar {
  const Exemplar({
    required this.localizacao,
    required this.biblioteca,
    required this.situacao,
    this.colecao,
    this.tipo,
    this.regulamento,
  });

  /// Número de chamada na estante (ex.: "CLA 06002-1").
  final String localizacao;
  final String biblioteca, situacao;
  final String? colecao, tipo, regulamento;

  bool get disponivel => situacao.toLowerCase().startsWith('dispon');
}

/// Um empréstimo do histórico da pessoa. Fica só no celular.
class EmprestimoHistorico {
  const EmprestimoHistorico({required this.titulo, required this.retirada, this.entrega});

  final String titulo;
  final DateTime retirada;

  /// O campo `dataEntrega` do site. No empréstimo ativo é o PRAZO de devolução (data futura); depois do prazo
  /// o app trata como devolvido. Pode vir vazio. Arthur acha que, na devolução, o site troca pelo dia real
  /// (ainda não confirmado).
  final DateTime? entrega;

  Map<String, Object?> paraMapa() => {
        't': titulo,
        'r': retirada.toIso8601String(),
        'd': entrega?.toIso8601String(),
      };

  static DateTime _dia(DateTime d) => DateTime(d.year, d.month, d.day);

  /// Ainda está com a pessoa: sem data de entrega, ou com a data de hoje em diante (é o prazo).
  bool comVoce(DateTime agora) => entrega == null || !_dia(entrega!).isBefore(_dia(agora));

  /// Prazo de devolução informado pelo site, enquanto o livro está com a pessoa. O app nunca calcula prazo.
  DateTime? prazo(DateTime agora) => comVoce(agora) ? entrega : null;

  static EmprestimoHistorico deMapa(Map<String, dynamic> m) => EmprestimoHistorico(
        titulo: m['t'] as String,
        retirada: DateTime.parse(m['r'] as String),
        entrega: m['d'] == null ? null : DateTime.parse(m['d'] as String),
      );
}
