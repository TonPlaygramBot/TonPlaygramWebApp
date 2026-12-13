# Outdoor sports grounds in Tirana 27 and Racing

The shared GroundDetailLayer now draws the markings and fittings of outdoor sports grounds. The court surfaces are scenery. They do not change movement, ball physics, street collisions, driving routes or access to the city. The playable training games remain accessible through their own lobbies.

## Map source and selection

The input is the 12 December 2026 Albania extract from [Geofabrik](https://download.geofabrik.de/europe/albania.html), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The extractor verifies SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. The offline catalogue preserves the way IDs, sport, optional surface and projected outer vertices. Only the fitted records ship to the renderer.

Of the 311 closed pitch outlines with at least three distinct mapped vertices in the inspected terrain rectangle, 227 passed the source filter for the five individual sport tags, ground level and outdoor use. Multi-sport, unclassified, rooftop, covered and indoor sites were excluded. The fitter retained 198 rectangles. For each way it chooses a compact oriented envelope and tests smaller rectangles against the actual boundary. It checks clearance from paths, buildings, rivers, water areas, common tree and fixture data, play equipment and already assigned courts. A polygon with insufficient clear area is skipped.

| Sport | Terrain catalogue | Centres in the playable urban cut |
| --- | ---: | ---: |
| Football | 87 | 77 |
| Basketball | 65 | 57 |
| Tennis | 28 | 25 |
| Volleyball | 16 | 14 |
| Beach volleyball | 2 | 2 |
| Total | 198 | 175 |

The outer records support views beyond the cut. They do not extend the playable boundary. Each race can exclude more sites. The source data does not establish public access or current condition. The artwork approximates paint, court proportions, equipment, finishes, net sag and wear. No individual facility was checked against current street imagery.

## Cost and lifecycle

At most 18 grounds are drawn within 340 m, or eight within 170 m on battery. Each court uses a single shared floor geometry. The sport and surface select one of up to seven lazily drawn 512 × 1024 paint textures. Each variant is batched, as are four fitting shapes. The thin box edges close the step down to the local ground. Equipment has a shorter visibility distance, no battery shadows, and its own dimensions independent of the court length. Grass tufts and race garden fill avoid the fitted rectangles. A route overlap omits the entire site. The layer disposes its four kit buffers, shared floor, instance buffers, paint textures and materials on teardown.

The city sky shares a deterministic 128 × 128 single-channel density tile between game sessions on the CPU. Each atmosphere owns and releases its GPU texture. The shader filters the cloud field toward the horizon and adds a second drifting layer outside battery mode. The existing presentation clock and sun direction drive a day gradient, low sun, evening cloud colour and an illustrative moon. This keeps the existing sky draw and does not add a light, network request or simulation clock. The lunar position is an artistic choice.

## Reproduction

Use Python 3.11 or later with pyosmium installed. Run the following in the repository root. To rebuild the catalogues from the same source, omit the two check flags.

```sh
python3 webapp/scripts/extract-tirana-courts.py /path/to/albania.osm.pbf --check
node webapp/scripts/fit-tirana-courts.mjs --check
node --test test/tiranaCourts.test.mjs test/tiranaEnvironment.test.mjs test/tiranaUrbanDaylight.test.mjs
npm run test:navigation --prefix webapp -- MappedCourts MappedParkLife GroundCover WetStreetPresentation --maxWorkers=1 --minWorkers=1
```
