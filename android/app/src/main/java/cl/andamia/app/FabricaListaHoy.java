package cl.andamia.app;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.StrikethroughSpan;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Arma las filas del widget a partir de lo que guardó la app, igual que la semana:
 * primero los eventos, luego la barra de progreso del día y después las tareas.
 */
class FabricaListaHoy implements RemoteViewsService.RemoteViewsFactory {
    private static final int TIPO_EVENTO = 0;
    private static final int TIPO_PROGRESO = 1;
    private static final int TIPO_TAREA = 2;
    private static final int TIPO_SECCION = 3;
    private static final int TIPO_ESPACIO = 4;
    private static final int TIPO_HABITO = 5;
    private static final int TIPO_RELLENO = 6;
    private static final int TIPO_DESPLEGABLE = 7;

    /** Lugar de una fila dentro de su tarjeta (solo en el widget Semana). */
    private static final int SIN_TARJETA = 0, ARRIBA = 1, MEDIO = 2, ABAJO = 3, SOLA = 4;

    static final class Fila {
        int tipo;
        String id = "";
        String titulo = "";
        String detalle = "";
        boolean atrasada, flexible;
        boolean hecha;
        boolean puedeSubir;
        boolean puedeBajar;
        int prioridad;
        int dificultad;
        String etiqueta = "";
        String colorEtiqueta = "";
        String color = "";
        /** Hábito: el día (AAAA-MM-DD) y si se puede marcar (hoy o antes). */
        String fecha = "";
        boolean marcable;
        /** Tarjeta a la que pertenece (0 = ninguna) y su lugar en ella. */
        int grupo;
        int tarjeta;
        List<Fila> fichas;
    }

    private final Context contexto;
    private final int idWidget;
    /** Lista del widget "Semana" (día elegido, filtros y tarjetas) en vez del widget "Hoy". */
    private final boolean semana;
    private final List<Fila> filas = new ArrayList<>();
    private int hechas;
    private int total;
    private String temperaturas = "";
    private String fechaDia = "";
    private boolean diaEsHoy = true;

    FabricaListaHoy(Context contexto, int idWidget, boolean semana) {
        this.contexto = contexto;
        this.idWidget = idWidget;
        this.semana = semana;
        Tr.iniciar(contexto);
    }

