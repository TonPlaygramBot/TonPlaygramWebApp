# Source-tagged traffic controls for Tirana Streets solo

Source coordinates: OpenStreetMap contributors, ODbL 1.0
(<https://www.openstreetmap.org/copyright>). The node IDs are OpenStreetMap IDs.
This pass checks the archived neighborhood and eastern extracts already shipped
under assets-source, plus OSM 0.6 map bbox extracts reviewed for Laprakë, Kombinat,
Don Bosko and Kinostudio. The runtime excerpt keeps the raw node version where
present, tags, position in the existing metre datum, and source archive.
Archive checksums are next to that data. Source extracts are not a live survey.

Only highway=traffic_signals nodes with a unique, usable inbound road leg
matching an explicit traffic_signals:direction tag become active. The node is
the controller position; exact pole locations, hardware, turn phases, cycle
lengths and timings are not surveyed. Pole positions use the checked roadside
offset, and phases are for the game only.

The 64 existing simulated controls continue to enforce their legacy timings
outside vetted coverage. Their lenses now use the same gameplay clock as new
controls. Additional mapped casings lacking an unambiguous active binding are
not animated in solo; unsupported directional readings are not invented. No
online map requests, new materials, or path or traffic-rule changes in Racing.

## December street controls and walked collision footprints

The Geofabrik Albania extract of 12 December 2026 supplied 319 control nodes
and 10,542 individual tree nodes in the playable bounds after the input
filters. OpenStreetMap contributors, ODbL 1.0. The extract digest is
`93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.
Coordinates use the original city origin and scale. These additions use map
evidence only. No Street View or field verification is implied.

* 53 additional directional controls now resolve to a matching inbound road
  endpoint within 0.6 m. They join the original 25 source-backed controls.
  Examples include Kavajës, Dibrës, Llazi Miho, Don Bosko, Dritan Hoxha,
  Siri Kodra and Bulevardi i Ri. The retained road data supply 32 names.
  There are also unnamed segments. The road node is sourced, while the
  roadside mount, direction of the model and timings are game constructs.
  New controls stay clear of simulated junctions, preserving their sequence.
* 25 existing trees, mostly around Skanderbeg Square and the Palace of
  Culture, use the newer coordinates for the same node IDs. One additional
  mapped tree joins the shared canopy. Original dimensions are retained on
  corrected trees. New trees without measurements use existing asset defaults.
  Trees with uncertain or conflicting positions are left alone.
* Career and Battle Royale now use narrow, ground-relative movement and
  line-of-sight colliders for 8,007 mapped trunks and 190 signal posts.
  Only the stems are solid. Crowns and signal heads are excluded. This pass
  skips adjusted verge positions, bank trees with special seating, inferred
  canopies and hardware that conflicts with paths, crossings, water, mapped
  barriers, parking or street furniture. Suppression affects the new
  collision layer only. These posts cannot act as roofs or breakable walls.
  Active and passive signals have the same ownership rules as the renderer.

### Regeneration

Use Python 3.11 or newer with `osmium` installed and the matching OSM PBF.
Run from the repository root with Node 24. The temporary JSON is offline
input and is not served to the game.

```sh
python webapp/scripts/extract-tirana-trunks-and-signals.py albania-261212.osm.pbf /tmp/tirana-street-nodes.json
node webapp/scripts/tirana/compileStreetNodes.mjs /tmp/tirana-street-nodes.json --check
node webapp/scripts/tirana/compileStemClearance.mjs --check
node --test --test-isolation=none test/tiranaMappedStemAccess.test.mjs test/tiranaVerifiedSignals.test.mjs
```

Omit `--check` on both compilation commands to update generated data.
Rebuild the clearance mask after changes to parent tree, road, signal,
fixture, walkway and perimeter layers.
