package io.github.ufacnobolso.ufac_no_bolso

import android.view.WindowManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // Carteira de estudante (issue #56): a tela não apaga enquanto ela está aberta.
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "maisufac/tela").setMethodCallHandler { chamada, resposta ->
            if (chamada.method == "manterAcesa") {
                if (chamada.arguments == true) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
                resposta.success(null)
            } else {
                resposta.notImplemented()
            }
        }
    }
}
