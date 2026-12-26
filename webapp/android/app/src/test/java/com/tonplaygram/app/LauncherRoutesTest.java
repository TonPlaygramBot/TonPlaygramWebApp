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
    public void onlyInterceptsHttpsSubrequestsToTheExactBridgeOrigin() {
        String origin = "https://app.example.org";
        assertTrue(LauncherRoutes.sameOriginSubrequest(false, origin, "https", "app.example.org"));
        assertFalse(LauncherRoutes.sameOriginSubrequest(true, origin, "https", "app.example.org"));
        assertFalse(LauncherRoutes.sameOriginSubrequest(false, origin, "http", "app.example.org"));
        assertFalse(LauncherRoutes.sameOriginSubrequest(false, origin, "https", "app.example.org:443"));
        assertFalse(LauncherRoutes.sameOriginSubrequest(false, origin, "https", "app.example.org.invalid"));
        assertFalse(LauncherRoutes.sameOriginSubrequest(false, origin, "https", "app.example.org@evil.test"));
        assertFalse(LauncherRoutes.sameOriginSubrequest(false, origin, "https", null));
    }

    @Test
    public void streamedGameAssetsMustBeListedAndUnderAKnownGameRoot() {
        for (String game : new String[] {"tirana-streets", "tirana-city-game", "kart-royale",
                                         "snooker-royal", "pool-royale", "chess-tokens", "table-tennis"}) {
            String model = "/assets/" + game + "/models/level one/Avatar.gltf";
            Set<String> listed = Collections.singleton(model);
            assertTrue(LauncherRoutes.useNetwork("GET", model, listed));
            assertTrue(LauncherRoutes.useNetwork("HEAD", model, listed));
            assertFalse(LauncherRoutes.useNetwork("POST", model, listed));
            assertFalse(LauncherRoutes.useNetwork("GET", model, media));
        }
        for (String path : new String[] {"/assets/icons/app.png", "/assets/tirana-streets-alt/model.glb",
                "/assets/tirana-streets/../app.glb", "/assets/tirana-streets/map.json", "/assets/external/x.js"}) {
            assertFalse(LauncherRoutes.useNetwork("GET", path, Collections.singleton(path)));
        }
    }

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

    @Test
    public void fullBundleStillUsesLiveApiAndSocketButKeepsAllMediaLocal() {
        Set<String> bundled = Collections.emptySet();
        assertTrue(LauncherRoutes.useNetwork("GET", "/api/health", bundled));
        assertTrue(LauncherRoutes.useNetwork("POST", "/api/profile", bundled));
        assertTrue(LauncherRoutes.useNetwork("GET", "/socket.io/", bundled));
        assertTrue(LauncherRoutes.useNetwork("POST", "/colyseus/matchmake/joinOrCreate/chess", bundled));
        assertFalse(LauncherRoutes.useNetwork("POST", "/colyseus-lookalike/matchmake", bundled));
        assertFalse(LauncherRoutes.useNetwork("POST", "/colyseus/../index.html", bundled));
        assertFalse(LauncherRoutes.useNetwork("GET", image, bundled));
        assertFalse(LauncherRoutes.useNetwork("GET", "/games/poolroyale", bundled));
        assertFalse(LauncherRoutes.useNetwork("GET", "/index.html", bundled));
        assertFalse(LauncherRoutes.useNetwork("GET", "/api/../index.html", bundled));
    }
}
