package io.github.ufacnobolso.ufac_no_bolso

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Typeface
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.StyleSpan
import android.widget.RemoteViews
import es.antonborri.home_widget.HomeWidgetProvider
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

/**
 * Widget "Aulas de hoje" (issue #15). Só lê o que o app gravou (lib/data/widget_horarios.dart):
 * aulas já separadas por dia, com feriados e validade resolvidos no app. Sem rede, sem matrícula, sem QR.
 */
class WidgetHorarios : HomeWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
        widgetData: SharedPreferences,
    ) {
        val (titulo, corpo) = conteudo(widgetData.getString("horarios_widget", null))
        val abrir = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
            PendingIntent.getActivity(
                context, 0, it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }
        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_horarios)
            views.setTextViewText(R.id.widget_titulo, titulo)
            views.setTextViewText(R.id.widget_corpo, corpo)
            if (abrir != null) views.setOnClickPendingIntent(R.id.widget_raiz, abrir)
            appWidgetManager.updateAppWidget(id, views)
        }
    }

    private fun conteudo(json: String?): Pair<CharSequence, CharSequence> {
        val padrao = "Aulas de hoje"
        if (json == null) return padrao to "Ainda não li seus horários. Abra o UFAC+ e entre no Portal."
        return try {
            val dados = JSONObject(json)
            if (!dados.optBoolean("lido")) {
                return padrao to "Ainda não li seus horários. Abra o UFAC+ e entre no Portal."
            }
            val hoje = Calendar.getInstance()
            val chave = String.format(
                Locale.ROOT, "%04d-%02d-%02d",
                hoje.get(Calendar.YEAR), hoje.get(Calendar.MONTH) + 1, hoje.get(Calendar.DAY_OF_MONTH),
            )
            val dia = dados.optJSONObject("dias")?.optJSONObject(chave)
                ?: return padrao to "Abra o UFAC+ para atualizar os horários."
            val titulo = "Hoje · ${dia.optString("titulo")}"
            val feriado = dia.optString("feriado", "")
            if (feriado.isNotEmpty()) return titulo to "Feriado · $feriado. Sem aulas."
            val aulas = dia.optJSONArray("aulas")
            if (aulas == null || aulas.length() == 0) return titulo to "Sem aula hoje."
            val corpo = SpannableStringBuilder()
            for (i in 0 until aulas.length()) {
                val a = aulas.getJSONObject(i)
                if (i > 0) corpo.append("\n")
                val inicio = corpo.length
                corpo.append(a.optString("h"))
                corpo.setSpan(StyleSpan(Typeface.BOLD), inicio, corpo.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                corpo.append("  ").append(a.optString("d"))
            }
            titulo to corpo
        } catch (e: Exception) {
            padrao to "Abra o UFAC+ para atualizar os horários."
        }
    }
}
