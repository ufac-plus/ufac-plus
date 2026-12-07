package io.github.ufacnobolso.ufac_no_bolso

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Typeface
import android.os.Bundle
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.StyleSpan
import android.view.View
import android.widget.RemoteViews
import es.antonborri.home_widget.HomeWidgetPlugin
import es.antonborri.home_widget.HomeWidgetProvider
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

/**
 * Widget "MaisUfac hoje" (issue #15). Só lê o que o app gravou (lib/data/widget_horarios.dart), já separado
 * por dia; aqui só se escolhe pela hora a próxima aula e a próxima refeição. Sem rede, sem matrícula, sem
 * QR e sem saldo.
 */
class WidgetHorarios : HomeWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
        widgetData: SharedPreferences,
    ) {
        val abrir = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
            PendingIntent.getActivity(
                context, 0, it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }
        for (id in appWidgetIds) {
            // Em pé, a altura real é a "máxima" informada pelo Android. Sem informação, assume o tamanho grande.
            val altura = appWidgetManager.getAppWidgetOptions(id)
                .getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0).takeIf { it > 0 } ?: 300
            val views = RemoteViews(context.packageName, R.layout.widget_horarios)
            desenhar(views, widgetData.getString("horarios_widget", null), altura)
            if (abrir != null) views.setOnClickPendingIntent(R.id.widget_raiz, abrir)
            appWidgetManager.updateAppWidget(id, views)
        }
    }

    /** A pessoa mudou o tamanho: redesenha para caber. */
    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, opcoes: Bundle) {
        super.onAppWidgetOptionsChanged(context, manager, id, opcoes)
        onUpdate(context, manager, intArrayOf(id), HomeWidgetPlugin.getData(context))
    }

    private fun chave(c: Calendar) = String.format(
        Locale.ROOT, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH),
    )

    private fun desenhar(v: RemoteViews, json: String?, altura: Int) {
        try {
            val dados = json?.let { JSONObject(it) }
            if (dados == null || !dados.optBoolean("lido")) {
                return aviso(v, "Ainda não li seus horários", "Abra o MaisUfac e entre no Portal.")
            }
            val agora = Calendar.getInstance()
            val minutos = agora.get(Calendar.HOUR_OF_DAY) * 60 + agora.get(Calendar.MINUTE)
            val dias = dados.getJSONObject("dias")
            val hoje = dias.optJSONObject(chave(agora)) ?: return aviso(v, "Dados antigos", "Abra o MaisUfac para atualizar.")
            v.setTextViewText(R.id.widget_titulo, hoje.optString("titulo"))
            val resto = destaque(v, hoje, minutos)

            val cabeResto = altura >= 220 && resto.isNotEmpty()
            v.setViewVisibility(R.id.widget_resto, if (cabeResto) View.VISIBLE else View.GONE)
            if (cabeResto) v.setTextViewText(R.id.widget_resto, linhas(resto.take(if (altura >= 300) 3 else 2)))

            val cabeRefeicao = altura >= 160
            v.setViewVisibility(R.id.widget_refeicao, if (cabeRefeicao) View.VISIBLE else View.GONE)
            if (cabeRefeicao) {
                val amanha = (agora.clone() as Calendar).apply { add(Calendar.DAY_OF_MONTH, 1) }
                refeicao(v, dados, hoje, dias.optJSONObject(chave(amanha)), minutos)
            }
            avisos(v, hoje, if (altura >= 280) 3 else if (altura >= 250) 1 else 0)
        } catch (e: Exception) {
            aviso(v, "Não consegui ler os dados", "Abra o MaisUfac para atualizar.")
        }
    }

    /** Estados sem dados: só o cartão, com a explicação. */
    private fun aviso(v: RemoteViews, titulo: String, texto: String) {
        v.setTextViewText(R.id.widget_titulo, "MaisUfac")
        v.setViewVisibility(R.id.widget_chip, View.GONE)
        v.setTextViewText(R.id.widget_destaque_titulo, titulo)
        v.setTextViewText(R.id.widget_destaque_texto, texto)
        for (id in listOf(R.id.widget_resto, R.id.widget_refeicao, R.id.widget_avisos)) v.setViewVisibility(id, View.GONE)
    }

    /** Aula em andamento ou a próxima. Devolve as aulas que vêm depois dela. */
    private fun destaque(v: RemoteViews, dia: JSONObject, minutos: Int): List<JSONObject> {
        val aulas = dia.optJSONArray("aulas")
        val faltam = (0 until (aulas?.length() ?: 0)).map { aulas!!.getJSONObject(it) }.filter { it.getInt("fim") > minutos }
        val primeira = faltam.firstOrNull()
        if (primeira == null) {
            val motivo = dia.optString("semAula", "")
            v.setViewVisibility(R.id.widget_chip, if (motivo.isEmpty()) View.GONE else View.VISIBLE)
            v.setTextViewText(R.id.widget_chip, motivo)
            val encerrou = (aulas?.length() ?: 0) > 0
            v.setTextViewText(R.id.widget_destaque_titulo, if (encerrou) "Aulas de hoje encerradas" else "Sem aula hoje")
            v.setTextViewText(R.id.widget_destaque_texto, dia.optString("volta", "Aproveite o dia."))
            return emptyList()
        }
        val agora = primeira.getInt("ini") <= minutos
        v.setViewVisibility(R.id.widget_chip, View.VISIBLE)
        v.setTextViewText(R.id.widget_chip, if (agora) "Aula agora" else "Próxima aula · ${primeira.getString("h")}")
        v.setTextViewText(R.id.widget_destaque_titulo, primeira.getString("d"))
        v.setTextViewText(R.id.widget_destaque_texto, "até ${primeira.getString("ate")}")
        return faltam.drop(1)
    }

    private fun linhas(aulas: List<JSONObject>): CharSequence {
        val texto = SpannableStringBuilder()
        aulas.forEachIndexed { i, a ->
            if (i > 0) texto.append("\n")
            val inicio = texto.length
            texto.append(a.getString("h"))
            texto.setSpan(StyleSpan(Typeface.BOLD), inicio, texto.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            texto.append("   ").append(a.getString("d"))
        }
        return texto
    }

    private fun refeicao(v: RemoteViews, dados: JSONObject, hoje: JSONObject, amanha: JSONObject?, minutos: Int) {
        val lista = dados.getJSONArray("refeicoes")
        val proxima = (0 until lista.length()).map { lista.getJSONObject(it) }.firstOrNull { it.getInt("fim") > minutos }
        val r = proxima ?: lista.getJSONObject(0)
        val dia = if (proxima != null) hoje else amanha
        val quando = if (proxima != null) "" else " amanhã"
        v.setTextViewText(R.id.widget_refeicao_titulo, "${r.getString("n")}$quando · ${r.getString("h")}")
        val cardapio = dia?.optJSONObject("cardapio")?.optString(r.getString("k"), "").orEmpty()
        // O app não afirma que o RU fecha: em dia sem aula só pede para conferir.
        val semAula = dia?.optString("semAula", "").orEmpty().isNotEmpty()
        v.setTextViewText(
            R.id.widget_refeicao_texto,
            cardapio.ifEmpty { if (semAula) "Confira o funcionamento do RU" else "Cardápio ainda não saiu" },
        )
    }

    private fun avisos(v: RemoteViews, dia: JSONObject, cabem: Int) {
        val lista = dia.optJSONArray("avisos")
        val n = minOf(cabem, lista?.length() ?: 0)
        v.setViewVisibility(R.id.widget_avisos, if (n > 0) View.VISIBLE else View.GONE)
        val ids = listOf(
            listOf(R.id.widget_aviso1, R.id.widget_aviso1_icone, R.id.widget_aviso1_texto, R.id.widget_aviso1_quando, R.id.widget_aviso1_urgente),
            listOf(R.id.widget_aviso2, R.id.widget_aviso2_icone, R.id.widget_aviso2_texto, R.id.widget_aviso2_quando, R.id.widget_aviso2_urgente),
            listOf(R.id.widget_aviso3, R.id.widget_aviso3_icone, R.id.widget_aviso3_texto, R.id.widget_aviso3_quando, R.id.widget_aviso3_urgente),
        )
        ids.forEachIndexed { i, (linha, icone, texto, quando, urgente) ->
            v.setViewVisibility(linha, if (i < n) View.VISIBLE else View.GONE)
            if (i >= n) return@forEachIndexed
            val a = lista!!.getJSONObject(i)
            v.setImageViewResource(
                icone,
                when (a.optString("i")) {
                    "livro" -> R.drawable.ic_widget_livro
                    "atividade" -> R.drawable.ic_widget_atividade
                    else -> R.drawable.ic_widget_calendario
                },
            )
            v.setTextViewText(texto, a.optString("t"))
            val forte = a.optBoolean("forte")
            v.setViewVisibility(quando, if (forte) View.GONE else View.VISIBLE)
            v.setViewVisibility(urgente, if (forte) View.VISIBLE else View.GONE)
            v.setTextViewText(if (forte) urgente else quando, a.optString("v"))
        }
    }
}
