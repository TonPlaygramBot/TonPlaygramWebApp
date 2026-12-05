package com.tonplaygram.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.FirebaseApp;

/** Pure readiness probe: no prompts, network access, token or app identifiers. */
@CapacitorPlugin(name = "PushReadiness")
public class PushReadinessPlugin extends Plugin {
    @PluginMethod
    public void status(PluginCall call) {
        boolean ready = false;
        try {
            // The push plugin assumes the default app, not just any named app.
            ready = FirebaseApp.getInstance() != null;
        } catch (IllegalStateException unavailable) {
            // Offline/debug builds can intentionally omit Firebase configuration.
        }
        JSObject result = new JSObject();
        result.put("ready", ready);
        call.resolve(result);
    }
}
