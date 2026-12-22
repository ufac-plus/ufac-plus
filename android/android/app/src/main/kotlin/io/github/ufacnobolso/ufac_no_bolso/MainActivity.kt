package io.github.ufacnobolso.ufac_no_bolso

import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Build
import android.view.WindowManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.EventChannel
import io.flutter.plugin.common.MethodChannel
import kotlin.concurrent.thread

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val mensageiro = flutterEngine.dartExecutor.binaryMessenger
        // Carteira de estudante (issue #56): a tela não apaga enquanto ela está aberta.
        MethodChannel(mensageiro, "maisufac/tela").setMethodCallHandler { chamada, resposta ->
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
        // Capivara (issue #58): sacudir o celular deixa ela tonta. Só lê o acelerômetro enquanto a Início está
        // aberta; nada sai do aparelho.
        EventChannel(mensageiro, "maisufac/acelerometro").setStreamHandler(object : EventChannel.StreamHandler {
            private var ouvinte: SensorEventListener? = null
            private val sensores = getSystemService(Context.SENSOR_SERVICE) as SensorManager

            override fun onListen(argumentos: Any?, saida: EventChannel.EventSink) {
                val acelerometro = sensores.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
                ouvinte = object : SensorEventListener {
                    override fun onSensorChanged(e: SensorEvent) {
                        saida.success(listOf(e.values[0].toDouble(), e.values[1].toDouble(), e.values[2].toDouble()))
                    }

                    override fun onAccuracyChanged(sensor: Sensor?, precisao: Int) {}
                }
                sensores.registerListener(ouvinte, acelerometro, SensorManager.SENSOR_DELAY_GAME)
            }

            override fun onCancel(argumentos: Any?) {
                ouvinte?.let { sensores.unregisterListener(it) }
                ouvinte = null
            }
        })
        // Sem internet não é culpa da Ufac (issue #51): as telas trocam a frase de falha. Só pergunta ao Android
        // se há rede; nada é enviado para testar.
        EventChannel(mensageiro, "maisufac/rede").setStreamHandler(object : EventChannel.StreamHandler {
            private val conexoes = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            private var aviso: ConnectivityManager.NetworkCallback? = null

            private fun temInternet(): Boolean {
                val rede = conexoes.activeNetwork ?: return false
                return conexoes.getNetworkCapabilities(rede)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
            }

            override fun onListen(argumentos: Any?, saida: EventChannel.EventSink) {
                saida.success(temInternet())
                val principal = android.os.Handler(mainLooper)
                aviso = object : ConnectivityManager.NetworkCallback() {
                    override fun onAvailable(rede: Network) { principal.post { saida.success(true) } }
                    override fun onLost(rede: Network) { principal.post { saida.success(temInternet()) } }
                }
                conexoes.registerDefaultNetworkCallback(aviso!!)
            }

            override fun onCancel(argumentos: Any?) {
                aviso?.let { conexoes.unregisterNetworkCallback(it) }
                aviso = null
            }
        })
        // Atualização (segurança): o APK baixado precisa ser este app, com a mesma assinatura.
        MethodChannel(mensageiro, "maisufac/atualizacao").setMethodCallHandler { chamada, resultado ->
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