    private void cargar() {
        TemaWidget.usar(contexto, idWidget);
        filas.clear();
        hechas = 0;
        total = 0;
        String json = DatosWidget.leerTareas(contexto);
        if (json == null) return;
        Set<String> marcadas = DatosWidget.leerCompletadas(contexto);
        try {
            JSONObject datos = new JSONObject(json);
            String hoy = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            boolean deOtroDia = !hoy.equals(datos.optString("fecha"));
            List<String> filtros = semana ? DatosWidget.filtros(contexto, idWidget)
                    : java.util.Collections.singletonList("todos");
            boolean todos = filtros.contains("todos");
            boolean conEventos = todos || filtros.contains("eventos");
            boolean conTareas = todos || filtros.contains("tareas");
            boolean conHabitos = semana && (todos || filtros.contains("habitos"));
            if (semana) {
                // Widget "Semana": solo el día elegido, con sus propios eventos y tareas.
                datos = WidgetSemana.dia(contexto, idWidget, datos);
                if (datos == null) return;
                deOtroDia = false;
                temperaturas = datos.optString("temperaturas");
                if (!temperaturas.isEmpty()) temperaturas = datos.optString("iconoClima") + " " + temperaturas;
            }
            fechaDia = datos.optString("fecha");
            diaEsHoy = hoy.equals(fechaDia);

            JSONArray eventos = datos.optJSONArray("eventos");
            List<Fila> listaEventos = new ArrayList<>();
            // Los eventos de otro día ya pasaron.
            if (eventos != null && !deOtroDia && conEventos) {
                for (int i = 0; i < eventos.length(); i++) {
                    JSONObject e = eventos.getJSONObject(i);
                    Fila f = new Fila();
                    f.tipo = TIPO_EVENTO;
                    f.id = e.optString("id");
                    f.titulo = e.optString("titulo");
                    f.detalle = e.optString("hora");
                    f.color = e.optString("color");
                    listaEventos.add(f);
                }
            }
            if (semana) agregarFichas(listaEventos, TIPO_EVENTO, 4);
            else filas.addAll(listaEventos);

            // Hábitos del día, después de los eventos: cada uno con su píldora para marcarlo.
            JSONArray habitos = conHabitos ? datos.optJSONArray("habitos") : null;
            if (habitos != null) {
                JSONObject marcas = DatosWidget.habitosMarcados(contexto);
                List<Fila> lista = new ArrayList<>();
                for (int i = 0; i < habitos.length(); i++) {
                    JSONObject h = habitos.getJSONObject(i);
                    Fila f = new Fila();
                    f.tipo = TIPO_HABITO;
                    f.id = h.optString("id");
                    if (f.id.isEmpty()) continue;
                    f.titulo = h.optString("nombre");
                    f.color = h.optString("color");
                    f.fecha = fechaDia;
                    f.marcable = !fechaDia.isEmpty() && fechaDia.compareTo(hoy) <= 0;
                    f.hecha = marcas.optBoolean(f.id + "|" + fechaDia, h.optBoolean("hecho"));
                    lista.add(f);
                }
                // En la Semana, con al menos un hábito, los hábitos van en un desplegable (como en la app).
                boolean desplegable = semana && !lista.isEmpty();
                boolean abierto = !desplegable || DatosWidget.habitosAbiertos(contexto, idWidget);
                if (desplegable) {
                    if (!filas.isEmpty()) agregarEspacio();
                    Fila cab = new Fila();
                    cab.tipo = TIPO_DESPLEGABLE;
                    cab.titulo = Tr.t(contexto, "Hábitos");
                    cab.detalle = String.valueOf(lista.size());
                    cab.hecha = abierto;
                    cab.grupo = 3;
                    filas.add(cab);
                }
                if (abierto) agregarFichas(lista, TIPO_HABITO, 3);
            }

            List<Fila> deTareas = new ArrayList<>();
            JSONArray tareas = conTareas ? datos.optJSONArray("tareas") : null;
            if (tareas != null) {
                for (int i = 0; i < tareas.length(); i++) {
                    JSONObject t = tareas.getJSONObject(i);
                    String id = t.optString("id");
                    if (id.isEmpty()) continue;
                    boolean hecha = t.optBoolean("hecha") || marcadas.contains(id);
                    // De un día anterior solo queda lo pendiente, que ya está atrasado.
                    if (deOtroDia && hecha) continue;
                    Fila f = new Fila();
                    f.tipo = TIPO_TAREA;
                    f.id = id;
                    f.titulo = t.optString("titulo");
                    f.detalle = t.optString("detalle");
                    f.hecha = hecha;
                    f.atrasada = !hecha && (t.optBoolean("atrasada") || deOtroDia);
                    f.prioridad = t.optInt("prioridad");
                    f.dificultad = t.optInt("dificultad");
                    f.flexible = t.optBoolean("flexible");
                    f.etiqueta = t.optString("etiqueta");
                    f.colorEtiqueta = t.optString("colorEtiqueta");
                    deTareas.add(f);
                    total++;
                    if (hecha) hechas++;
                }
            }

            boolean hayEventos = !filas.isEmpty();
            if (total > 0) {
                // En la Semana: un espacio después de los eventos y la tarjeta "Tareas hoy".
                if (semana && hayEventos) agregarEspacio();
                Fila progreso = new Fila();
                progreso.tipo = TIPO_PROGRESO;
                progreso.grupo = 1;
                filas.add(progreso);
            }
            // Las completadas se muestran debajo de las pendientes, con un separador.
            boolean conSeccion = false;
            Fila pendienteAnterior = null;
            for (Fila f : deTareas) if (!f.hecha) {
                f.puedeSubir = pendienteAnterior != null;
                if (pendienteAnterior != null) pendienteAnterior.puedeBajar = true;
                pendienteAnterior = f;
                f.grupo = 1;
                filas.add(f);
            }
            for (Fila f : deTareas) {
                if (!f.hecha) continue;
                if (!conSeccion) {
                    Fila seccion = new Fila();
                    seccion.tipo = TIPO_SECCION;
                    seccion.grupo = semana ? 1 : 2;
                    filas.add(seccion);
                    conSeccion = true;
                }
                f.grupo = semana ? 1 : 2;
                filas.add(f);
            }
            if (semana) {
                ubicarEnTarjetas();
                // Relleno final: el espacio vacío bajo las tarjetas también abre Andamia.
                if (!filas.isEmpty()) {
                    Fila relleno = new Fila();
                    relleno.tipo = TIPO_RELLENO;
                    filas.add(relleno);
                }
            }
        } catch (Exception e) {
            filas.clear();
            hechas = 0;
            total = 0;
        }
    }

