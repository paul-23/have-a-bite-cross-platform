package com.haveabite.games;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import android.os.Build;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

@CapacitorPlugin(name = "LauncherIcon")
public final class LauncherIconPlugin extends Plugin {
    private static final List<String> ICONS = Arrays.asList(
        "classic", "winter", "bite", "cards", "summer", "halloween"
    );

    @PluginMethod
    public void apply(PluginCall call) {
        String id = call.getString("id");
        if (!ICONS.contains(id)) {
            call.reject("Unknown icon");
            return;
        }
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            ComponentName enable = null;
            List<ComponentName> disable = new ArrayList<>();
            for (String key : ICONS) {
                ComponentName alias = new ComponentName(pkg, pkg + ".icon." + key);
                int state = pm.getComponentEnabledSetting(alias);
                boolean active = state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED ||
                    (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && key.equals("classic"));
                if (key.equals(id)) {
                    if (!active) enable = alias;
                } else if (active) {
                    disable.add(alias);
                }
            }
            if (enable != null || !disable.isEmpty()) {
                switchAliases(pm, enable, disable);
            }
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Could not switch launcher icon", error);
        }
    }

    private static void switchAliases(PackageManager pm, ComponentName enable, List<ComponentName> disable) {
        int on = PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
        int off = PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
        int flags = PackageManager.DONT_KILL_APP;
        if (Build.VERSION.SDK_INT >= 33) {
            List<PackageManager.ComponentEnabledSetting> changes = new ArrayList<>();
            if (enable != null) changes.add(new PackageManager.ComponentEnabledSetting(enable, on, flags));
            for (ComponentName old : disable) {
                changes.add(new PackageManager.ComponentEnabledSetting(old, off, flags));
            }
            pm.setComponentEnabledSettings(changes);
        } else {
            // Older versions cannot batch. Always leave a working entry, even on failure.
            if (enable != null) pm.setComponentEnabledSetting(enable, on, flags);
            for (ComponentName old : disable) pm.setComponentEnabledSetting(old, off, flags);
        }
    }
}
