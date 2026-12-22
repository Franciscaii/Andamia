package cl.andamia.app;

import android.app.PendingIntent;
import android.app.AlarmManager;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Widget "Semana" del celular, como la vista Día de la app: arriba el mes con flechas para
 * cambiar de semana, los filtros Tareas / Eventos / Hábitos / Todos y el "+"; luego la tira de 7 días
 * (con un punto en los días con tareas pendientes); abajo, los eventos y las tarjetas
 * "Tareas hoy" y "Completadas" del día elegido. Parte en hoy y vuelve a hoy al día siguiente.
 */
public class WidgetSemana extends AppWidgetProvider {
    private static final String ACCION = "cl.andamia.app.WIDGET_SEMANA";
    private static final String CAMBIO_DIA = "cl.andamia.app.WIDGET_SEMANA_CAMBIO_DIA";
    private static final String EXTRA_DIA = "cl.andamia.app.DIA";
    private static final String EXTRA_FILTRO = "cl.andamia.app.FILTRO";
    private static final int[] DIAS = {
        R.id.semana_dia_0, R.id.semana_dia_1, R.id.semana_dia_2, R.id.semana_dia_3,
        R.id.semana_dia_4, R.id.semana_dia_5, R.id.semana_dia_6,
    };
    private static final int[] NOMBRES = {
        R.id.semana_nom_0, R.id.semana_nom_1, R.id.semana_nom_2, R.id.semana_nom_3,
        R.id.semana_nom_4, R.id.semana_nom_5, R.id.semana_nom_6,
    };
    private static final int[] NUMEROS = {
        R.id.semana_num_0, R.id.semana_num_1, R.id.semana_num_2, R.id.semana_num_3,
        R.id.semana_num_4, R.id.semana_num_5, R.id.semana_num_6,
    };
    private static final int[] PUNTOS = {
        R.id.semana_punto_0, R.id.semana_punto_1, R.id.semana_punto_2, R.id.semana_punto_3,
        R.id.semana_punto_4, R.id.semana_punto_5, R.id.semana_punto_6,
    };

    private static boolean tienePendientes(JSONObject dia, Set<String> completadas) {
        JSONArray ids = dia.optJSONArray("pendientesDelDia");
        if (ids != null) {
            for (int i = 0; i < ids.length(); i++) {
                if (!completadas.contains(ids.optString(i))) return true;
            }
            return false;
        }
        // Los datos guardados antes de la actualización aún no tienen la lista de IDs.
        JSONArray tareas = dia.optJSONArray("tareas");
        String fecha = dia.optString("fecha");
        for (int i = 0; tareas != null && i < tareas.length(); i++) {
            JSONObject tarea = tareas.optJSONObject(i);
            if (tarea != null && fecha.equals(tarea.optString("vence"))
                    && !tarea.optBoolean("hecha") && !completadas.contains(tarea.optString("id"))) return true;
        }
        return false;
    }
    private static final String[] FILTROS = { "tareas", "eventos", "habitos", "todos" };
    private static final int[] BOTONES_FILTRO = { R.id.semana_f_tareas, R.id.semana_f_eventos, R.id.semana_f_habitos, R.id.semana_f_todos };

    @Override
    public void onUpdate(Context contexto, AppWidgetManager gestor, int[] ids) {
        for (int id : ids) dibujar(contexto, gestor, id);
        gestor.notifyAppWidgetViewDataChanged(ids, R.id.semana_lista);
        programarCambioDeDia(contexto);
        JSONObject datos = Widgets.datos(contexto);
        if (datos != null && !hoy().equals(datos.optString("fecha"))) SincronizacionWidget.programar(contexto);
    }

    private static void programarCambioDeDia(Context contexto) {
        AlarmManager alarmas = contexto.getSystemService(AlarmManager.class);
        Intent cambio = new Intent(contexto, WidgetSemana.class).setAction(CAMBIO_DIA);
        PendingIntent aviso = PendingIntent.getBroadcast(contexto, 160, cambio, PendingIntent.FLAG_IMMUTABLE);
        alarmas.cancel(aviso);
        AppWidgetManager gestor = AppWidgetManager.getInstance(contexto);
        if (gestor.getAppWidgetIds(new ComponentName(contexto, WidgetSemana.class)).length == 0) return;
        Calendar medianoche = Calendar.getInstance();
        medianoche.add(Calendar.DAY_OF_MONTH, 1);
        medianoche.set(Calendar.HOUR_OF_DAY, 0);
        medianoche.set(Calendar.MINUTE, 0);
        medianoche.set(Calendar.SECOND, 0);
        medianoche.set(Calendar.MILLISECOND, 0);
        alarmas.setAndAllowWhileIdle(AlarmManager.RTC, medianoche.getTimeInMillis(), aviso);
    }

