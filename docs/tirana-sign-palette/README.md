# Projecting enamel sign: preserve the printed night palette

The existing actual `ProjectingSigns` shader multiplies emissive radiance by the printed atlas RGB. The shared atmospheric material loop also applied its default warm tint to it, despite the projection not having a separate `emissiveMap`. Preserve the explicitly authored white multiplier only on this shader material. Ordinary untextured lighting still gets the warm tint; mapped emissive materials, brightness and scheduling remain unchanged. No new geometry, textures, render passes or external assets.

## Evidence (pinned main 3caf5ed2fa2fe332f9ce4b922b07aaee1f351187)

- Existing two navigation suites: 13/13 pass before.
- Added palette regression: failed before on white vs warm tint at actual midnight; after, all 14/14 tests pass, including real `CinematicAtmosphere.update` + actual `ProjectingSigns` and Three.js materials across nine sampled hours in both normal and battery mode. Ordinary warm and mapped emissive materials retain their intended colors and intensity.
- Actual Chromium headless WebGL 2 SwiftShader, Three.js 0.164.1, actual component and atmosphere in isolated neutral wall fixture. Daytime actual rendered region is pixel-identical (zero changed pixels). At night 40,237 pixels change, intensity 0.92 both versions. Four draws and 986 triangles both versions, GL error 0, no page errors in four captures. **These are isolated fixture metrics, not city scene or physical phone FPS.**
- [Actual four-render comparison](city-sign-palette-actual-comparison.jpg), [before](before-browser-qa.json), [after](after-browser-qa.json), [pixel verification](pixel-qa.json).

Run under webapp (dependencies pinned by existing lockfile, do not run asset setup for this focused test):
```
npm ci --ignore-scripts
npx vitest run --config vitest.navigation.config.mjs src/games/tirana-street-life/projectingSignPalette.navigation.test.ts src/games/tirana-street-life/retailClock.navigation.test.ts src/games/tirana-environment/EnvironmentMaterials.navigation.test.ts
```

Hold as a draft: full production build, actual full Career host route and physical S25 Ultra profiling are not verified, and CI is not reported. Rollback is to revert this isolated commit; no saved data or infrastructure changes.
