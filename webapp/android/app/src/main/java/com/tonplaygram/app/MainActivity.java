package com.tonplaygram.app;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.BufferedReader;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

public class MainActivity extends BridgeActivity {
    @Override
    protected void load() {
        super.load();
        Set<String> media = new HashSet<>();
        try (BufferedReader paths = new BufferedReader(new InputStreamReader(
                getAssets().open("public/pwa/game-packs/android-media.txt"), StandardCharsets.UTF_8))) {
            String path;
            while ((path = paths.readLine()) != null) media.add(path);
        } catch (IOException error) {
            // A missing or unreadable media manifest must not prevent the app
            // from starting. Discard partial entries and retain API routing.
            media.clear();
            if (!(error instanceof FileNotFoundException)) {
                android.util.Log.w("TPGLauncher", "Remote media disabled: could not read launcher media list");
            }
        }

        String origin = bridge.getLocalUrl();
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (LauncherRoutes.sameOriginSubrequest(request.isForMainFrame(), origin,
                        url.getScheme(), url.getEncodedAuthority())
                        && LauncherRoutes.useNetwork(request.getMethod(), url.getPath(), media)) {
                    // Let WebView load the original same-origin URL, including range requests.
                    return null;
                }
                return super.shouldInterceptRequest(view, request);
            }
        });
    }
}
