import 'package:flutter/material.dart';

import '../theme/app_cores.dart';
import 'icones_traco.dart';

class BarraInferior extends StatelessWidget {
  const BarraInferior({super.key, required this.indice, required this.aoEscolher, this.professor = false});

  final int indice;
  final ValueChanged<int> aoEscolher;

  /// Professor: "Turmas" no lugar de "Notas" e "Relatórios" no lugar de "Biblioteca".
  final bool professor;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(border: Border(top: BorderSide(color: context.cores.borda))),
      child: NavigationBar(
        selectedIndex: indice,
        onDestinationSelected: aoEscolher,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        destinations: [
          const NavigationDestination(icon: IconeTraco('abaInicio'), label: 'Início'),
          const NavigationDestination(icon: IconeTraco('abaHorarios'), label: 'Horários'),
          professor
              ? const NavigationDestination(icon: IconeTraco('grupo'), label: 'Turmas')
              : const NavigationDestination(icon: IconeTraco('abaNotas'), label: 'Notas'),
          professor
              ? const NavigationDestination(icon: IconeTraco('relatorios'), label: 'Relatórios')
              : const NavigationDestination(icon: IconeTraco('livro'), label: 'Biblioteca'),
          const NavigationDestination(icon: IconeTraco('abaRu'), label: 'RU'),
        ],
      ),
    );
  }
}