    private void agregarFichas(List<Fila> fichas, int tipo, int grupo) {
        for (int i = 0; i < fichas.size(); i += 4) {
            Fila fila = new Fila();
            fila.tipo = tipo;
            fila.grupo = grupo;
            fila.fichas = fichas.subList(i, Math.min(i + 4, fichas.size()));
            filas.add(fila);
        }
    }

    private void agregarEspacio() {
        Fila espacio = new Fila();
        espacio.tipo = TIPO_ESPACIO;
        filas.add(espacio);
    }

    /** Marca cada fila como primera, del medio, última o única de su tarjeta. */
    private void ubicarEnTarjetas() {
        for (int i = 0; i < filas.size(); i++) {
            Fila f = filas.get(i);
            if (f.grupo == 0) continue;
            boolean primera = i == 0 || filas.get(i - 1).grupo != f.grupo;
            boolean ultima = i == filas.size() - 1 || filas.get(i + 1).grupo != f.grupo;
            f.tarjeta = primera && ultima ? SOLA : primera ? ARRIBA : ultima ? ABAJO : MEDIO;
        }
    }

    /** Pone el fondo de tarjeta que le toca a la fila, con el color suave del tema. */
    private void enTarjeta(RemoteViews vista, int raiz, Fila f) {
        if (f.tarjeta == SIN_TARJETA) return;
        int fondo = f.tarjeta == ARRIBA ? R.drawable.widget_tarjeta_arriba
                : f.tarjeta == ABAJO ? R.drawable.widget_tarjeta_abajo
                : f.tarjeta == SOLA ? R.drawable.widget_tarjeta_sola
                : R.drawable.widget_tarjeta_medio;
        vista.setInt(raiz, "setBackgroundResource", fondo);
        TemaWidget.tenirFondo(vista, raiz, color(contexto, R.color.widget_evento_suave));
    }

    @Override public void onCreate() { cargar(); }
    @Override public void onDataSetChanged() { cargar(); }
    @Override public void onDestroy() { filas.clear(); }
    @Override public int getCount() { return filas.size(); }
    @Override public RemoteViews getLoadingView() { return new RemoteViews(contexto.getPackageName(), R.layout.widget_cargando); }
    @Override public int getViewTypeCount() { return 9; }
    @Override public long getItemId(int posicion) { return posicion; }
    @Override public boolean hasStableIds() { return false; }

    static int color(Context contexto, int recurso) {
        Integer delTema = TemaWidget.color(contexto, recurso);
        if (delTema != null) return delTema;
        return contexto.getResources().getColor(recurso, contexto.getTheme());
    }

