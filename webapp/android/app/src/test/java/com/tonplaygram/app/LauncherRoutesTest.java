package com.tonplaygram.app;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Collections;
import java.util.Set;
import org.junit.Test;

public class LauncherRoutesTest {
    private final String image = "/assets/external/scene/road sign.jpg";
    private final Set<String> media = Collections.singleton(image);

    @Test
    public void requestsOnlyListedMedia() {
        assertTrue(LauncherRoutes.useNetwork("GET", image, media));
        assertTrue(LauncherRoutes.useNetwork("HEAD", image, media));
        assertFalse(LauncherRoutes.useNetwork("POST", image, media));
        assertFalse(LauncherRoutes.useNetwork("GET", "/assets/external/unlisted.jpg", media));
        assertFalse(LauncherRoutes.useNetwork("GET", "/assets/external/url-map.js", media));
        assertFalse(LauncherRoutes.useNetwork("GET", "/index.html", media));
        assertFalse(LauncherRoutes.useNetwork("GET", "/games", media));
    }

    @Test
    public void permitsLiveApiAndSocketRequestsButRejectsPathConfusion() {
        assertTrue(LauncherRoutes.useNetwork("POST", "/api/profile", media));
        assertTrue(LauncherRoutes.useNetwork("GET", "/socket.io/", media));
        assertFalse(LauncherRoutes.useNetwork("GET", "/api/../index.html", media));
        assertFalse(LauncherRoutes.useNetwork("GET", "/api-mirror/users", media));
        assertFalse(LauncherRoutes.useNetwork("GET", null, media));
    }
}
