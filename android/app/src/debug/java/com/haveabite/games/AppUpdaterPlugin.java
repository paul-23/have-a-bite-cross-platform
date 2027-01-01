package com.haveabite.games;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

/** Descarga la última app publicada y abre el instalador de Android, que es quien pide permiso y comprueba la firma. */
@CapacitorPlugin(name = "AppUpdater")
public final class AppUpdaterPlugin extends Plugin {
    private static final String SOURCE = "https://github.com/paul-23/have-a-bite-cross-platform/releases/download/";
    private final AtomicBoolean busy = new AtomicBoolean();

    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url", ""), sha256 = call.getString("sha256", "");
        if (!url.startsWith(SOURCE) || !url.endsWith(".apk") || !sha256.matches("[a-f0-9]{64}")) {
            call.reject("Unknown download");
            return;
        }
        if (!busy.compareAndSet(false, true)) {
            call.reject("Already downloading");
            return;
        }
        new Thread(() -> {
            try {
                open(download(url, sha256));
                call.resolve();
            } catch (Exception error) {
                call.reject("Could not install the update", error);
            } finally {
                busy.set(false);
            }
        }, "app-updater").start();
    }

    private File download(String url, String sha256) throws Exception {
        File folder = new File(getContext().getCacheDir(), "update");
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("No cache folder");
        File file = new File(folder, "HaveABite.apk");
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(15_000);
        connection.setReadTimeout(30_000);
        try {
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + connection.getResponseCode());
            long total = connection.getContentLength(), received = 0;
            int shown = -1;
            byte[] buffer = new byte[64 * 1024];
            try (InputStream input = connection.getInputStream(); OutputStream output = new FileOutputStream(file)) {
                for (int count; (count = input.read(buffer)) != -1; ) {
                    output.write(buffer, 0, count);
                    digest.update(buffer, 0, count);
                    received += count;
                    int percent = total > 0 ? (int) (received * 100 / total) : 0;
                    if (percent != shown) {
                        shown = percent;
                        notifyListeners("progress", new JSObject().put("done", percent / 100.0));
                    }
                }
            }
        } finally {
            connection.disconnect();
        }
        StringBuilder hex = new StringBuilder();
        for (byte value : digest.digest()) hex.append(String.format(Locale.ROOT, "%02x", value));
        if (!hex.toString().equals(sha256)) {
            file.delete();
            throw new IOException("The file does not match");
        }
        return file;
    }

    private void open(File file) {
        Context context = getContext();
        Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", file);
        context.startActivity(new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
    }
}