    /** Rojo, amarillo o azul según el nivel (3 alta, 2 media, 1 baja). */
    static int colorNivel(Context contexto, int nivel) {
        switch (nivel) {
            case 3: return color(contexto, R.color.widget_nivel_alta);
            case 2: return color(contexto, R.color.widget_nivel_media);
            case 1: return color(contexto, R.color.widget_nivel_baja);
            default: return color(contexto, R.color.widget_texto_tenue);
        }
    }

    static String nombreNivel(int nivel) {
        switch (nivel) {
            case 3: return Tr.t("Alta");
            case 2: return Tr.t("Media");
            case 1: return Tr.t("Baja");
            default: return "";
        }
    }

    static RemoteViews filaEvento(Context contexto, Fila f) {
        RemoteViews vista = new RemoteViews(contexto.getPackageName(), R.layout.widget_evento);
        TemaWidget.letra(vista, R.id.evento_titulo, 14);
        TemaWidget.letra(vista, R.id.evento_hora, 12);
        vista.setTextViewText(R.id.evento_titulo, f.titulo);
        vista.setTextViewText(R.id.evento_hora, f.detalle);
        vista.setViewVisibility(R.id.evento_hora, f.detalle.isEmpty() ? View.GONE : View.VISIBLE);
        int colorEvento = color(contexto, R.color.widget_evento);
        try {
            if (!f.color.isEmpty()) colorEvento = Color.parseColor(f.color);
        } catch (IllegalArgumentException e) {
            // Color desconocido: se queda el morado.
        }
        vista.setInt(R.id.evento_color, "setBackgroundColor", colorEvento);
        vista.setTextColor(R.id.evento_titulo, color(contexto, R.color.widget_texto));
        vista.setTextColor(R.id.evento_hora, color(contexto, R.color.widget_texto_tenue));
        // Rectángulo con el color del evento (suave, como en la app); la franja de la izquierda lleva el color pleno.
        TemaWidget.tenirFondo(vista, R.id.evento_fila, Color.argb(95, Color.red(colorEvento), Color.green(colorEvento), Color.blue(colorEvento)));
        Intent abrir = new Intent();
        abrir.setData(Uri.parse("andamia://tarea/" + Uri.encode(f.id)));
        vista.setOnClickFillInIntent(R.id.evento_fila, abrir);
        return vista;
    }

    /** pct% de un color y el resto de otro (como color-mix de la app). */
    static int mezcla(int a, int pct, int b) {
        float p = pct / 100f;
        return Color.rgb(Math.round(Color.red(a) * p + Color.red(b) * (1 - p)), Math.round(Color.green(a) * p + Color.green(b) * (1 - p)), Math.round(Color.blue(a) * p + Color.blue(b) * (1 - p)));
    }

