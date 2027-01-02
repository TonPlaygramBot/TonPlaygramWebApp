package com.tonplaygram.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "GameplayNavigation")
public class GameplayNavigationPlugin extends Plugin {
    @PluginMethod
    public void syncRoute(PluginCall call) {
        if (!(getActivity() instanceof MainActivity)) {
            call.unavailable("Gameplay navigation requires the main Android activity.");
            return;
        }
        MainActivity activity = (MainActivity) getActivity();
        String path = call.getString("pathname");
        activity.runOnUiThread(() -> {
            activity.syncGameplayNavigation(path);
            call.resolve();
        });
    }
}
