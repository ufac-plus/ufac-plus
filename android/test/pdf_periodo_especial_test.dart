// #47: no período especial (DPLE), o semestre vem das Notas e o PDF que não sai explica o motivo.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/academico.dart';
import 'package:ufac_no_bolso/extractors/portal.dart';
import 'package:ufac_no_bolso/pdf/servico_pdf.dart';

void main() {
  test('semestre: comum fica igual; no DPLE vale o das Notas', () {
    expect(ehPeriodoEspecial('DPLE / 2027'), isTrue);
    expect(ehPeriodoEspecial('PLE / 2027'), isTrue);
    expect(ehPeriodoEspecial('2° Semestre / 2026'), isFalse);
    expect(semestreParaMostrar('2° Semestre / 2026', null), '2º / 2026');
    expect(semestreParaMostrar('DPLE / 2027', '2° Semestre / 2026'), '2º / 2026');
    expect(semestreParaMostrar('DPLE / 2027', null), 'Período especial / 2027');
  });

  test('mensagem do Portal: caixa de erro ou alert, nunca a página inteira nem um CPF', () {
    expect(mensagemDoPortal('<div class="actionError"> Aluno sem matrícula no período. </div>'),
        'Aluno sem matrícula no período.');
    expect(mensagemDoPortal("<script>alert('Nenhuma matrícula encontrada');</script>"), 'Nenhuma matrícula encontrada');
    expect(mensagemDoPortal('<p>Fulano de Tal</p>'), isNull);
    expect(mensagemDoPortal('<div class="erro">CPF 123.456.789-01 inválido</div>'), isNull);
    expect(mensagemDoPortal(''), isNull);
  });

  test('frase do PDF que falhou', () {
    expect(fraseDoPdfQueFalhou('atestadoMatricula', 'Sem matrícula', 'DPLE / 2027'), 'O Portal não gerou o PDF: “Sem matrícula”');
    expect(fraseDoPdfQueFalhou('atestadoMatricula', null, 'DPLE / 2027'), contains('período de matrícula DPLE / 2027'));
    expect(fraseDoPdfQueFalhou('historicoEscolar', null, 'DPLE / 2027'), 'O Portal não gerou o PDF agora. Tente de novo.');
  });

  test('página de volta: sessão ativa só fora do login e sem campo de senha', () {
    final relatorios = Uri.parse('https://portal.ufac.br/aluno/aluno/relatorio/relatorios.action');
    expect(paginaDeSessaoAtiva('<div>Relatórios</div>', relatorios), isTrue);
    expect(paginaDeSessaoAtiva('<input type="password" name="j_password">', relatorios), isFalse);
    expect(paginaDeSessaoAtiva('<div></div>', Uri.parse('https://portal.ufac.br/aluno/login.action')), isFalse);
    expect(paginaDeSessaoAtiva('<div></div>', Uri.parse('https://portal.ufac.br/usuario/publico/x.action')), isFalse);
  });
}
