# Mapped gate centres in Tirana 27 and Racing

The games now show **41 additional open gates across 40 streaming cells** and 24 one-kilometre map squares. All 41 centres correspond to a `barrier=gate` node with the same ID, coordinates and tags in two OpenStreetMap extracts. An example on the east side of the city is [node 2606857075](https://www.openstreetmap.org/node/2606857075), at game coordinates (1672.15, 126.16). The [existing estimated yard entrances](tirana-residential-infill.md) remain separate.

The source confirms a gate position. Ownership, dimensions, appearance, opening direction and the current state of each gate are unknown. In this batch the game places paired, folded metal leaves across the direction of the linked street or path. The opening spans 8.8 m at 40 service road sites, including the game's paving on both sides, and 4.32 m at one pedestrian site. Each pier and folded leaf occupies 1.05 m along the flank. A gate adds no walls, driveway, collision, access rules or navigation changes.

## Selection and verification

The offline extraction considers the September 12, 2026 urban archive and the December 12, 2026 [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) pinned in the [mapped wall importer](tirana-residential-perimeter-walls.md). These are two snapshots of one database. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The generated table carries the OSM node ID plus 2³² as its rendering seed to keep it distinct from the 32-bit house hashes.

- A candidate must be within 24 m of a mapped dwelling edge, within 55 m of a residential or living street, or inside mapped residential land use. This includes shared entrances and other uses in residential areas.
- The extractor excludes restricted access tags, sensitive site buffers, ambiguous directions and other gate types such as lifting barriers. It identified 193 candidates before game clearance.
- Placement tests both folded leaves against both city models for pavement, road, water and building clearance. The entire span must clear the existing yard and boundary layers, selected fixtures and the 20 stock circuits. Custom tracks can suppress the pair when its cell loads.
- The shared yard renderer batches gates by 72 m cell and reuses the same geometry and materials at both detail levels as the compact yard gates. The existing cell loading limit stays in effect.

Run after generating the mapped boundaries, including the courtyard panels. The first command requires pyosmium and the pinned PBF. The tests use the checked-in data.

```sh
python3 webapp/scripts/extract-tirana-yard-gates.py albania.osm.pbf /tmp/tirana-gates.json
node webapp/scripts/compile-tirana-yard-gates.mjs /tmp/tirana-gates.json
python3 test/tirana_mapped_gate_source_test.py
node --test --test-isolation=none test/tiranaResidentialInfillClearance.test.mjs test/tiranaResidentialInfillRendering.test.cjs test/tiranaResidentialYardStreaming.test.cjs
```
