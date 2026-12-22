// Início personalizável (issue #57, como o web app): quais cartões aparecem e em que ordem. O de identificação
// fica sempre no topo e não entra nesta lista, então não dá para tirá-lo nem movê-lo.
import 'package:flutter/material.dart';

enum CartaoInicio {
  saldo('Saldo do RU', 'Saldo, QR de entrada e recarga', Icons.restaurant_rounded),
  aula('Próxima aula', 'Disciplina e horário', Icons.schedule_rounded),
  classroom('Classroom', 'Atividades da semana', Icons.school_rounded),
  refeicao('Próxima refeição', 'Horário e cardápio', Icons.lunch_dining_rounded),
  carteira('Carteira de estudante', 'Sua carteira guardada no celular', Icons.badge_rounded),
  biblioteca('Biblioteca', 'Acervo e meus empréstimos', Icons.menu_book_rounded),
  editais('Editais', 'Proaes, Prograd e Proex', Icons.article_rounded),
  mapa('Mapa do campus', 'Prédios e setores do Campus Sede', Icons.map_rounded),
  calendario('Calendário acadêmico', 'Matrícula, aulas e exames', Icons.calendar_month_rounded);

  const CartaoInicio(this.nome, this.apoio, this.icone);
  final String nome, apoio;
  final IconData icone;
}

/// Os cartões de antes, na mesma ordem, mais a carteira de estudante.
const cartoesPadrao = [
  CartaoInicio.saldo,
  CartaoInicio.aula,
  CartaoInicio.classroom,
  CartaoInicio.refeicao,
  CartaoInicio.carteira,
];

/// Texto salvo → lista válida. Nada salvo vale o padrão; texto vazio é uma escolha (Início só com a identificação).
List<CartaoInicio> lerCartoes(String? salvo) {
  if (salvo == null) return [...cartoesPadrao];
  final nomes = CartaoInicio.values.asNameMap();
  return {for (final n in salvo.split(',')) ?nomes[n.trim()]}.toList();
}

String gravarCartoes(List<CartaoInicio> lista) => lista.map((c) => c.name).join(',');

List<CartaoInicio> adicionarCartao(List<CartaoInicio> lista, CartaoInicio c) => lista.contains(c) ? [...lista] : [...lista, c];

List<CartaoInicio> removerCartao(List<CartaoInicio> lista, CartaoInicio c) => [...lista]..remove(c);

/// Move da posição [de] para a posição final [para] (como o onReorderItem da lista entrega).
List<CartaoInicio> reordenarCartao(List<CartaoInicio> lista, int de, int para) {
  if (de < 0 || de >= lista.length) return [...lista];
  final nova = [...lista];
  final c = nova.removeAt(de);
  nova.insert(para.clamp(0, nova.length), c);
  return nova;
}

List<CartaoInicio> cartoesDisponiveis(List<CartaoInicio> lista) =>
    CartaoInicio.values.where((c) => !lista.contains(c)).toList();
