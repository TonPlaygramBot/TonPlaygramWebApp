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
        } catch (FileNotFoundException bundledApp) {
            return; // Full builds retain Capacitor's default local server.
        } catch (IOException error) {
            throw new IllegalStateException("Cannot read Android launcher media list", error);
        }

        String origin = bridge.getLocalUrl();
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!request.isForMainFrame() && "https".equals(url.getScheme())
                        && origin.equals("https://" + url.getEncodedAuthority())
                        && LauncherRoutes.useNetwork(request.getMethod(), url.getPath(), media)) {
                    // Let WebView load the original same-origin URL, including range requests.
                    return null;
                }
                return super.shouldInterceptRequest(view, request);
            }
        });
    }
}
