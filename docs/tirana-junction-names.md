# Tirana street names and public signs

Tirana 27 and Racing share **4,455 street-name posts** with 5,052 double-sided blue plates. There are 597 two-name corners and 3,858 individual posts. All 1,524 eligible names in the playable street archive have at least one sign. The same style as Myslym Shyri and Reshit Çollaku is visible at Todi Shkurti and Fejzo Bino, and at Rruga e Durrësit and Mihal Duri.

[Destination signs](tirana-directional-guides.md), [traffic signs](tirana-urban-signs.md), [building numbers](tirana-address-plaques.md), [raised sidewalks](tirana-raised-sidewalks.md) and [walking height](tirana-walking-pavement.md) use the same city frame.

## Sources and accuracy

Street geometry comes from the [archived OpenStreetMap data](../webapp/src/games/tirana-city-source/DATA-LICENSE.md). The spelling review uses the [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) downloaded on 13 December 2026, with replication timestamp 2026-12-12 21:21:21 UTC. Data © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). The digest and individual way versions are recorded in `nameRevisions.mjs`.

The importer matched 37,047 game edges to named ways in the newer extract. Both projected endpoints must match to the centimetre used by the archive. Where the archive has way and node IDs these must match as well. Ambiguous matches are discarded. This added 58 missing labels and changed 190 others. The correction at Besim Imami applies to the adjoining Tomor Malasi segments, leaving the main stretch of Myslym Shyri intact. The planner and Free Protest walking labels use this check before any inset or clipping. The original traffic graph, route IDs and saves remain intact.

Post placement, the enamel finish, lettering, hardware and clock-tower artwork are original estimates. The data does not establish present-day municipal sign locations, exact lettering, or an inventory of every street outside the playable area. No Street View imagery is included.

## Coverage and spacing

The first 197 pairs keep the original conservative furniture exclusions. The infill pass adds 400 more pairs at real three- or four-arm junctions with two distinct names. Each blade follows a specific approach. Shared source nodes require the same coordinates. The older central map uses matching endpoints because it lacks node IDs. The planner checks angles, street continuity, spacing and room for the blades.

Individual posts cover short lanes and long stretches, including named public walking ways. The planner excludes unnamed, private, closed, covered, elevated and underground routes, as well as motorways and selected links. It places the shortest groups first and looks for gaps on longer streets. The narrow-verge pass samples the oriented blade across its full length. Reserved sites include buildings, carriageways, paths, walls, water, trees, stops, traffic signs and directional boards. A long edge can carry multiple posts with different offsets in its identifiers.

Of 37,613 eligible segment midpoints, 37,594 have a matching sign within 90 m. The 19 remaining gaps are on Sami Frashëri (9), Gjergj Bubani (5), Kodra e Diellit (2), Abdyl Frashëri (1), Shyqyri Bërxolli (1) and Mërgimi (1). The last includes a detached 7 m service segment. These streets have signs elsewhere. These figures measure proximity in the placement plan. Camera angle, distance, obstructions, the battery setting and the race ribbon can further limit visibility in play.

## Rendering

The shared layer replaces the two mode-specific samples, including a truncated text sprite. Two instanced draws reuse one 768 × 768 atlas. Long names can span two lines. Rear faces preserve reading order. Normal quality selects up to 12 posts and 16 blades within 90 m. Battery mode selects up to six posts and eight blades within 54 m. Paired corners get priority. Atlas slots survive changes in distance order. The nearby index refreshes on the shared quarter-second interval. The signs have no collision or traffic effects.

## Rebuilding

The optional name refresh needs Python with the `osmium` package and a local Albania PBF. The checked-in revisions suffice to rebuild the sign data without Python. Regenerate in this order so the later planners reserve space for earlier signs.

```sh
python3 webapp/scripts/import-tirana-name-revisions.py /path/to/albania.osm.pbf
node webapp/src/games/tirana-street-detail/compileJunctionNames.mjs
node webapp/src/games/tirana-street-detail/urbanSignsCompile.mjs
node webapp/src/games/tirana-street-detail/guideSignsCompile.mjs
node webapp/src/games/tirana-street-detail/compileStreetNames.mjs
node --test --test-isolation=none test/tirana{JunctionNames,StreetNames,UrbanSigns,GuideSigns}.test.mjs
npm run test:navigation --prefix webapp -- JunctionNames UrbanSigns GuideSigns AddressPlaques
```