    private RemoteViews filaFichas(Fila fila) {
        RemoteViews vista = new RemoteViews(contexto.getPackageName(), R.layout.widget_fichas_semana);
        enTarjeta(vista, R.id.fichas_semana, fila);
        vista.removeAllViews(R.id.fichas_semana);
        boolean habito = fila.tipo == TIPO_HABITO;
        int base = color(contexto, R.color.widget_fondo);
        int neutro = textoSobre(base) == Color.WHITE ? 0xFF6B7280 : 0xFF9CA3AF;
        for (Fila f : fila.fichas) {
            RemoteViews ficha = new RemoteViews(contexto.getPackageName(), R.layout.widget_ficha_semana);
            int propio = color(contexto, habito ? R.color.widget_acento : R.color.widget_evento);
            try {
                if (!f.color.isEmpty()) propio = Color.parseColor(f.color);
            } catch (IllegalArgumentException ignorado) {
                // Usa el color del tema.
            }
            int relleno = habito ? (f.hecha ? propio : neutro) : mezcla(propio, 86, base);
            int letra = habito && !f.hecha ? Color.WHITE : textoSobre(relleno);
            TemaWidget.tenirFondo(ficha, R.id.ficha_raiz, relleno);
            TemaWidget.tenirFondo(ficha, R.id.ficha_superficie, relleno);
            TemaWidget.letra(ficha, R.id.ficha_nombre, 13);
            ficha.setTextColor(R.id.ficha_nombre, letra);
            ficha.setTextViewText(R.id.ficha_nombre, f.titulo);
            ficha.setViewVisibility(R.id.ficha_franja, habito ? View.GONE : View.VISIBLE);
            ficha.setInt(R.id.ficha_franja, "setBackgroundColor", mezcla(propio, 65, Color.BLACK));
            if (habito) {
                ficha.setContentDescription(R.id.ficha_nombre,
                        Tr.t(f.hecha ? "Marcar como pendiente" : "Marcar como hecho") + ": " + f.titulo);
                if (f.marcable) {
                    Intent marcar = new Intent(Intent.ACTION_VIEW, new Uri.Builder().scheme("andamia")
                            .authority("habito").appendPath(f.id).appendPath(f.fecha)
                            .appendPath(f.hecha ? "0" : "1").build());
                    ficha.setOnClickFillInIntent(R.id.ficha_nombre, marcar);
                } else {
                    ficha.setOnClickFillInIntent(R.id.ficha_nombre, new Intent());
                }
            } else {
                ficha.setOnClickFillInIntent(R.id.ficha_nombre, editar("evento", f.id));
                if (!f.detalle.isEmpty()) ficha.setContentDescription(R.id.ficha_nombre, f.titulo + ", " + f.detalle);
            }
            vista.addView(R.id.fichas_semana, ficha);
        }
        return vista;
    }

    private static int textoSobre(int fondo) {
        double brillo = 0.299 * Color.red(fondo) + 0.587 * Color.green(fondo) + 0.114 * Color.blue(fondo);
        return brillo < 145 ? Color.WHITE : 0xFF172033;
    }

    /** En el widget Semana, tocar una tarea, un evento o un hábito abre su ventana para editarlo o borrarlo. */
    private void agregarFlecha(RemoteViews vista, int control, Fila f, boolean subir) {
        boolean disponible = subir ? f.puedeSubir : f.puedeBajar;
        int texto = color(contexto, R.color.widget_texto);
        int fondo = color(contexto, R.color.widget_fondo);
        vista.setContentDescription(control, disponible ? Tr.t(subir ? "Subir tarea" : "Bajar tarea") : null);
        vista.setInt(control, "setColorFilter", disponible ? texto : mezcla(texto, 36, fondo));
        TemaWidget.tenirFondo(vista, control, mezcla(texto, 13, fondo));
        if (disponible) {
            Intent mover = new Intent(Intent.ACTION_VIEW, new Uri.Builder()
                    .scheme("andamia").authority("ordenar").appendPath(fechaDia).appendPath(f.id)
                    .appendPath(subir ? "subir" : "bajar").build());
            vista.setOnClickFillInIntent(control, mover);
        } else {
            vista.setOnClickFillInIntent(control, new Intent());
        }
    }

