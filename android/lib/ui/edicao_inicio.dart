// Personalizar Início na própria tela (issue #57, como o web app 1.16): os cartões tremem, cada um ganha um − para
// sair e uma alça para arrastar, e embaixo aparecem "Adicionar cartões", "Restaurar o padrão" e "Concluir".
import 'dart:math';

import 'package:flutter/material.dart';

import '../data/inicio_cartoes.dart';
import '../data/preferencias.dart';
import '../theme/app_cores.dart';
import '../theme/app_medidas.dart';
import '../theme/app_texto.dart';
import 'componentes.dart';

/// Se a Início está no modo de personalizar. Fica fora da tela para o cabeçalho e a lista lerem o mesmo valor.
final editandoInicio = ValueNotifier<bool>(false);

/// Botão "Concluir" do cabeçalho enquanto a Início está sendo personalizada.
class BotaoConcluirInicio extends StatelessWidget {
  const BotaoConcluirInicio({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    // Com a fonte do sistema muito grande, a pílula não cabe ao lado do "Olá": fica só o ✓ (issue #51).
    if (MediaQuery.textScalerOf(context).scale(10) > 15) {
      return IconButton.filled(
        onPressed: () => editandoInicio.value = false,
        tooltip: 'Concluir',
        icon: const Icon(Icons.check_rounded),
        style: IconButton.styleFrom(
          backgroundColor: c.navAtivo,
          foregroundColor: Colors.white,
          minimumSize: const Size(AppMedidas.toqueMinimo, AppMedidas.toqueMinimo),
        ),
      );
    }
    return FilledButton.icon(
      onPressed: () => editandoInicio.value = false,
      icon: const Icon(Icons.check_rounded, size: 20),
      label: const Text('Concluir'),
      style: FilledButton.styleFrom(
        backgroundColor: c.navAtivo,
        foregroundColor: Colors.white,
        minimumSize: const Size(0, AppMedidas.toqueMinimo),
        textStyle: AppTexto.corpoForte,
        shape: const StadiumBorder(),
      ),
    );
  }
}

/// Os cartões da Início em modo de edição. [cartao] devolve o cartão de verdade (null se ainda não tem o que
/// mostrar: aparece um cartão simples com o nome, para dar para mexer nele mesmo assim).
class CartoesEditaveis extends StatefulWidget {
  const CartoesEditaveis({super.key, required this.cartao});

  final Widget? Function(CartaoInicio) cartao;

  @override
  State<CartoesEditaveis> createState() => _CartoesEditaveisState();
}

class _CartoesEditaveisState extends State<CartoesEditaveis> with SingleTickerProviderStateMixin {
  late final _tremor = AnimationController(vsync: this, duration: const Duration(milliseconds: 260));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Com "remover animações" ligado no Android, os cartões não tremem.
    if (MediaQuery.disableAnimationsOf(context)) {
      _tremor.stop();
    } else if (!_tremor.isAnimating) {
      _tremor.repeat();
    }
  }

