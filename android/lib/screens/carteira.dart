// Carteira de estudante (issue #56): guardar e mostrar em tela cheia. Fica só neste celular.
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:pdfx/pdfx.dart';
import 'package:screen_brightness/screen_brightness.dart';
import 'package:share_plus/share_plus.dart';

import '../data/carteira.dart';
import '../theme/app_cores.dart';
import '../theme/app_medidas.dart';
import '../theme/app_texto.dart';
import '../ui/componentes.dart';
import '../ui/icones_traco.dart';

const _canalTela = MethodChannel('maisufac/tela');

/// Tela acesa enquanto a carteira está aberta. Falhar não impede de mostrar.
Future<void> _telaAcesa(bool ligar) async {
  try {
    await _canalTela.invokeMethod<void>('manterAcesa', ligar);
  } catch (_) {}
}

Future<void> _brilho(Future<void> Function() acao) async {
  try {
    await acao();
  } catch (_) {}
}

class TelaCarteira extends StatelessWidget {
  const TelaCarteira({super.key});

  Future<void> _guardar(BuildContext context, Future<bool> Function() acao) async {
    final mensageiro = ScaffoldMessenger.of(context);
    try {
      if (await acao()) {
        mensageiro.showSnackBar(const SnackBar(content: Text('Carteira guardada neste celular.')));
      }
    } on ErroCarteira catch (e) {
      mensageiro.showSnackBar(SnackBar(content: Text(e.mensagem)));
    } on Exception {
      mensageiro.showSnackBar(const SnackBar(content: Text('Não consegui guardar a carteira agora.')));
    }
  }

  Future<void> _apagar(BuildContext context) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: const Text('Apagar a carteira?'),
        content: const Text('Ela sai deste celular. Para ter de novo, é só guardar outra vez.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(d).pop(false), child: const Text('Cancelar')),
          TextButton(onPressed: () => Navigator.of(d).pop(true), child: const Text('Apagar')),
        ],
      ),
    );
    if (ok == true) await CarteiraEstudante.instancia.remover();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final carteira = CarteiraEstudante.instancia;
    return Scaffold(
      body: ListenableBuilder(
        listenable: carteira,
        builder: (context, _) {
          final arquivo = carteira.arquivo;
          final opcoes = [
            BotaoContorno(
              texto: 'Escanear com a câmera',
              icone: Icons.photo_camera_rounded,
              cor: c.navAtivo,
              aoTocar: () => _guardar(context, () => carteira.guardarFoto(context, camera: true)),
            ),
            BotaoContorno(
              texto: 'Escolher foto',
              icone: Icons.photo_library_rounded,
              cor: c.navAtivo,
              aoTocar: () => _guardar(context, () => carteira.guardarFoto(context, camera: false)),
            ),
            BotaoContorno(
              texto: 'Escolher PDF',
              icone: Icons.picture_as_pdf_rounded,
              cor: c.navAtivo,
              aoTocar: () => _guardar(context, carteira.guardarPdf),
            ),
          ];
          return ListaDaTela(
            children: [
              CabecalhoTela(
                titulo: 'Carteira de estudante',
                acoes: [
                  BotaoRedondo(
                    icone: Icons.close_rounded,
                    descricao: 'Fechar',
                    aoTocar: () => Navigator.of(context).pop(),
                  ),
                ],
              ),
              if (arquivo == null) ...[
                Cartao(
                  child: EstadoVazio(
                    icone: Icons.badge_rounded,
                    titulo: 'Guarde sua carteira aqui',
                    texto: 'Tire uma foto, escolha uma imagem ou o PDF da carteira. '
                        'Depois ela abre em tela cheia, com fundo branco e a tela acesa.',
                  ),
                ),
                ...opcoes,
              ] else ...[
                Cartao(
                  aoTocar: () => abrirCarteiraEmTelaCheia(context),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(child: Text('Carteira guardada', style: AppTexto.corpoForte)),
                          Selo(texto: carteira.pdf ? 'PDF' : 'Foto', cor: c.chipTexto, fundo: c.chipFundo),
                        ],
                      ),
                      const SizedBox(height: 12),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(AppMedidas.raioBotao),
                        child: Container(
                          height: 200,
                          width: double.infinity,
                          color: Colors.white,
                          alignment: Alignment.center,
                          child: carteira.pdf
                              ? SizedBox(width: 220, child: Carteirinha(base: c.primaria, faixa: c.destaque, claro: c.sobrePrimariaSuave))
                              : Image.file(arquivo, key: ValueKey(carteira.versao), fit: BoxFit.contain),
                        ),
                      ),
                      const SizedBox(height: 10),
                      Text('Toque para abrir em tela cheia', style: AppTexto.rotulo.copyWith(color: c.secundario)),
                    ],
                  ),
                ),
                BotaoContorno(
                  texto: 'Abrir em tela cheia',
                  icone: Icons.fullscreen_rounded,
                  cor: c.navAtivo,
                  aoTocar: () => abrirCarteiraEmTelaCheia(context),
                ),
                Text('Trocar por', style: AppTexto.rotulo.copyWith(color: c.secundario)),
                ...opcoes,
                BotaoContorno(
                  texto: 'Apagar a carteira',
                  icone: Icons.delete_outline_rounded,
                  cor: c.perigo,
                  aoTocar: () => _apagar(context),
                ),
              ],
              // Como a dica do scanner do iPhone no web app: o Drive endireita e recorta a folha sozinho.
              Text(
                'Para recortar e endireitar sozinho: no app Google Drive, toque em + › Digitalizar, salve o PDF '
                'e use "Escolher PDF".',
                style: AppTexto.rotulo.copyWith(color: c.secundario),
              ),
              Text(
                'A carteira não sai deste celular: o app não envia para a Ufac, para o nosso servidor nem para '
                'ninguém. "Sair da conta" apaga.',
                style: AppTexto.rotulo.copyWith(color: c.secundario),
              ),
            ],
          );
        },
      ),
    );
  }
}

