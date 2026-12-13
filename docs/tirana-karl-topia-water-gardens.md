# Zogu i Zi and the Rruga e Durrësit gardens

Tirana 27 and Racing previously placed two different fountains inside the same roundabout. The animated layer in `ParkAttractions` and static layer in `UrbanJunctionDetails` each created a basin, edging, lawn and jets. The shared junction layer now owns the whole Karl Topia island. Both games pass their simulation clock and the racing ribbon still excludes the entire island.

## Karl Topia

The island uses the 29 connected edges of seven OpenStreetMap ways listed in `junctionLandmarks.mjs`. The polygon centroid is approximately (−1204.22, −615.09) in game metres. The nearest at-grade lane edge is 30.19 metres from this point. A 23 metre radius apron fits inside mapped grass way [457941832](https://www.openstreetmap.org/way/457941832). The site is skipped if the loop is missing, broken or obstructed. The centroids of individual road arcs would place the fountain in traffic.

The [existing review](tirana-street-view-coverage.md) records greenery, jets and a cobbled rim. The [contractor project page](https://www.iknshpk.al/en/surveillance-reconception-fountain-zogu-i-zi-tirana) is the project's existing fountain reference. Three courses of staggered stone, a low scalloped hedge, a ring of perennials, raised pool coping and sixteen animated water streams are original visual interpretations. The island renders in four batches with 3,840 triangles including spray. There are no downloaded images or reproductions of the sculpture.

## Rruga e Durrësit

* The second basin follows the 14 distinct vertices of [OSM fountain way 657621681](https://www.openstreetmap.org/way/657621681) in [Sheshi Adem Jashari](https://www.openstreetmap.org/way/657621678). Its old automatically placed bench was inside the basin. The same bench now sits at (−935.5, −462), within the park. A low stone pad keeps the memorial location clear. The sculpture is omitted. The timber furniture, coping finish and ten narrow jets are artistic estimates.
* Forty low groups of perennials in three batches follow grass ways 577027565, 577027568 and 457941831, parks 674420804 and 657621678, and garden 832248060 by the eastern end. Locations and sizes were chosen inside measured boundaries to leave the game paths, lamps, streets and bench positions clear. Individual plants were not surveyed.
* The animated streams, spray and landing rings reuse one mutable vertex buffer per basin. Animation is capped at 20 updates per second nearby and 8 in battery mode, and sleeps beyond 214 or 99 metres respectively. The race exclusion is tested per pond and per planting group. Existing traffic, navigation, collision, terrain and lamp data remain in place.

Coordinates come from the local Albania extract of 2026-12-12 21:21 UTC and the existing gameplay archive. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. No new Street View coverage or on-device performance measurement is claimed.

## Verification

Use `node --test --test-isolation=none --test-concurrency=1 test/tiranaDurresGardens.test.mjs test/tiranaParkAttractions.test.mjs test/tiranaJunctionLandmarks.test.cjs` to check the mapped geometry, neighbouring lanes, furnishing positions and the original junction contracts. Run `npm run test:navigation --prefix webapp -- DurresGardens --maxWorkers=1 --minWorkers=1` for Three.js animation, culling, race exclusion and disposal.

In a local renderer, try (−1156, 3.1, −587) looking toward (−1204.22, 1.7, −615.09), and (−930, 3, −487) looking toward (−928.7, 1, −471.695). Heights are relative to the local terrain. Street-level comparisons of the remaining approaches and business frontages are still pending.