  @override
  void dispose() {
    _tremor.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final prefs = Preferencias.instancia;
    final lista = prefs.cartoesInicio;
    final fora = cartoesDisponiveis(lista);
    final igualAoPadrao = gravarCartoes(lista) == gravarCartoes(cartoesPadrao);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          child: Semantics(
            liveRegion: true,
            child: Text.rich(
              TextSpan(
                children: [
                  const TextSpan(text: 'Arraste os cartões para reorganizar ou toque no '),
                  TextSpan(
                    text: '−',
                    style: AppTexto.corpoForte.copyWith(color: c.texto),
                  ),
                  const TextSpan(text: ' para tirar.'),
                ],
              ),
              textAlign: TextAlign.center,
              style: AppTexto.apoio.copyWith(color: c.secundario),
            ),
          ),
        ),
        const SizedBox(height: AppMedidas.entreCartoes),
        ReorderableListView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          buildDefaultDragHandles: false,
          padding: EdgeInsets.zero,
          itemCount: lista.length,
          onReorderItem: (de, para) => prefs.definirCartoesInicio(reordenarCartao(lista, de, para)),
          proxyDecorator: (filho, _, animacao) => Material(
            color: Colors.transparent,
            elevation: 8 * animacao.value,
            borderRadius: BorderRadius.circular(AppMedidas.raioCartao),
            child: filho,
          ),
          itemBuilder: (context, i) {
            final cartao = lista[i];
            return ReorderableDelayedDragStartListener(
              key: ValueKey(cartao),
              index: i,
              child: Semantics(
                label: '${cartao.nome}, cartão reordenável. Segure e arraste para mudar a ordem.',
                child: Padding(
                  padding: const EdgeInsets.only(bottom: AppMedidas.entreCartoes),
                  child: AnimatedBuilder(
                    animation: _tremor,
                    // Cada cartão começa o tremor num ponto, como na web (--atraso-tremor).
                    builder: (_, filho) => Transform.rotate(
                      angle: _tremor.isAnimating ? sin((_tremor.value + (i % 3) / 3) * 2 * pi) * 0.006 : 0,
                      child: filho,
                    ),
                    child: _CartaoEmEdicao(
                      cartao: cartao,
                      indice: i,
                      conteudo: widget.cartao(cartao),
                      aoTirar: () => prefs.definirCartoesInicio(removerCartao(lista, cartao)),
                    ),
                  ),
                ),
              ),
            );
          },
        ),
        if (fora.isNotEmpty) ...[
          Cartao(
            preenchimento: const EdgeInsets.fromLTRB(AppMedidas.interno, 12, 8, 4),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Semantics(
                  header: true,
                  child: Text('Adicionar cartões', style: AppTexto.rotulo.copyWith(color: c.secundario)),
                ),
                for (final cartao in fora)
                  InkWell(
                    onTap: () => prefs.definirCartoesInicio(adicionarCartao(lista, cartao)),
                    borderRadius: BorderRadius.circular(AppMedidas.raioBotao),
                    child: Semantics(
                      container: true,
                      button: true,
                      label: 'Pôr ${cartao.nome} na Início',
                      excludeSemantics: true,
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        child: Row(
                          children: [
                            IconeQuadrado(icone: cartao.icone, cor: c.navAtivo, fundo: c.navAtivoFundo, lado: 40),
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
                            Padding(
                              padding: const EdgeInsets.all(8),
                              child: CircleAvatar(
                                radius: 14,
                                backgroundColor: c.verde,
                                child: const Icon(Icons.add_rounded, size: 20, color: Colors.white),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: AppMedidas.entreCartoes),
        ],
        OutlinedButton.icon(
          onPressed: igualAoPadrao ? null : () => prefs.definirCartoesInicio([...cartoesPadrao]),
          icon: const Icon(Icons.restart_alt_rounded, size: 20),
          label: const Text('Restaurar o padrão'),
          style: OutlinedButton.styleFrom(
            foregroundColor: c.navAtivo,
            side: BorderSide(color: igualAoPadrao ? c.borda : c.navAtivo),
            minimumSize: const Size.fromHeight(48),
            textStyle: AppTexto.corpoForte,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppMedidas.raioBotao)),
          ),
        ),
        const SizedBox(height: 10),
        FilledButton.icon(
          onPressed: () => editandoInicio.value = false,
          icon: const Icon(Icons.check_rounded, size: 20),
          label: const Text('Concluir'),
          style: FilledButton.styleFrom(
            backgroundColor: c.navAtivo,
            foregroundColor: Colors.white,
            minimumSize: const Size.fromHeight(48),
            textStyle: AppTexto.corpoForte,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(AppMedidas.raioBotao)),
          ),
        ),
      ],
    );
  }
}

class _CartaoEmEdicao extends StatelessWidget {
  const _CartaoEmEdicao({required this.cartao, required this.indice, required this.conteudo, required this.aoTirar});

  final CartaoInicio cartao;
  final int indice;
  final Widget? conteudo;
  final VoidCallback aoTirar;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final corpo =
        conteudo ??
        Cartao(
          child: Row(
            children: [
              IconeQuadrado(icone: cartao.icone, cor: c.navAtivo, fundo: c.navAtivoFundo),
              const SizedBox(width: 12),
              Expanded(child: Text(cartao.nome, style: AppTexto.corpoForte)),
            ],
          ),
        );
    return Stack(
      clipBehavior: Clip.none,
      fit: StackFit.passthrough,
      children: [
        // O cartão fica só para ver: tocar nele não abre nada enquanto se personaliza (inert, na web).
        IgnorePointer(child: ExcludeSemantics(child: corpo)),
        Positioned(
          left: -8,
          top: -8,
          child: Semantics(
            container: true,
            button: true,
            label: 'Tirar ${cartao.nome} da Início',
            excludeSemantics: true,
            child: GestureDetector(
              onTap: aoTirar,
              behavior: HitTestBehavior.opaque,
              child: Padding(
                padding: const EdgeInsets.all(4),
                child: CircleAvatar(
                  radius: 13,
                  backgroundColor: c.perigo,
                  child: const Icon(Icons.remove_rounded, size: 20, color: Colors.white),
                ),
              ),
            ),
          ),
        ),
        Positioned(
          right: 6,
          top: -2,
          child: ReorderableDragStartListener(
            index: indice,
            child: Container(
              width: 44,
              height: 22,
              alignment: Alignment.center,
              color: Colors.transparent,
              child: RotatedBox(
                quarterTurns: 1,
                child: Icon(Icons.drag_indicator_rounded, size: 20, color: c.secundario, semanticLabel: 'Arrastar'),
              ),
            ),
          ),
        ),
      ],
    );
  }
}
