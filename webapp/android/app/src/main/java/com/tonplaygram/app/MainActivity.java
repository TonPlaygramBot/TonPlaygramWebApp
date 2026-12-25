package com.tonplaygram.app;

import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.WebViewListener;
import java.io.BufferedReader;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

public class MainActivity extends BridgeActivity {
    private boolean foreground;
    private String gameplayRoute;
    private Integer previousSystemBarsBehavior;

    @Override
    protected void onCreate(Bundle state) {
        registerPlugin(GameplayNavigationPlugin.class);
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageStarted(WebView view) {
                // A hard navigation is not a continuation of the current SPA's session.
                syncGameplayNavigation(null);
            }

            @Override
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                syncGameplayNavigation(null);
                return false; // Keep Capacitor's existing WebView failure behavior.
            }
        });
        super.onCreate(state);
    }

    @Override
    protected void onResume() {
        super.onResume();
        foreground = true;
        applyGameplayNavigation();
    }

    @Override
    protected void onPause() {
        foreground = false;
        applyGameplayNavigation();
        super.onPause();
    }

    void syncGameplayNavigation(String route) {
        gameplayRoute = route;
        applyGameplayNavigation();
    }

    private void applyGameplayNavigation() {
        boolean hide = foreground && gameplayRoute != null && bridge != null && GameplayNavigationRoutes.canHide(
            bridge.getLocalUrl(), bridge.getWebView().getUrl(), gameplayRoute);
        // Don't call hide again while playing: Android's edge gesture must be
        // free to reveal transient navigation bars without being overridden.
        if (hide == (previousSystemBarsBehavior != null)) return;
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(
            getWindow(), getWindow().getDecorView());
        int type = WindowInsetsCompat.Type.navigationBars();
        if (hide) {
            previousSystemBarsBehavior = controller.getSystemBarsBehavior();
            controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            controller.hide(type);
        } else {
            controller.show(type);
            controller.setSystemBarsBehavior(previousSystemBarsBehavior);
            previousSystemBarsBehavior = null;
        }
    }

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