Future<void> abrirCarteiraEmTelaCheia(BuildContext context) async {
  final arquivo = CarteiraEstudante.instancia.arquivo;
  if (arquivo == null) {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TelaCarteira()));
    return;
  }
  await Navigator.of(context).push(
    MaterialPageRoute(
      fullscreenDialog: true,
      builder: (_) => _CarteiraTelaCheia(arquivo: arquivo, pdf: CarteiraEstudante.instancia.pdf),
    ),
  );
}

/// Fundo branco, brilho no máximo e tela acesa; o PDF mostra todas as páginas (frente e verso).
class _CarteiraTelaCheia extends StatefulWidget {
  const _CarteiraTelaCheia({required this.arquivo, required this.pdf});

  final File arquivo;
  final bool pdf;

  @override
  State<_CarteiraTelaCheia> createState() => _CarteiraTelaCheiaState();
}

class _CarteiraTelaCheiaState extends State<_CarteiraTelaCheia> {
  PdfControllerPinch? _controle;

  @override
  void initState() {
    super.initState();
    if (widget.pdf) _controle = PdfControllerPinch(document: PdfDocument.openFile(widget.arquivo.path));
    _brilho(() => ScreenBrightness.instance.setApplicationScreenBrightness(1));
    _telaAcesa(true);
  }

  @override
  void dispose() {
    _controle?.dispose();
    _brilho(ScreenBrightness.instance.resetApplicationScreenBrightness);
    _telaAcesa(false);
    super.dispose();
  }

