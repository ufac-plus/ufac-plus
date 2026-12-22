// #57: cartões da Início.
import 'package:flutter_test/flutter_test.dart';
import 'package:ufac_no_bolso/data/inicio_cartoes.dart';

void main() {
  test('nada salvo é o padrão; vazio é escolha; lixo e repetidos somem', () {
    expect(lerCartoes(null), cartoesPadrao);
    expect(lerCartoes(''), isEmpty);
    expect(lerCartoes('mapa,xyz,mapa,saldo'), [CartaoInicio.mapa, CartaoInicio.saldo]);
    expect(lerCartoes(gravarCartoes(cartoesPadrao)), cartoesPadrao);
  });
  test('pôr, tirar e reordenar', () {
    var l = adicionarCartao([CartaoInicio.saldo], CartaoInicio.mapa);
    expect(l, [CartaoInicio.saldo, CartaoInicio.mapa]);
    expect(adicionarCartao(l, CartaoInicio.mapa), l);
    l = reordenarCartao([CartaoInicio.saldo, CartaoInicio.aula, CartaoInicio.mapa], 0, 2);
    expect(l, [CartaoInicio.aula, CartaoInicio.mapa, CartaoInicio.saldo]);
    expect(reordenarCartao(l, 2, 0).first, CartaoInicio.saldo);
    expect(removerCartao(l, CartaoInicio.mapa), [CartaoInicio.aula, CartaoInicio.saldo]);
    expect(cartoesDisponiveis(cartoesPadrao), [CartaoInicio.biblioteca, CartaoInicio.editais, CartaoInicio.mapa, CartaoInicio.calendario]);
  });
}
