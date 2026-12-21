package io.github.ufacnobolso.ufac_no_bolso

import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.os.Build
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import kotlin.concurrent.thread

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "maisufac/atualizacao").setMethodCallHandler { chamada, resultado ->
            val caminho = chamada.argument<String>("caminho")
            if (chamada.method != "conferirApk" || caminho == null) {
                resultado.notImplemented()
            } else {
                // Ler a assinatura de um APK de 40 MB demora: fora da tela.
                thread {
                    val ok = try { ehEsteApp(caminho) } catch (_: Exception) { false }
                    runOnUiThread { resultado.success(ok) }
                }
            }
        }
    }

    /**
     * O APK baixado é este mesmo app, assinado com a mesma chave? O Android já recusa trocar o app por um de outra
     * chave, mas deixaria instalar ao lado um app falso com outro identificador.
     */
    private fun ehEsteApp(caminho: String): Boolean {
        val novo = packageManager.getPackageArchiveInfo(caminho, pedido) ?: return false
        if (novo.packageName != packageName) return false
        val atuais = assinaturas(packageManager.getPackageInfo(packageName, pedido))
        return atuais.isNotEmpty() && assinaturas(novo).containsAll(atuais)
    }

    // O Android 9 só lê a assinatura de um arquivo com o pedido antigo (GET_SIGNATURES): vão os dois.
    @Suppress("DEPRECATION")
    private val pedido =
        PackageManager.GET_SIGNATURES or
            (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) PackageManager.GET_SIGNING_CERTIFICATES else 0)

    @Suppress("DEPRECATION")
    private fun assinaturas(pacote: PackageInfo): Set<Signature> {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val info = pacote.signingInfo
            val lista = if (info?.hasMultipleSigners() == true) info.apkContentsSigners else info?.signingCertificateHistory
            if (!lista.isNullOrEmpty()) return lista.toSet()
        }
        return pacote.signatures?.toSet() ?: emptySet()
    }
}
