package io.github.ufacnobolso.ufac_no_bolso

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import es.antonborri.home_widget.HomeWidgetPlugin
import es.antonborri.home_widget.HomeWidgetProvider
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

/**
 * Widget "MaisUfac hoje" (issue #15). Só lê o que o app gravou (lib/data/widget_horarios.dart), já separado
 * por dia; aqui só se escolhe pela hora a próxima refeição e a próxima aula. Sem rede, sem matrícula, sem
 * QR e sem saldo.
 *
 * Ordem decidida por Arthur (09/12/2026): a refeição com os alimentos em destaque azul, a próxima aula com
 * o local digitado pela pessoa, e os avisos de livro e atividade.
 */
class WidgetHorarios : HomeWidgetProvider() {
    private enum class Tamanho { PEQUENO, MEDIO, GRANDE }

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
            // Em pé, a largura real é a "mínima" e a altura a "máxima" informadas pelo Android. Sem informação,
            // assume o tamanho grande.
            val opcoes = appWidgetManager.getAppWidgetOptions(id)
            val largura = opcoes.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0).takeIf { it > 0 } ?: 300
            val altura = opcoes.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0).takeIf { it > 0 } ?: 300
            val tamanho = when {
                largura < 200 -> Tamanho.PEQUENO
                altura < 220 -> Tamanho.MEDIO
                else -> Tamanho.GRANDE
            }
            val layout = if (tamanho == Tamanho.GRANDE) R.layout.widget_horarios else R.layout.widget_horarios_medio
            val views = RemoteViews(context.packageName, layout)
            desenhar(context, views, widgetData.getString("horarios_widget", null), tamanho, altura)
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

    private fun desenhar(context: Context, v: RemoteViews, json: String?, tamanho: Tamanho, altura: Int) {
        try {
            val dados = json?.let { JSONObject(it) }
            if (dados == null || !dados.optBoolean("lido")) {
                return aviso(v, "Ainda não li seus horários", "Abra o MaisUfac e entre no Portal.")
            }
            val agora = Calendar.getInstance()
            val minutos = agora.get(Calendar.HOUR_OF_DAY) * 60 + agora.get(Calendar.MINUTE)
            val dias = dados.getJSONObject("dias")
            val hoje = dias.optJSONObject(chave(agora)) ?: return aviso(v, "Dados antigos", "Abra o MaisUfac para atualizar.")
            val amanha = (agora.clone() as Calendar).apply { add(Calendar.DAY_OF_MONTH, 1) }

            v.setTextViewText(R.id.widget_titulo, hoje.optString("titulo"))
            refeicao(v, dados, hoje, dias.optJSONObject(chave(amanha)), minutos)

            v.setViewVisibility(R.id.widget_aula, if (tamanho == Tamanho.PEQUENO) View.GONE else View.VISIBLE)
            if (tamanho != Tamanho.PEQUENO) aula(v, hoje, minutos)

            val cabem = if (tamanho != Tamanho.GRANDE) 0 else when {
                altura >= 340 -> 3
                altura >= 300 -> 2
                altura >= 260 -> 1
                else -> 0
            }
            avisos(context, v, hoje, cabem)
        } catch (e: Exception) {
            aviso(v, "Não consegui ler os dados", "Abra o MaisUfac para atualizar.")
        }
    }

    /** Estados sem dados: só o cartão azul, com a explicação. */
    private fun aviso(v: RemoteViews, titulo: String, texto: String) {
        v.setTextViewText(R.id.widget_titulo, "MaisUfac")
        v.setTextViewText(R.id.widget_ref_titulo, titulo)
        v.setViewVisibility(R.id.widget_ref_horario, View.GONE)
        v.setTextViewText(R.id.widget_ref_itens, texto)
        for (id in listOf(R.id.widget_aula, R.id.widget_avisos)) v.setViewVisibility(id, View.GONE)
    }

    /** Próxima refeição (a de agora ou a seguinte; depois do jantar, o café de amanhã) com os alimentos. */
    private fun refeicao(v: RemoteViews, dados: JSONObject, hoje: JSONObject, amanha: JSONObject?, minutos: Int) {
        val lista = dados.getJSONArray("refeicoes")
        val proxima = (0 until lista.length()).map { lista.getJSONObject(it) }.firstOrNull { it.getInt("fim") > minutos }
        val r = proxima ?: lista.getJSONObject(0)
        val dia = if (proxima != null) hoje else amanha
        val nome = r.getString("n")
        v.setTextViewText(R.id.widget_ref_titulo, if (proxima != null) nome else "$nome amanhã")
        v.setViewVisibility(R.id.widget_ref_horario, View.VISIBLE)
        v.setTextViewText(R.id.widget_ref_horario, r.getString("h"))
        // O eTICKET publica a refeição como uma frase só; o app separa pelas vírgulas, sem dizer o tipo de
        // cada item. Cardápio de outro dia nunca chega aqui (o app só grava no dia em que leu).
        val cardapio = dia?.optJSONObject("cardapio")?.optString(r.getString("k"), "").orEmpty()
        val itens = cardapio.split(",").map { it.trim() }.filter { it.isNotEmpty() }
            .joinToString(" · ") { it.replaceFirstChar { c -> c.uppercase() } }
        // O app não afirma que o RU fecha: em dia sem aula só pede para conferir.
        val semAula = dia?.optString("semAula", "").orEmpty().isNotEmpty()
        v.setTextViewText(
            R.id.widget_ref_itens,
            itens.ifEmpty {
                if (semAula) "Confira o funcionamento do RU"
                else "O cardápio do ${nome.lowercase(Locale("pt", "BR"))} ainda não saiu"
            },
        )
    }

    /** Aula em andamento ou a próxima de hoje, com o local digitado pela pessoa. */
    private fun aula(v: RemoteViews, dia: JSONObject, minutos: Int) {
        val aulas = dia.optJSONArray("aulas")
        val todas = (0 until (aulas?.length() ?: 0)).map { aulas!!.getJSONObject(it) }
        val primeira = todas.firstOrNull { it.getInt("fim") > minutos }
        if (primeira == null) {
            val motivo = dia.optString("semAula", "")
            v.setTextViewText(R.id.widget_aula_rotulo, "Aulas")
            v.setViewVisibility(R.id.widget_aula_chip, if (motivo.isEmpty()) View.GONE else View.VISIBLE)
            v.setTextViewText(R.id.widget_aula_chip, motivo)
            v.setTextViewText(R.id.widget_aula_titulo, if (todas.isNotEmpty()) "Aulas de hoje encerradas" else "Sem aula hoje")
            v.setTextViewText(R.id.widget_aula_texto, dia.optString("volta", "Aproveite o dia."))
            return
        }
        // O widget só é redesenhado a cada 30 minutos: "em X min" ficaria errado. Por isso o horário de início.
        val agora = primeira.getInt("ini") <= minutos
        v.setTextViewText(R.id.widget_aula_rotulo, if (agora) "Aula agora" else "Próxima aula")
        v.setViewVisibility(R.id.widget_aula_chip, View.VISIBLE)
        v.setTextViewText(R.id.widget_aula_chip, if (agora) "até ${primeira.getString("ate")}" else primeira.getString("h"))
        v.setTextViewText(R.id.widget_aula_titulo, primeira.getString("d"))
        val horario = "${primeira.getString("h")} às ${primeira.getString("ate")}"
        val local = primeira.optString("l", "")
        v.setTextViewText(R.id.widget_aula_texto, if (local.isEmpty()) horario else "$horario · $local")
    }

    /** Avisos em pílulas: livro e atividade primeiro (vêm nessa ordem do app), depois o calendário. */
    private fun avisos(context: Context, v: RemoteViews, dia: JSONObject, cabem: Int) {
        val lista = dia.optJSONArray("avisos")
        val n = minOf(cabem, lista?.length() ?: 0)
        v.setViewVisibility(R.id.widget_avisos, if (n > 0) View.VISIBLE else View.GONE)
        val ids = listOf(
            Triple(R.id.widget_aviso1, R.id.widget_aviso1_icone, R.id.widget_aviso1_texto),
            Triple(R.id.widget_aviso2, R.id.widget_aviso2_icone, R.id.widget_aviso2_texto),
            Triple(R.id.widget_aviso3, R.id.widget_aviso3_icone, R.id.widget_aviso3_texto),
        )
        ids.forEachIndexed { i, (pilula, icone, texto) ->
            v.setViewVisibility(pilula, if (i < n) View.VISIBLE else View.GONE)
            if (i >= n) return@forEachIndexed
            val a = lista!!.getJSONObject(i)
            val atividade = a.optString("i") == "atividade"
            v.setInt(
                pilula, "setBackgroundResource",
                if (atividade) R.drawable.fundo_widget_pilula_azul else R.drawable.fundo_widget_aviso,
            )
            v.setImageViewResource(
                icone,
                when (a.optString("i")) {
                    "livro" -> R.drawable.ic_widget_livro_chip
                    "atividade" -> R.drawable.ic_widget_atividade
                    else -> R.drawable.ic_widget_calendario_chip
                },
            )
            v.setTextColor(texto, context.getColor(if (atividade) R.color.widget_destaque else R.color.widget_no_chip))
            v.setTextViewText(texto, "${a.optString("t")} · ${a.optString("v")}")
        }
    }
}
