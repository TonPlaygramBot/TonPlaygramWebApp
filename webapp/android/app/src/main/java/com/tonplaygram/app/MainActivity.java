package com.tonplaygram.app;

import android.content.pm.ActivityInfo;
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
    private boolean gameplayRotationEnabled;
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
        boolean gameplay = foreground && gameplayRoute != null && bridge != null && GameplayNavigationRoutes.canHide(
            bridge.getLocalUrl(), bridge.getWebView().getUrl(), gameplayRoute);
        // Do not force a rotation while an external activity or Android system
        // dialog covers the game. Re-evaluate the latest route on resume.
        if (foreground && gameplayRotationEnabled != gameplay) {
            gameplayRotationEnabled = gameplay;
            // USER follows Android's rotation preference; SENSOR would ignore
            // the user's rotation lock. Restore the manifest's authored portrait.
            int orientation = gameplay ? ActivityInfo.SCREEN_ORIENTATION_USER
                : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
            if (getRequestedOrientation() != orientation) setRequestedOrientation(orientation);
        }
        boolean hide = gameplay;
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
