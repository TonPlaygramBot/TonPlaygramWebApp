package com.tonplaygram.app;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Only launched gameplay, not lobbies, accounts, review pages or Snooker. */
final class GameplayNavigationRoutes {
    private static final Set<String> GAMES = new HashSet<>(Arrays.asList(
        "/games/tabletennisroyal", "/games/tennisroyal", "/games/kartroyale",
        "/games/tiranastreets", "/games/texasholdem", "/games/domino-royal",
        "/games/poolroyale", "/games/airhockey", "/games/snake", "/games/snake/mp",
        "/games/murlanroyale", "/games/chessbattleroyal", "/games/checkersbattleroyal",
        "/games/fourinrowroyale", "/games/ludobattleroyal"
    ));

    static boolean canHide(String localUrl, String pageUrl, String routePath) {
        if (routePath == null) return false;
        String normalized = routePath.endsWith("/") ? routePath.substring(0, routePath.length() - 1) : routePath;
        if (!GAMES.contains(normalized) || localUrl == null || pageUrl == null) return false;
        try {
            URI expected = new URI(localUrl);
            URI current = new URI(pageUrl);
            return "https".equalsIgnoreCase(expected.getScheme())
                && expected.getScheme().equalsIgnoreCase(current.getScheme())
                && expected.getHost() != null && expected.getHost().equalsIgnoreCase(current.getHost())
                && effectivePort(expected) == effectivePort(current)
                && current.getRawUserInfo() == null;
        } catch (URISyntaxException invalidUrl) {
            return false;
        }
    }

    private static int effectivePort(URI uri) {
        return uri.getPort() == -1 ? 443 : uri.getPort();
    }

    private GameplayNavigationRoutes() {}
}