    private Intent editar(String tipo, String id) {
        Intent editar = new Intent();
        editar.setData(Uri.parse("andamia://editar/" + tipo + "/" + Uri.encode(id)));
        editar.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, idWidget);
        return editar;
    }

    /** Abre Andamia en el día que muestra el widget (o en Hoy). */
    private Intent abrirDia() {
        Intent abrir = new Intent();
        abrir.setData(Uri.parse(semana && !fechaDia.isEmpty() ? "andamia://dia/" + fechaDia : "andamia://hoy"));
        return abrir;
    }

    private RemoteViews filaProgreso() {
        RemoteViews vista = new RemoteViews(contexto.getPackageName(), semana ? R.layout.widget_progreso_semana : R.layout.widget_progreso);
        TemaWidget.letra(vista, R.id.progreso_titulo, (semana && !temperaturas.isEmpty() ? 12 : 13) + (semana && diaEsHoy ? 1 : 0));
        int porcentaje = total == 0 ? 0 : Math.round(hechas * 100f / total);
        String titulo = Tr.t(contexto, semana ? (diaEsHoy ? "Tareas de Hoy" : "Tareas del día") : "Tareas hoy");
        int texto = color(contexto, R.color.widget_texto);
        vista.setTextColor(R.id.progreso_titulo, texto);
        if (semana && diaEsHoy && !temperaturas.isEmpty()) titulo = Tr.t(contexto, "Tareas hoy");
        vista.setTextViewText(R.id.progreso_titulo, titulo);
        if (semana) {
            int ancho = AppWidgetManager.getInstance(contexto).getAppWidgetOptions(idWidget)
                    .getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 300);
            vista.setViewVisibility(R.id.progreso_clima, temperaturas.isEmpty() ? View.GONE : View.VISIBLE);
            vista.setTextViewText(R.id.progreso_clima, temperaturas);
            vista.setTextColor(R.id.progreso_clima, texto);
            if (!temperaturas.isEmpty()) ancho -= 70;
            vista.setImageViewBitmap(R.id.progreso_grafico, Dibujos.progresoSemana(contexto, ancho, titulo, porcentaje));
            vista.setContentDescription(R.id.progreso_grafico, porcentaje + "%");
            TemaWidget.tenirFondo(vista, R.id.progreso_panel, mezcla(texto, 12, color(contexto, R.color.widget_fondo)));
        } else {
            TemaWidget.letra(vista, R.id.progreso_texto, 13);
            vista.setProgressBar(R.id.progreso_barra, 100, porcentaje, false);
            TemaWidget.barra(contexto, vista, R.id.progreso_barra);
            vista.setInt(R.id.progreso_icono, "setColorFilter", texto);
            vista.setTextColor(R.id.progreso_texto, color(contexto, R.color.widget_texto_tenue));
            vista.setTextViewText(R.id.progreso_texto, hechas + "/" + total + " (" + porcentaje + "%)");
        }
        Intent abrir = new Intent();
        abrir.setData(Uri.parse(semana && !fechaDia.isEmpty() ? "andamia://dia/" + fechaDia : "andamia://hoy"));
        vista.setOnClickFillInIntent(R.id.progreso_fila, abrir);
        return vista;
    }

    static RemoteViews filaTarea(Context contexto, Fila f) {
        return filaTarea(contexto, f, false);
    }

    private static RemoteViews filaTarea(Context contexto, Fila f, boolean semana) {
        RemoteViews vista = new RemoteViews(contexto.getPackageName(), R.layout.widget_fila);
        vista.setViewVisibility(R.id.fila_orden, View.GONE);
        TemaWidget.letra(vista, R.id.fila_titulo, 15);
        TemaWidget.letra(vista, R.id.fila_importancia, 11);
        TemaWidget.letra(vista, R.id.fila_detalle, 12);
        int etiqueta = semana ? R.id.fila_etiqueta_inferior : R.id.fila_etiqueta;
        TemaWidget.letra(vista, etiqueta, 12);

        if (f.hecha) {
            SpannableString tachado = new SpannableString(f.titulo);
            tachado.setSpan(new StrikethroughSpan(), 0, tachado.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            vista.setTextViewText(R.id.fila_titulo, tachado);
            vista.setTextColor(R.id.fila_titulo, color(contexto, R.color.widget_texto_tenue));
        } else {
            vista.setTextViewText(R.id.fila_titulo, f.titulo);
            vista.setTextColor(R.id.fila_titulo, color(contexto, R.color.widget_texto));
        }

        // Casilla: color de la importancia; plomo si ya está hecha.
        vista.setImageViewResource(R.id.fila_circulo, f.hecha ? R.drawable.casilla_hecha : R.drawable.casilla_vacia);
        vista.setInt(R.id.fila_circulo, "setColorFilter", f.hecha ? color(contexto, R.color.widget_texto_tenue) : colorNivel(contexto, f.prioridad));

        // Insignia bajo el título: dificultad.
        String dificultad = nombreNivel(f.dificultad);
        vista.setTextViewText(R.id.fila_importancia, dificultad);
        vista.setTextColor(R.id.fila_importancia, colorNivel(contexto, f.dificultad));
        vista.setViewVisibility(R.id.fila_importancia, semana || dificultad.isEmpty() ? View.GONE : View.VISIBLE);
        boolean verNivel = semana && !f.hecha && f.dificultad > 0;
        vista.setViewVisibility(R.id.fila_nivel_semana, verNivel ? View.VISIBLE : View.GONE);
        if (verNivel) {
            int activo = colorNivel(contexto, f.dificultad);
            vista.setImageViewBitmap(R.id.fila_nivel_semana, Dibujos.insigniaNivel(contexto, f.dificultad, activo));
            vista.setContentDescription(R.id.fila_nivel_semana, dificultad);
        }
        vista.setViewVisibility(R.id.fila_flexible, semana && f.flexible ? View.VISIBLE : View.GONE);
        vista.setViewVisibility(R.id.fila_atrasada_semana, semana && f.atrasada ? View.VISIBLE : View.GONE);
        vista.setContentDescription(R.id.fila_atrasada_semana, Tr.t(contexto, "Atrasada"));
        TemaWidget.tenirFondo(vista, R.id.fila_importancia, colorNivel(contexto, f.dificultad));

        String detalle = f.atrasada && !semana ? (f.detalle.isEmpty() ? Tr.t(contexto, "Atrasada") : Tr.t(contexto, "Atrasada") + " · " + f.detalle) : f.detalle;
        vista.setTextViewText(R.id.fila_detalle, detalle);
        vista.setViewVisibility(R.id.fila_detalle, detalle.isEmpty() ? View.GONE : View.VISIBLE);
        vista.setTextColor(R.id.fila_detalle, color(contexto, f.atrasada ? R.color.widget_atrasada : R.color.widget_texto_tenue));

        // Etiqueta del ámbito, con su color.
        vista.setTextViewText(etiqueta, f.etiqueta);
        vista.setViewVisibility(etiqueta, f.etiqueta.isEmpty() ? View.GONE : View.VISIBLE);
        vista.setViewVisibility(semana ? R.id.fila_etiqueta : R.id.fila_etiqueta_inferior, View.GONE);
        int colorEtiqueta = color(contexto, R.color.widget_texto_tenue);
        try {
            if (!f.colorEtiqueta.isEmpty()) colorEtiqueta = Color.parseColor(f.colorEtiqueta);
        } catch (IllegalArgumentException e) {
            // Color desconocido: se queda el gris.
        }
        int fondoEtiqueta = semana ? mezcla(colorEtiqueta, f.hecha ? 64 : 95, color(contexto, R.color.widget_fondo)) : colorEtiqueta;
        vista.setTextColor(etiqueta, semana ? Color.WHITE : colorEtiqueta);
        TemaWidget.tenirFondo(vista, etiqueta, fondoEtiqueta);

        if (!f.hecha) {
            Intent marcar = new Intent();
            marcar.setData(Uri.parse("andamia://completar/" + Uri.encode(f.id)));
            vista.setOnClickFillInIntent(R.id.fila_circulo, marcar);
        }

        Intent abrir = new Intent();
        abrir.setData(Uri.parse("andamia://tarea/" + Uri.encode(f.id)));
        vista.setOnClickFillInIntent(R.id.fila_texto, abrir);
        return vista;
    }

    @Override
    public RemoteViews getViewAt(int posicion) {
        TemaWidget.usar(contexto, idWidget);
        if (posicion >= filas.size()) return new RemoteViews(contexto.getPackageName(), R.layout.widget_fila);
        Fila f = filas.get(posicion);
        switch (f.tipo) {
            case TIPO_EVENTO: {
                return semana ? filaFichas(f) : filaEvento(contexto, f);
            }
            case TIPO_HABITO: return filaFichas(f);
            case TIPO_DESPLEGABLE: {
                RemoteViews cab = new RemoteViews(contexto.getPackageName(), R.layout.widget_habitos_cab);
                TemaWidget.letra(cab, R.id.cab_titulo, 13);
                cab.setTextViewText(R.id.cab_titulo, f.titulo);
                cab.setViewVisibility(R.id.cab_icono, View.GONE);
                cab.setTextColor(R.id.cab_titulo, color(contexto, R.color.widget_texto));
                cab.setImageViewResource(R.id.cab_flecha, f.hecha ? R.drawable.ic_chevron_arriba : R.drawable.ic_chevron_abajo);
                cab.setInt(R.id.cab_flecha, "setColorFilter", color(contexto, R.color.widget_texto));
                TemaWidget.tenirFondo(cab, R.id.cab_flecha, mezcla(color(contexto, R.color.widget_texto), 12, color(contexto, R.color.widget_evento_suave)));
                enTarjeta(cab, R.id.cab_fila, f);
                Intent alternar = new Intent();
                alternar.setData(Uri.parse("andamia://desplegar/habitos/" + idWidget));
                cab.setOnClickFillInIntent(R.id.cab_fila, alternar);
                return cab;
            }
            case TIPO_ESPACIO: {
                RemoteViews espacio = new RemoteViews(contexto.getPackageName(), R.layout.widget_espacio);
                espacio.setOnClickFillInIntent(R.id.espacio_fila, abrirDia());
                return espacio;
            }
            case TIPO_RELLENO: {
                RemoteViews relleno = new RemoteViews(contexto.getPackageName(), R.layout.widget_relleno);
                relleno.setOnClickFillInIntent(R.id.relleno_fila, abrirDia());
                return relleno;
            }
            case TIPO_PROGRESO: {
                RemoteViews vista = filaProgreso();
                enTarjeta(vista, R.id.progreso_fila, f);
                return vista;
            }
            case TIPO_SECCION: {
                RemoteViews seccion = new RemoteViews(contexto.getPackageName(), R.layout.widget_seccion);
                Tr.texto(seccion, R.id.seccion_titulo, "Completadas");
                seccion.setViewVisibility(R.id.seccion_linea, semana ? View.VISIBLE : View.GONE);
                seccion.setInt(R.id.seccion_linea, "setBackgroundColor", color(contexto, R.color.widget_texto_tenue));
                TemaWidget.letra(seccion, R.id.seccion_titulo, 13);
                seccion.setTextColor(R.id.seccion_titulo, color(contexto, semana ? R.color.widget_texto : R.color.widget_texto_tenue));
                enTarjeta(seccion, R.id.seccion_raiz, f);
                seccion.setOnClickFillInIntent(R.id.seccion_titulo, abrirDia());
                return seccion;
            }
            default: {
                RemoteViews vista = filaTarea(contexto, f, semana);
                enTarjeta(vista, R.id.fila_raiz, f);
                if (semana) {
                    Intent edicion = editar("tarea", f.id);
                    vista.setOnClickFillInIntent(R.id.fila_texto, edicion);
                    vista.setOnClickFillInIntent(R.id.fila_etiqueta_inferior, edicion);
                    if (f.puedeSubir || f.puedeBajar) {
                        vista.setViewVisibility(R.id.fila_orden, View.VISIBLE);
                        agregarFlecha(vista, R.id.fila_subir, f, true);
                        agregarFlecha(vista, R.id.fila_bajar, f, false);
                    }
                }
                // Los bordes de la fila (fuera de la casilla y del texto) abren el día en Andamia.
                vista.setOnClickFillInIntent(R.id.fila_raiz, abrirDia());
                return vista;
            }
        }
    }
}
