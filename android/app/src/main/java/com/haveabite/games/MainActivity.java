package com.haveabite.games;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LauncherIconPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
