package cl.andamia.app;

import androidx.core.content.ContextCompat;
import androidx.credentials.*;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

@CapacitorPlugin(name = "AccesoGoogle")
public class AccesoGooglePlugin extends Plugin {
    private static final String CLIENTE_WEB =
        "310336723482-r1d5umh3midltrjgpu9vdfcb9128uvt9.apps.googleusercontent.com";

    @PluginMethod
    public void entrar(PluginCall call) {
        var actividad = getActivity();
        actividad.runOnUiThread(() -> {
            var opcion = new GetSignInWithGoogleOption.Builder(CLIENTE_WEB).build();
            var solicitud = new GetCredentialRequest.Builder().addCredentialOption(opcion).build();
            CredentialManager.create(actividad).getCredentialAsync(actividad, solicitud, null,
                ContextCompat.getMainExecutor(actividad),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override public void onResult(GetCredentialResponse respuesta) {
                        try {
                            var credencial = GoogleIdTokenCredential.createFrom(respuesta.getCredential().getData());
                            var datos = new JSObject();
                            datos.put("idToken", credencial.getIdToken());
                            call.resolve(datos);
                        } catch (Exception error) {
                            call.reject("Credencial inválida", "google/credencial");
                        }
                    }
                    @Override public void onError(GetCredentialException error) {
                        call.reject("Acceso con Google", error instanceof GetCredentialCancellationException
                            ? "google/interrumpido" : "google/credencial");
                    }
                });
        });
    }
}
