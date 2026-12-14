package com.tonplaygram.app;

import java.util.Set;

final class LauncherRoutes {
    static boolean useNetwork(String method, String path, Set<String> media) {
        if (path == null || path.contains("..") || path.contains("\\")) return false;
        // Otherwise Capacitor answers extensionless API requests with index.html.
        if (path.startsWith("/api/") || path.startsWith("/socket.io/")) return true;
        return ("GET".equals(method) || "HEAD".equals(method))
                && path.startsWith("/assets/external/") && media.contains(path);
    }
}
