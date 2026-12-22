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

/// Um empréstimo ativo, como aparece na página Renovação da Biblioteca (só os livros que estão com a pessoa).
class EmprestimoAtivo {
  const EmprestimoAtivo({required this.titulo, required this.retirada, this.prazo, this.atrasado = false});

  final String titulo;

  /// Data e hora da retirada, até o minuto (a página não mostra segundos).
  final DateTime retirada;

  /// "Data e Hora da Devolução": o prazo.
  final DateTime? prazo;

  /// A página marca a linha com o ícone `atrasado-devolucao`.
  final bool atrasado;
}

/// Um empréstimo do histórico da pessoa. Fica só no celular.
class EmprestimoHistorico {
  const EmprestimoHistorico({required this.titulo, required this.retirada, this.entrega, this.naRenovacao});

  final String titulo;
  final DateTime retirada;

  /// O campo `dataEntrega` do site. No empréstimo ativo é o PRAZO de devolução, mesmo vencido (confirmado em
  /// 07/12/2026: igual à "Data e Hora da Devolução" da Renovação); no devolvido, a data da devolução. Pode vir
  /// vazio. Por isso uma data passada, sozinha, não diz se o livro foi devolvido ou está atrasado.
  final DateTime? entrega;

  /// Se o livro aparece na página Renovação (empréstimos ativos). Null: a Renovação ainda não foi lida.
  final bool? naRenovacao;

  Map<String, Object?> paraMapa() => {
        't': titulo,
        'r': retirada.toIso8601String(),
        'd': entrega?.toIso8601String(),
        if (naRenovacao != null) 'a': naRenovacao,
      };

  static DateTime _dia(DateTime d) => DateTime(d.year, d.month, d.day);

  bool _venceu(DateTime agora) => entrega != null && _dia(entrega!).isBefore(_dia(agora));

  /// Ainda está com a pessoa. Data de hoje em diante é o prazo: está com ela. Data passada: só se a Renovação
  /// lista o livro (atrasado). Sem data: com ela, a menos que a Renovação, já lida, não o liste.
  bool comVoce(DateTime agora) {
    if (entrega == null) return naRenovacao ?? true;
    if (!_venceu(agora)) return true;
    return naRenovacao == true;
  }

  /// Está com a pessoa e o prazo do site já passou.
  bool atrasado(DateTime agora) => _venceu(agora) && naRenovacao == true;

  /// Prazo de devolução informado pelo site enquanto o livro está com a pessoa, mesmo vencido. O app nunca
  /// calcula prazo.
  DateTime? prazo(DateTime agora) => comVoce(agora) ? entrega : null;

  EmprestimoHistorico comRenovacao(bool? naRenovacao) =>
      EmprestimoHistorico(titulo: titulo, retirada: retirada, entrega: entrega, naRenovacao: naRenovacao);

  static EmprestimoHistorico deMapa(Map<String, dynamic> m) => EmprestimoHistorico(
        titulo: m['t'] as String,
        retirada: DateTime.parse(m['r'] as String),
        entrega: m['d'] == null ? null : DateTime.parse(m['d'] as String),
        naRenovacao: m['a'] as bool?,
      );
}

bool _mesmoMinuto(DateTime a, DateTime b) =>
    a.year == b.year && a.month == b.month && a.day == b.day && a.hour == b.hour && a.minute == b.minute;

/// "Curso de exemplo : parte geral / Souza, Maria." e "Curso de exemplo: parte geral" viram o mesmo texto.
String tituloNormalizado(String titulo) {
  const comAcento = 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ';
  const semAcento = 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC';
  var t = titulo.split(' / ').first.replaceFirst(RegExp(r'\s*/\s*$'), '');
  t = String.fromCharCodes(t.runes.map((r) {
    final i = comAcento.indexOf(String.fromCharCode(r));
    return i < 0 ? r : semAcento.codeUnitAt(i);
  }));
  t = t
      .replaceAll(RegExp(r'\s+'), ' ')
      .replaceAllMapped(RegExp(r'\s+([:;,.])'), (m) => m[1]!)
      .replaceFirst(RegExp(r'\.$'), '')
      .trim();
  return t.toLowerCase();
}

/// Mesmo título: igual depois de normalizar, ou um é o outro sem o subtítulo ("Curso" e "Curso: parte geral").
/// "Direito civil" e "Direito civil II" continuam diferentes.
bool _mesmoTitulo(String a, String b) {
  final x = tituloNormalizado(a), y = tituloNormalizado(b);
  return x.isNotEmpty && y.isNotEmpty && (x == y || x.startsWith('$y:') || y.startsWith('$x:'));
}

/// Marca no histórico o que está na Renovação, casando pela data e hora da retirada (até o minuto) E pelo título:
/// dois livros retirados no mesmo minuto não se confundem (issue #49, como o web app).
/// [ativos] null (Renovação não lida): mantém o que a leitura [anterior] disse de cada livro.
List<EmprestimoHistorico> cruzarComRenovacao(
  List<EmprestimoHistorico> historico,
  List<EmprestimoAtivo>? ativos, {
  List<EmprestimoHistorico>? anterior,
}) =>
    [
      for (final e in historico)
        e.comRenovacao(
          ativos != null
              ? ativos.any((a) => _mesmoMinuto(a.retirada, e.retirada) && _mesmoTitulo(a.titulo, e.titulo))
              : anterior
                  ?.where((x) => x.titulo == e.titulo && _mesmoMinuto(x.retirada, e.retirada))
                  .firstOrNull
                  ?.naRenovacao,
        ),
    ];
