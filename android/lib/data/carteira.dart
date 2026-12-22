// Carteira de estudante (issue #56, como o web app): foto da câmera, imagem ou PDF guardados só na pasta privada
// do app. Nunca vai para a Ufac, para o nosso servidor nem para ninguém; "Sair" apaga.
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_file_dialog/flutter_file_dialog.dart';
import 'package:image_cropper/image_cropper.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path/path.dart' as caminho;
import 'package:path_provider/path_provider.dart';

import '../theme/app_cores.dart';

/// Legível em tela cheia e com zoom, sem pesar.
const ladoMaximoCarteira = 2000;

/// PDF é guardado como veio.
const limitePdfCarteira = 15 * 1024 * 1024;

class ErroCarteira implements Exception {
  const ErroCarteira(this.mensagem);
  final String mensagem;
}

class CarteiraEstudante extends ChangeNotifier {
  CarteiraEstudante._();
  static final instancia = CarteiraEstudante._();

  /// Só para testes: pasta no lugar da do app.
  @visibleForTesting
  static Directory? pastaDeTeste;

  File? arquivo;
  bool get pdf => arquivo?.path.endsWith('.pdf') ?? false;
  bool get guardada => arquivo != null;

  /// Muda a cada troca, para a imagem não ficar em cache.
  int versao = 0;

  Future<Directory> _pasta() async => pastaDeTeste ?? await getApplicationDocumentsDirectory();
  Future<File> _foto() async => File(caminho.join((await _pasta()).path, 'carteira.jpg'));
  Future<File> _pdf() async => File(caminho.join((await _pasta()).path, 'carteira.pdf'));

  Future<void> carregar() async {
    final foto = await _foto(), pdf = await _pdf();
    arquivo = await foto.exists() ? foto : (await pdf.exists() ? pdf : null);
    notifyListeners();
  }

  /// Câmera ou galeria, com recorte livre para endireitar a carteira. False quando a pessoa desistiu.
  Future<bool> guardarFoto(BuildContext context, {required bool camera}) async {
    final c = context.cores;
    final XFile? escolhida;
    try {
      escolhida = await ImagePicker().pickImage(
        source: camera ? ImageSource.camera : ImageSource.gallery,
        maxWidth: ladoMaximoCarteira.toDouble(),
        maxHeight: ladoMaximoCarteira.toDouble(),
        imageQuality: 90,
      );
    } on Exception {
      throw ErroCarteira(camera ? 'Não consegui abrir a câmera.' : 'Não consegui abrir suas fotos.');
    }
    if (escolhida == null) return false;
    final CroppedFile? recorte;
    try {
      recorte = await ImageCropper().cropImage(
        sourcePath: escolhida.path,
        maxWidth: ladoMaximoCarteira,
        maxHeight: ladoMaximoCarteira,
        compressFormat: ImageCompressFormat.jpg,
        compressQuality: 90,
        uiSettings: [
          AndroidUiSettings(
            toolbarTitle: 'Recortar a carteira',
            toolbarColor: c.primaria,
            toolbarWidgetColor: c.sobrePrimaria,
            lockAspectRatio: false,
          ),
        ],
      );
    } finally {
      File(escolhida.path).delete().ignore();
    }
    if (recorte == null) return false;
    try {
      await guardarBytes(await File(recorte.path).readAsBytes(), pdf: false);
    } finally {
      File(recorte.path).delete().ignore();
    }
    return true;
  }

  /// PDF do celular (frente e verso, por exemplo). False quando a pessoa desistiu.
  Future<bool> guardarPdf() async {
    final String? caminhoEscolhido;
    try {
      caminhoEscolhido = await FlutterFileDialog.pickFile(
        params: const OpenFileDialogParams(mimeTypesFilter: ['application/pdf'], fileExtensionsFilter: ['pdf']),
      );
    } on Exception {
      throw const ErroCarteira('Não consegui abrir seus arquivos.');
    }
    if (caminhoEscolhido == null) return false;
    final copia = File(caminhoEscolhido);
    try {
      final tamanho = await copia.length();
      if (tamanho == 0) throw const ErroCarteira('O arquivo veio vazio.');
      if (tamanho > limitePdfCarteira) {
        throw const ErroCarteira('Esse PDF é grande demais (máximo de 15 MB). Tente uma foto da carteira.');
      }
      final bytes = await copia.readAsBytes();
      if (!_pareceComPdf(bytes)) throw const ErroCarteira('Esse arquivo não é um PDF.');
      await guardarBytes(bytes, pdf: true);
    } finally {
      copia.delete().ignore();
    }
    return true;
  }

  static bool _pareceComPdf(List<int> b) => b.length > 4 && String.fromCharCodes(b.take(5)) == '%PDF-';

  /// Guarda (ou troca) a carteira, apagando a do outro tipo.
  @visibleForTesting
  Future<void> guardarBytes(List<int> bytes, {required bool pdf}) async {
    final destino = pdf ? await _pdf() : await _foto();
    final outro = pdf ? await _foto() : await _pdf();
    await destino.writeAsBytes(bytes, flush: true);
    if (await outro.exists()) await outro.delete();
    arquivo = destino;
    versao++;
    imageCache.clear();
    notifyListeners();
  }

  Future<void> remover() async {
    for (final f in [await _foto(), await _pdf()]) {
      if (await f.exists()) await f.delete();
    }
    arquivo = null;
    versao++;
    imageCache.clear();
    notifyListeners();
  }
}
