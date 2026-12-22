package io.github.ufacnobolso.ufac_no_bolso

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.view.WindowManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.EventChannel
import io.flutter.plugin.common.MethodChannel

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
    }
}
