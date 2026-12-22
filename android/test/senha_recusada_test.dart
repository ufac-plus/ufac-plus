// #50: o Portal recusou o CPF ou a senha (login.action?error=loginError).
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/config.dart';
import 'package:ufac_no_bolso/session/regras_sessao.dart';

void main() {
  test('reconhece só a volta do Portal com error=loginError', () {
    expect(senhaRecusadaNoPortal(Uri.parse('https://portal.ufac.br/aluno/login.action?error=loginError')), isTrue);
    expect(senhaRecusadaNoPortal(Uri.parse('https://portal.ufac.br/professor/login.action?error=loginError')), isTrue);
    expect(senhaRecusadaNoPortal(Uri.parse('https://portal.ufac.br/aluno/login.action')), isFalse);
    expect(senhaRecusadaNoPortal(Uri.parse('https://exemplo.com/login.action?error=loginError')), isFalse);
  });

  test('recuperar a senha abre a página oficial do Portal', () {
    expect(Uri.parse(urlRecuperarSenhaAluno).host, 'portal.ufac.br');
    expect(urlRecuperarSenhaAluno, endsWith('aplicacaoWeb=1'));
    expect(urlRecuperarSenhaProfessor, endsWith('aplicacaoWeb=4'));
  });
}
