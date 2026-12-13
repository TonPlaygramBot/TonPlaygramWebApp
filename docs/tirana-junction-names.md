# Tirana street-name pairs

The shared street layer shows both street names at 197 junctions, with 330 distinct names across 119 half-kilometre map cells. Examples include Myslym Shyri and Reshit Çollaku, Bajram Curri and Ibrahim Rugova, Kavaja and Muhamet Gjollesha, and Ali Demi and Emin Harizaj.

**Source and limits.** Geography and spelling come from the [archived OpenStreetMap data](../webapp/src/games/tirana-city-source/DATA-LICENSE.md), © OpenStreetMap contributors under ODbL 1.0. In the extension, 183 pairs share exact source node IDs and coordinates. The earlier central map has no such IDs. Its 14 pairs share exact stored endpoints. No source image or texture is redistributed. The post locations, enamel finish, lettering, hardware and original clock-tower pictogram are artistic choices. The archive does not establish present-day municipal sign positions or appearance.

**Placement.** The offline planner accepts three- and four-arm junctions of two named public streets at ground level. It checks the angle of the arms, the continuity of each street and the space for the entire blade. It rejects ambiguous junctions, separate grades, private ways and corners too close to buildings, roads, existing paths, trees, signs, walls or water. A nearby single-street sign reserves its name for 28 metres. Repeated pairs must be at least 46 metres apart, or 145 metres when they share a name. The race ribbon has a final veto when the scene loads. The signs are scenery and have no movement, traffic or collision effects.

**Rendering.** Two instanced draws share one local 768 × 768 atlas. Each double-sided blade follows its own street direction. The label cache preserves active slots as the camera moves. Normal quality selects up to eight posts within 90 metres, battery mode four within 54 metres. The shared quarter-second update and existing terrain transform apply. No network calls or extra map search are needed in play.

From the repository root, regenerate only when the underlying street or fixture data changes.

```sh
node webapp/src/games/tirana-street-detail/compileJunctionNames.mjs
node --test test/tiranaJunctionNames.test.mjs
npm run test:navigation --prefix webapp -- JunctionNames.navigation
```
