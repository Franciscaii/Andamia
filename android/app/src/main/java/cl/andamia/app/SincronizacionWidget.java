package cl.andamia.app;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.Collections;
import org.json.JSONArray;
import org.json.JSONObject;

/** Ejecuta la misma sincronización de Andamia sin abrir una actividad. */
public class SincronizacionWidget extends JobService {
    private static final int ID = 160;
    private static final String ORIGEN = "https://localhost";
    private static boolean activo;
    private static boolean repetir;
    private final android.os.Handler reloj = new android.os.Handler(android.os.Looper.getMainLooper());
    private WebView web;

    static void programar(Context contexto) {
        if (activo) {
            repetir = true;
            return;
        }
        JobScheduler agenda = contexto.getSystemService(JobScheduler.class);
        agenda.schedule(new JobInfo.Builder(ID, new ComponentName(contexto, SincronizacionWidget.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setBackoffCriteria(30_000, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                .build());
    }

    @Override
    public boolean onStartJob(JobParameters trabajo) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return false;
        activo = true;
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        WebViewAssetLoader.AssetsPathHandler archivos = new WebViewAssetLoader.AssetsPathHandler(this);
        WebViewAssetLoader servidor = new WebViewAssetLoader.Builder().setDomain("localhost")
                .addPathHandler("/", ruta -> archivos.handle("public/" + ruta)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView vista, WebResourceRequest peticion) {
                return servidor.shouldInterceptRequest(peticion.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView vista, WebResourceRequest peticion) {
                return peticion.isForMainFrame();
            }
        });
        WebViewCompat.addWebMessageListener(web, "AndamiaWidgetJob", Collections.singleton(ORIGEN),
                (vista, mensaje, origen, principal, respuesta) -> {
                    if (!principal || web != vista) return;
                    try {
                        JSONObject peticion = new JSONObject(mensaje.getData());
                        String operacion = peticion.getString("operacion");
                        if ("fin".equals(operacion)) {
                            reloj.post(() -> terminar(trabajo, peticion.optBoolean("reintentar")));
                            return;
                        }
                        Object valor;
                        switch (operacion) {
                            case "rapidas": valor = TareaRapida.tomar(this); break;
                            case "ediciones": valor = EdicionRapida.tomar(this); break;
                            case "pendientes": valor = new JSONArray(DatosWidget.tomarCompletadas(this)); break;
                            case "habitos": valor = DatosWidget.tomarHabitosMarcados(this); break;
                            case "actualizar":
                                WidgetPlugin.guardarDatos(this, peticion.getString("datos"));
                                valor = JSONObject.NULL;
                                break;
                            default: return;
                        }
                        JSONObject resultado = new JSONObject();
                        resultado.put("id", peticion.getInt("id"));
                        resultado.put("valor", valor);
                        respuesta.postMessage(resultado.toString());
                    } catch (Exception e) {
                        reloj.post(() -> terminar(trabajo, true));
                    }
        });
        reloj.postDelayed(() -> terminar(trabajo, true), 45_000);
        web.loadUrl(ORIGEN + "/index.html?widgetJob=1");
        return true;
    }

    private void cerrar() {
        reloj.removeCallbacksAndMessages(null);
        if (web != null) {
            web.destroy();
            web = null;
        }
        activo = false;
    }

    private void terminar(JobParameters trabajo, boolean reintentar) {
        if (!activo) return;
        cerrar();
        jobFinished(trabajo, reintentar);
        if (repetir && !reintentar) programar(this);
        repetir = false;
    }

    @Override
    public boolean onStopJob(JobParameters trabajo) {
        cerrar();
        repetir = false;
        return true;
    }
}
