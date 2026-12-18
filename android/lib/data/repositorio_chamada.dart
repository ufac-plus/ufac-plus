import '../config.dart';
import '../extractors/professor.dart';
import '../session/regras_sessao.dart';
import '../session/sessao.dart';
import 'chamada.dart';
import 'registro.dart';
import 'repositorio_professor.dart';

// Chamada do professor no app. Os nomes dos alunos ficam só na memória enquanto a tela está aberta:
// nada da chamada é salvo no celular nem vai para o registro de erros.

enum SituacaoLeitura { lida, sessaoExpirada, falhou }

class LeituraChamada {
  const LeituraChamada(this.situacao, [this.chamada]);
  final SituacaoLeitura situacao;
  final ChamadaAula? chamada;
}

enum SituacaoLancamento {
  /// Salva e conferida aluno por aluno.
  conferida,

  /// Salva, mas a releitura mostrou alunos diferentes do marcado.
  divergente,

  /// O app não conseguiu confirmar (sem resposta ou página diferente): o professor confere no portal.
  semConfirmacao,

  /// Nada foi enviado (página diferente do esperado, chamada bloqueada, aluno faltando…).
  naoEnviada,

  sessaoExpirada,
}

class ResultadoLancamento {
  const ResultadoLancamento(this.situacao, {this.divergentes = const [], this.motivo});
  final SituacaoLancamento situacao;
  final List<AlunoChamada> divergentes;

  /// Motivo técnico curto do script ("bloqueada", "aluno"…), sem dados de ninguém.
  final String? motivo;
}

class RepositorioChamada {
  RepositorioChamada._();
  static final instancia = RepositorioChamada._();

  Future<LeituraChamada> ler(String idAgenda) async {
    final pagina = await Sessao.instancia.lerEMarcar(Sistema.professor, url: urlProfessorChamada(idAgenda));
    if (pagina.resultado == ResultadoVerificacao.expirada) return const LeituraChamada(SituacaoLeitura.sessaoExpirada);
    final chamada = pagina.html == null ? null : lerChamada(pagina.html!);
    if (chamada == null) {
      Registro.instancia.registrar('chamada', {'etapa': 'ler', 'resultado': pagina.resultado.name});
      return const LeituraChamada(SituacaoLeitura.falhou);
    }
    return LeituraChamada(SituacaoLeitura.lida, chamada);
  }

  /// Envia pelo formulário da própria página e depois relê para conferir. Nunca repete o envio.
  Future<ResultadoLancamento> lancar(String idAgenda, Marcacao marcacao) async {
    final url = urlProfessorChamada(idAgenda);
    final (resposta, sessao) = await Sessao.instancia.executor(Sistema.professor, url, scriptLancarChamada(marcacao));
    if (sessao == ResultadoVerificacao.expirada && resposta == null) {
      return const ResultadoLancamento(SituacaoLancamento.sessaoExpirada);
    }
    if (resposta != null && resposta.startsWith('erro:')) {
      final motivo = resposta.substring(5);
      Registro.instancia.registrar('chamada', {'etapa': 'enviar', 'resultado': motivo});
      return ResultadoLancamento(SituacaoLancamento.naoEnviada, motivo: motivo);
    }
    if (resposta == null) {
      // O script nem rodou: nada foi enviado.
      Registro.instancia.registrar('chamada', {'etapa': 'enviar', 'resultado': sessao.name});
      return ResultadoLancamento(SituacaoLancamento.naoEnviada, motivo: sessao.name);
    }

    // Enviado (ou sem resposta depois do envio): a palavra final é da página relida.
    final releitura = await ler(idAgenda);
    RepositorioProfessor.instancia.atualizar(); // tira a aula das pendências
    final lida = releitura.chamada;
    if (lida == null) return const ResultadoLancamento(SituacaoLancamento.semConfirmacao);
    final erradas = divergencias(lida, marcacao);
    if (erradas.isEmpty) return const ResultadoLancamento(SituacaoLancamento.conferida);
    Registro.instancia.registrar('chamada', {'etapa': 'conferir', 'resultado': '${erradas.length} diferentes'});
    return ResultadoLancamento(SituacaoLancamento.divergente, divergentes: erradas);
  }
}
