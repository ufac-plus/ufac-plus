// Personalizar Início (issue #57): tirar, pôr e arrastar os cartões. A identificação fica sempre no topo.
import 'package:flutter/material.dart';

import '../data/inicio_cartoes.dart';
import '../data/preferencias.dart';
import '../theme/app_cores.dart';
import '../theme/app_medidas.dart';
import '../theme/app_texto.dart';
import '../ui/componentes.dart';

class TelaPersonalizarInicio extends StatelessWidget {
  const TelaPersonalizarInicio({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final prefs = Preferencias.instancia;
    return Scaffold(
      body: SafeArea(
        child: ListenableBuilder(
          listenable: prefs,
          builder: (context, _) {
            final lista = prefs.cartoesInicio;
            final fora = cartoesDisponiveis(lista);
            Widget linha(CartaoInicio cartao, {required Widget fim, Key? key}) => Padding(
              key: key,
              padding: const EdgeInsets.only(bottom: 8),
              child: Cartao(
                preenchimento: const EdgeInsets.fromLTRB(12, 8, 4, 8),
                child: Row(
                  children: [
                    IconeQuadrado(icone: cartao.icone, cor: c.navAtivo, fundo: c.navAtivoFundo),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(cartao.nome, style: AppTexto.corpoForte),
                          Text(cartao.apoio, style: AppTexto.rotulo.copyWith(color: c.secundario)),
                        ],
                      ),
                    ),
                    fim,
                  ],
                ),
              ),
            );
            return CustomScrollView(
              slivers: [
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(AppMedidas.margem, AppMedidas.margem, AppMedidas.margem, 0),
                  sliver: SliverList.list(
                    children: [
                      CabecalhoTela(
                        titulo: 'Personalizar Início',
                        acoes: [
                          BotaoRedondo(
                            icone: Icons.check_rounded,
                            descricao: 'Concluir',
                            aoTocar: () => Navigator.of(context).pop(),
                          ),
                        ],
                      ),
                      Text(
                        'Segure e arraste para mudar a ordem, ou toque no − para tirar. A identificação fica sempre no topo.',
                        style: AppTexto.apoio.copyWith(color: c.secundario),
                      ),
                      const SizedBox(height: 14),
                      Text('Na Início', style: AppTexto.rotulo.copyWith(color: c.secundario)),
                      const SizedBox(height: 8),
                      if (lista.isEmpty)
                        Text('Nenhum cartão. A Início mostra só a identificação.', style: AppTexto.apoio),
                    ],
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.symmetric(horizontal: AppMedidas.margem),
                  sliver: SliverReorderableList(
                    itemCount: lista.length,
                    onReorderItem: (de, para) => prefs.definirCartoesInicio(reordenarCartao(lista, de, para)),
                    itemBuilder: (context, i) => ReorderableDelayedDragStartListener(
                      key: ValueKey(lista[i]),
                      index: i,
                      child: linha(
                        lista[i],
                        fim: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              tooltip: 'Tirar ${lista[i].nome} da Início',
                              icon: Icon(Icons.remove_circle_outline_rounded, color: c.perigo),
                              onPressed: () => prefs.definirCartoesInicio(removerCartao(lista, lista[i])),
                            ),
                            ReorderableDragStartListener(
                              index: i,
                              child: Padding(
                                padding: const EdgeInsets.all(8),
                                child: Icon(Icons.drag_handle_rounded, color: c.secundario, semanticLabel: 'Arrastar'),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
                SliverPadding(
                  padding: const EdgeInsets.fromLTRB(AppMedidas.margem, 8, AppMedidas.margem, AppMedidas.margem),
                  sliver: SliverList.list(
                    children: [
                      if (fora.isNotEmpty) ...[
                        Text('Pôr na Início', style: AppTexto.rotulo.copyWith(color: c.secundario)),
                        const SizedBox(height: 8),
                        for (final cartao in fora)
                          linha(
                            cartao,
                            fim: IconButton(
                              tooltip: 'Pôr ${cartao.nome} na Início',
                              icon: Icon(Icons.add_circle_outline_rounded, color: c.navAtivo),
                              onPressed: () => prefs.definirCartoesInicio(adicionarCartao(lista, cartao)),
                            ),
                          ),
                      ],
                      const SizedBox(height: 8),
                      BotaoContorno(
                        texto: 'Voltar ao padrão',
                        icone: Icons.restart_alt_rounded,
                        cor: c.navAtivo,
                        aoTocar: () => prefs.definirCartoesInicio([...cartoesPadrao]),
                      ),
                    ],
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}
