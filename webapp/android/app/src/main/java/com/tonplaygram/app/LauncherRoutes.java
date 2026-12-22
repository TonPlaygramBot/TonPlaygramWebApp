package com.tonplaygram.app;

import java.util.Set;
import java.util.regex.Pattern;

final class LauncherRoutes {
    private static final Pattern MEDIA_PATH = Pattern.compile(
        "/assets/(?:external|tirana-streets|tirana-city-game|kart-royale|snooker-royal|pool-royale|chess-tokens|table-tennis)/" +
        ".+\\.(?i:jpe?g|png|webp|avif|glb|gltf|bin|ktx2|dds|basis)");

    static boolean sameOriginSubrequest(boolean mainFrame, String origin, String scheme, String authority) {
        return !mainFrame && "https".equals(scheme) && authority != null
                && ("https://" + authority).equals(origin);
    }

    static boolean useNetwork(String method, String path, Set<String> media) {
        if (path == null || path.contains("..") || path.contains("\\")) return false;
        // Otherwise Capacitor answers extensionless API requests with index.html.
        if (path.startsWith("/api/") || path.startsWith("/socket.io/")
                || path.startsWith("/colyseus/")) return true;
        return ("GET".equals(method) || "HEAD".equals(method))
                && media.contains(path) && MEDIA_PATH.matcher(path).matches();
    }
}
