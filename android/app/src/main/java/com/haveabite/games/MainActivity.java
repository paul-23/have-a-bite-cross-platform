package com.haveabite.games;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LauncherIconPlugin.class);
        registerUpdater();
        super.onCreate(savedInstanceState);
    }

    // El actualizador vive en src/debug: está en el APK de la web y no en la versión de Google Play.
    private void registerUpdater() {
        try {
            registerPlugin(Class.forName("com.haveabite.games.AppUpdaterPlugin").asSubclass(Plugin.class));
        } catch (ClassNotFoundException ignored) {
            // Versión de la tienda.
        }
    }
}