    @Override
    public void onDisabled(Context contexto) {
        programarCambioDeDia(contexto);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context contexto, AppWidgetManager gestor, int id, Bundle opciones) {
        dibujar(contexto, gestor, id);
    }

    @Override
    public void onReceive(Context contexto, Intent intent) {
        String accion = intent.getAction();
        if (CAMBIO_DIA.equals(accion) || Intent.ACTION_DATE_CHANGED.equals(accion)
                || Intent.ACTION_TIME_CHANGED.equals(accion) || Intent.ACTION_TIMEZONE_CHANGED.equals(accion)
                || Intent.ACTION_BOOT_COMPLETED.equals(accion) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(accion)) {
            redibujarTodos(contexto);
            programarCambioDeDia(contexto);
            SincronizacionWidget.programar(contexto);
            return;
        }
        if (ACCION.equals(intent.getAction())) {
            int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return;
            String dia = intent.getStringExtra(EXTRA_DIA);
            String filtro = intent.getStringExtra(EXTRA_FILTRO);
            if (dia != null) DatosWidget.elegirDia(contexto, id, dia + "|" + hoy());
            if (filtro != null) DatosWidget.alternarFiltro(contexto, id, filtro);
            AppWidgetManager gestor = AppWidgetManager.getInstance(contexto);
            dibujar(contexto, gestor, id);
            gestor.notifyAppWidgetViewDataChanged(new int[] { id }, R.id.semana_lista);
            return;
        }
        super.onReceive(contexto, intent);
    }

    static void redibujarTodos(Context contexto) {
        AppWidgetManager gestor = AppWidgetManager.getInstance(contexto);
        int[] ids = gestor.getAppWidgetIds(new ComponentName(contexto, WidgetSemana.class));
        for (int id : ids) dibujar(contexto, gestor, id);
        gestor.notifyAppWidgetViewDataChanged(ids, R.id.semana_lista);
    }

    private static String hoy() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    /** Los días que mandó la app (de la semana pasada a 4 semanas más), o null si aún no manda nada. */
    private static JSONArray dias(JSONObject datos) {
        return datos == null ? null : datos.optJSONArray("semanaDias");
    }

    /** Posición del día elegido hoy o del día actual, si está en los datos. */
    private static int posicionElegida(Context contexto, int idWidget, JSONArray dias) {
        String hoy = hoy();
        // Se guarda "día elegido|día en que se eligió": al día siguiente vuelve solo a hoy.
        String[] guardado = DatosWidget.diaElegido(contexto, idWidget).split("\\|");
        String elegido = guardado.length == 2 && hoy.equals(guardado[1]) ? guardado[0] : "";
        int deHoy = -1;
        for (int i = 0; i < dias.length(); i++) {
            JSONObject d = dias.optJSONObject(i);
            if (d == null) continue;
            String fecha = d.optString("fecha");
            if (!elegido.isEmpty() && elegido.equals(fecha)) return i;
            if (hoy.equals(fecha)) deHoy = i;
        }
        return deHoy;
    }

    /** El día que muestra la lista de este widget (lo usa FabricaListaHoy). */
    static JSONObject dia(Context contexto, int idWidget, JSONObject datos) {
        JSONArray dias = dias(datos);
        if (dias == null || dias.length() == 0) return null;
        return dias.optJSONObject(posicionElegida(contexto, idWidget, dias));
    }

