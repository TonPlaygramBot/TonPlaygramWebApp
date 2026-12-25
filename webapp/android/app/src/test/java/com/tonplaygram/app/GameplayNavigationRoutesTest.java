package com.tonplaygram.app;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import org.junit.Test;

public class GameplayNavigationRoutesTest {
    private static final String ORIGIN = "https://tonplaygram-bot.onrender.com";

    @Test public void onlyKnownGameplayIsAllowed() {
        assertTrue(GameplayNavigationRoutes.canHide(ORIGIN, ORIGIN + "/games/poolroyale", "/games/poolroyale"));
        assertTrue(GameplayNavigationRoutes.canHide(ORIGIN, ORIGIN + "/games/snake/mp?mode=online", "/games/snake/mp/"));
        for (String route : new String[] {
            "/", "/games", "/games/poolroyale/lobby", "/games/poolroyale/career",
            "/games/snookerroyale", "/games/snookerroyale/career",
            "/games/snake/results", "/games/extra", null
        }) assertFalse(GameplayNavigationRoutes.canHide(ORIGIN, ORIGIN, route));
    }

    @Test public void onlyTheExactHttpsOriginCanRequestThis() {
        assertTrue(GameplayNavigationRoutes.canHide(ORIGIN, ORIGIN + ":443/", "/games/poolroyale"));
        for (String url : new String[] {
            null, "http://tonplaygram-bot.onrender.com", ORIGIN + ":444/",
            ORIGIN + ".evil.invalid/games/poolroyale", "https://x@tonplaygram-bot.onrender.com/",
            "https://example.invalid/games/poolroyale", "not a url"
        }) assertFalse(GameplayNavigationRoutes.canHide(ORIGIN, url, "/games/poolroyale"));
    }
}