  Future<void> _compartilhar() async {
    final mensageiro = ScaffoldMessenger.of(context);
    try {
      await SharePlus.instance.share(
        ShareParams(
          files: [XFile(widget.arquivo.path, mimeType: widget.pdf ? 'application/pdf' : 'image/jpeg')],
          fileNameOverrides: [widget.pdf ? 'carteira-de-estudante.pdf' : 'carteira-de-estudante.jpg'],
          title: 'Carteira de estudante',
        ),
      );
    } on Exception {
      mensageiro.showSnackBar(const SnackBar(content: Text('Não consegui compartilhar agora.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Theme(
      data: ThemeData.light(),
      child: Scaffold(
        backgroundColor: Colors.white,
        body: SafeArea(
          child: Stack(
            children: [
              Positioned.fill(
                child: widget.pdf
                    ? PdfViewPinch(
                        controller: _controle!,
                        backgroundDecoration: const BoxDecoration(color: Colors.white),
                      )
                    : InteractiveViewer(
                        maxScale: 5,
                        child: Center(
                          child: Semantics(
                            label: 'Sua carteira de estudante',
                            image: true,
                            child: Image.file(widget.arquivo, fit: BoxFit.contain),
                          ),
                        ),
                      ),
              ),
              Positioned(
                top: 8,
                left: 8,
                child: IconButton.filledTonal(
                  tooltip: 'Fechar',
                  icon: const Icon(Icons.close_rounded),
                  onPressed: () => Navigator.of(context).pop(),
                ),
              ),
              Positioned(
                top: 8,
                right: 8,
                child: IconButton.filledTonal(
                  tooltip: 'Compartilhar',
                  icon: const Icon(Icons.share_rounded),
                  onPressed: _compartilhar,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Miniatura da carteira: a foto, ou a carteirinha desenhada quando é PDF.
class MiniaturaCarteira extends StatelessWidget {
  const MiniaturaCarteira({super.key, this.largura = 64});
  final double largura;

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    final carteira = CarteiraEstudante.instancia;
    final arquivo = carteira.arquivo;
    return ClipRRect(
      borderRadius: BorderRadius.circular(8),
      child: SizedBox(
        width: largura,
        height: largura * 44 / 64,
        child: arquivo == null || carteira.pdf
            ? Carteirinha(base: c.primaria, faixa: c.destaque, claro: c.sobrePrimariaSuave)
            : Image.file(
                arquivo,
                key: ValueKey(carteira.versao),
                fit: BoxFit.cover,
                cacheWidth: (largura * MediaQuery.devicePixelRatioOf(context)).round(),
              ),
      ),
    );
  }
}

/// Cartão da Início (como o web app): convite para guardar, ou a miniatura com "Mostrar carteira".
class CartaoCarteira extends StatelessWidget {
  const CartaoCarteira({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.cores;
    void abrirTela() => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TelaCarteira()));
    return ListenableBuilder(
      listenable: CarteiraEstudante.instancia,
      builder: (context, _) {
        final guardada = CarteiraEstudante.instancia.guardada;
        return Cartao(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  guardada
                      ? const MiniaturaCarteira()
                      : IconeQuadrado(icone: Icons.badge_rounded, cor: c.navAtivo, fundo: c.navAtivoFundo),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Carteira de estudante', style: AppTexto.corpoForte),
                        Text(
                          guardada ? 'Fica só neste celular' : 'Tire foto ou escolha uma imagem ou PDF. Fica só neste celular.',
                          style: AppTexto.apoio.copyWith(color: c.secundario),
                        ),
                      ],
                    ),
                  ),
                  if (guardada)
                    BotaoRedondo(icone: Icons.settings_rounded, descricao: 'Trocar ou apagar a carteira', aoTocar: abrirTela),
                ],
              ),
              const SizedBox(height: 12),
              guardada
                  ? BotaoContorno(
                      texto: 'Mostrar carteira',
                      icone: Icons.visibility_rounded,
                      cor: c.navAtivo,
                      aoTocar: () => abrirCarteiraEmTelaCheia(context),
                    )
                  : BotaoContorno(
                      texto: 'Adicionar carteira de estudante',
                      icone: Icons.add_rounded,
                      cor: c.navAtivo,
                      aoTocar: abrirTela,
                    ),
            ],
          ),
        );
      },
    );
  }
}