    private static PendingIntent accion(Context contexto, int idWidget, String clave, String valor, int codigo) {
        Intent intent = new Intent(contexto, WidgetSemana.class);
        intent.setAction(ACCION);
        intent.setData(Uri.parse("andamia://semana/" + idWidget + "/" + clave + "/" + valor));
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, idWidget);
        intent.putExtra("dia".equals(clave) ? EXTRA_DIA : EXTRA_FILTRO, valor);
        return PendingIntent.getBroadcast(contexto, idWidget * 100 + codigo, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String mayuscula(String s) {
        return s.isEmpty() ? s : s.substring(0, 1).toUpperCase(Locale.ROOT) + s.substring(1);
    }

    static void dibujar(Context contexto, AppWidgetManager gestor, int idWidget) {
        TemaWidget.usar(contexto, idWidget);
        RemoteViews vista = new RemoteViews(contexto.getPackageName(), R.layout.widget_semana);
        Tr.iniciar(contexto);
        Tr.texto(vista, R.id.semana_f_tareas, "Tareas");
        Tr.texto(vista, R.id.semana_f_eventos, "Eventos");
        Tr.texto(vista, R.id.semana_f_habitos, "Hábitos");
        Tr.texto(vista, R.id.semana_f_todos, "Todos");
        Tr.texto(vista, R.id.semana_vacio, "Nada este día.\nToca aquí para abrir Andamia.");
        TemaWidget.letraEncabezado(vista, R.id.semana_mes, 15);
        TemaWidget.letraEncabezado(vista, R.id.semana_f_tareas, 12);
        TemaWidget.letraEncabezado(vista, R.id.semana_f_eventos, 12);
        TemaWidget.letraEncabezado(vista, R.id.semana_f_habitos, 12);
        TemaWidget.letraEncabezado(vista, R.id.semana_f_todos, 12);
        TemaWidget.letra(vista, R.id.semana_vacio, 14);
        int[] nombres = { R.id.semana_nom_0, R.id.semana_nom_1, R.id.semana_nom_2, R.id.semana_nom_3, R.id.semana_nom_4, R.id.semana_nom_5, R.id.semana_nom_6 };
        int[] numeros = { R.id.semana_num_0, R.id.semana_num_1, R.id.semana_num_2, R.id.semana_num_3, R.id.semana_num_4, R.id.semana_num_5, R.id.semana_num_6 };
        for (int i = 0; i < 7; i++) {
            TemaWidget.letra(vista, nombres[i], 12);
            TemaWidget.letra(vista, numeros[i], 14);
        }
        int texto = FabricaListaHoy.color(contexto, R.color.widget_texto);
        int tenue = FabricaListaHoy.color(contexto, R.color.widget_texto_tenue);
        int acento = FabricaListaHoy.color(contexto, R.color.widget_acento);
        int sobreAcento = FabricaListaHoy.color(contexto, R.color.widget_boton_texto);
        int suave = FabricaListaHoy.color(contexto, R.color.widget_evento_suave);
        java.util.List<String> filtros = DatosWidget.filtros(contexto, idWidget);
        String direccion = "andamia://hoy";

        // Mes y flechas.
        vista.setTextColor(R.id.semana_mes, texto);
        vista.setInt(R.id.semana_atras, "setColorFilter", texto);
        vista.setInt(R.id.semana_adelante, "setColorFilter", texto);
        int controles = FabricaListaHoy.mezcla(texto, 12, FabricaListaHoy.color(contexto, R.color.widget_fondo));
        TemaWidget.tenirFondo(vista, R.id.semana_periodo, suave);
        TemaWidget.tenirFondo(vista, R.id.semana_atras, controles);
        TemaWidget.tenirFondo(vista, R.id.semana_adelante, controles);

        TemaWidget.tenirFondo(vista, R.id.semana_tira, suave);

        // Filtros: el elegido con el acento del tema.
        TemaWidget.tenirFondo(vista, R.id.semana_filtros, suave);
        for (int i = 0; i < FILTROS.length; i++) {
            boolean elegido = filtros.contains(FILTROS[i]);
            vista.setInt(BOTONES_FILTRO[i], "setBackgroundResource", R.drawable.widget_filtro_elegido);
            TemaWidget.tenirFondo(vista, BOTONES_FILTRO[i], elegido ? acento : controles);
            vista.setTextColor(BOTONES_FILTRO[i], elegido ? sobreAcento : texto);
            vista.setOnClickPendingIntent(BOTONES_FILTRO[i], accion(contexto, idWidget, "filtro", FILTROS[i], 10 + i));
        }

        JSONArray dias = dias(Widgets.datos(contexto));
        int elegida = dias == null ? -1 : posicionElegida(contexto, idWidget, dias);
        if (elegida >= 0) {
            int inicio = elegida - elegida % 7;
            String hoy = hoy();
            Set<String> completadas = DatosWidget.leerCompletadas(contexto);
            for (int i = 0; i < DIAS.length; i++) {
                JSONObject d = dias.optJSONObject(inicio + i);
                if (d == null) {
                    vista.setViewVisibility(DIAS[i], View.INVISIBLE);
                    continue;
                }
                vista.setViewVisibility(DIAS[i], View.VISIBLE);
                String fecha = d.optString("fecha");
                boolean esElegido = inicio + i == elegida;
                boolean esHoy = hoy.equals(fecha);
                String icono = d.optString("iconoClima");
                vista.setTextViewText(NOMBRES[i], d.optString("nombre") + (icono.isEmpty() ? "" : "\n" + icono));
                vista.setTextColor(NOMBRES[i], esElegido ? sobreAcento : esHoy ? acento : tenue);
                vista.setTextViewText(NUMEROS[i], String.valueOf(d.optInt("numero")));
                vista.setInt(DIAS[i], "setBackgroundResource", esElegido ? R.drawable.widget_filtro_elegido
                        : esHoy ? R.drawable.widget_semana_hoy_contorno : R.drawable.widget_nada);
                if (esElegido || esHoy) TemaWidget.tenirFondo(vista, DIAS[i], acento);
                vista.setTextColor(NUMEROS[i], esElegido ? sobreAcento : esHoy ? acento : texto);
                vista.setViewVisibility(PUNTOS[i], tienePendientes(d, completadas) ? View.VISIBLE : View.INVISIBLE);
                vista.setInt(PUNTOS[i], "setColorFilter", esElegido ? sobreAcento : acento);
                vista.setOnClickPendingIntent(DIAS[i], accion(contexto, idWidget, "dia", fecha, i));
            }
            JSONObject dia = dias.optJSONObject(elegida);
            if (dia != null) {
                vista.setTextViewText(R.id.semana_mes, mayuscula(dia.optString("mes").split(" ")[0]));
                direccion = "andamia://dia/" + dia.optString("fecha");
            }
            // Flechas: mismo día de la semana anterior o siguiente, si la app la mandó.
            JSONObject antes = elegida >= 7 ? dias.optJSONObject(elegida - 7) : null;
            JSONObject despues = elegida + 7 < dias.length() ? dias.optJSONObject(elegida + 7) : null;
            vista.setViewVisibility(R.id.semana_atras, antes == null ? View.INVISIBLE : View.VISIBLE);
            vista.setViewVisibility(R.id.semana_adelante, despues == null ? View.INVISIBLE : View.VISIBLE);
            if (antes != null) vista.setOnClickPendingIntent(R.id.semana_atras, accion(contexto, idWidget, "dia", antes.optString("fecha"), 20));
            if (despues != null) vista.setOnClickPendingIntent(R.id.semana_adelante, accion(contexto, idWidget, "dia", despues.optString("fecha"), 21));
        } else {
            for (int id : DIAS) vista.setViewVisibility(id, View.INVISIBLE);
            vista.setTextViewText(R.id.semana_mes, Tr.t(contexto, "Abre Andamia"));
            vista.setViewVisibility(R.id.semana_atras, View.INVISIBLE);
            vista.setViewVisibility(R.id.semana_adelante, View.INVISIBLE);
        }

        // La lista del día elegido se llena desde ServicioListaHoy.
        Intent servicio = new Intent(contexto, ServicioListaHoy.class);
        servicio.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, idWidget);
        servicio.putExtra(ServicioListaHoy.EXTRA_SEMANA, true);
        servicio.setData(Uri.parse(servicio.toUri(Intent.URI_INTENT_SCHEME)));
        vista.setRemoteAdapter(R.id.semana_lista, servicio);
        vista.setEmptyView(R.id.semana_lista, R.id.semana_vacio);

        // Cada fila completa la plantilla con su acción (marcar o abrir).
        Intent plantilla = new Intent(contexto, AccionWidgetActivity.class);
        plantilla.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        int banderas = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        vista.setPendingIntentTemplate(R.id.semana_lista, PendingIntent.getActivity(contexto, 20, plantilla, banderas));

        vista.setOnClickPendingIntent(R.id.semana_mes, Widgets.abrirApp(contexto, direccion, 21));
        vista.setOnClickPendingIntent(R.id.semana_vacio, Widgets.abrirApp(contexto, direccion, 21));
        vista.setOnClickPendingIntent(R.id.semana_nueva, TareaRapida.abrir(contexto, idWidget, "semana"));
        vista.setTextColor(R.id.semana_nueva, sobreAcento);
        TemaWidget.tenirFondo(vista, R.id.semana_nueva, acento);
        vista.setTextColor(R.id.semana_vacio, tenue);
        TemaWidget.fondo(contexto, gestor, idWidget, vista);
        gestor.updateAppWidget(idWidget, vista);
    }
}
