# Tirana: city-wide discrepancy queue (read-only)
Run from the repository root:
`node scripts/audit-tirana-city-cells.mjs > /tmp/tirana-city-audit.json`.
No game files, network access, or imagery are needed for the baseline. Cells are stable 250-by-250 game metre bins. Cell membership counts an object once at its envelope centre, or a road once at its segment midpoint (not physical coverage). Major-road counts include only explicitly classified raw segment records. The 923 populated cells describe the common game map, not the whole municipality or visually verified streets. The 28,699 documented one-storey placeholders indicate uncertain heights, not a count of errors or missing structures.

## Batch comparison
Optional input file: local JSON with `name`, `sourceUrl` (HTTPS provenance), independently confirmed `license`, `captureDate` (ISO date), the exact `worldOrigin` from the shared map, and `features:[{id, p:[[x,z],...], gameId?}]`. Reproject WGS84 into the game coordinates using the exact repo transform (see tirana-expansion/geography.mjs); no uncontrolled coordinate swaps. Preserve each source, acquisition date, polygon ID and license in a provenance record. Do not use Google-derived geometry or data. This script only detects possibly missing envelopes for review. Bounding boxes may overlap even when footprints do not; a nearby building does not prove a match. A point outside the renderer's box is separated; the rectangle does not independently certify built-world coverage. Never merge a function's output into production without polygon-level and visual review.

Potential inputs: refreshed OpenStreetMap, Microsoft Global ML Building Footprints (CDLA-Permissive 2.0; potentially older imagery by feature), and ASIG's updated cadastre where reuse rights and downloadable data are confirmed. Confirm when orthophoto pixels were captured for each inspected location, not just the release date. Do not count descendant vector datasets as independent corroboration. Use licensed/on-site street photos to establish geometry or build original textures; manually use Street View and Satellite as visual QA only. Don't save their pixels or batch-index their features.

## Verification gates
1. See if the existing renderer actually has the object (could have been hidden, culled or replaced by another layer).
2. Use an authorized mapped contour and dated independent aerial evidence. Classify missing, changed contour, possible duplicate, roof-only corroboration, or site uncertain.
3. Assign verified heights/storeys/frontage only if supported by independent evidence. Roof-only candidates can be retained as low-confidence exterior-volume proposals, not as certified façades.
4. Each 250 m cell has one owner. Visual QA by road side covers façades, business entrances, signs, foliage, furniture and crossings, with separate missing / not-visible / stale-coverage states. Record render checks for both games with no modifications to street paths, race checkpoints or collision until tested.
5. Publish only verified batches; report totals by status and class separately, never call assigned cells verified.

## Reproduced baseline at b346b19 / bf63481
923 populated cells; 34,028 building records; 28,699 documented height placeholders; 99,544 raw road segments (12,003 major-class). Six focused tests pass. This is baseline inventory, not a fresh census. In a separate controlled replay of 82 already documented roofs, withholding those records brought up 73 isolated candidates and 9 overlap reviews; with all 82 in the map none were reported as missing. Genuine external comparison and real visual checks remain pending.

## Evidence-ranked updates across the game map
For a newer snapshot use the entire in-game extent (not the administrative municipality), and preserve each source's coverage and capture date. A source can optionally supply numeric `heightMetres` or integer `buildingLevels` for the same documented building ID. Never transform source storeys into measured metres. Do not copy heights across neighboring building IDs or assume a one-storey placeholder is correct.

- **Footprint candidates:** no nearby game envelope enters review; an overlapping envelope without a stable ID remains ambiguous. Multiple game records sharing the same ID remain ambiguous rather than silently selecting one.
- **Existing outlines:** sample both boundaries for a documented same-ID match, including interior edge sample points, and compare area. Within 1 m sample deviation and 12% area delta is labeled compatible for screening, not proof of geometric or visual truth. Distinct, displaced and invalid geometry enter outline review.
- **Heights:** assess only compatible, unique linked footprints. Distinguish numeric source heights requiring review, source storeys, agreement and no independent height evidence. The queue never writes geometry or treats a source tag as surveyed.
- Sort cell packets by missing candidates first, then outline reviews and source-backed height reviews, then major-road exposure. Once confirmed in licensed data and on the ground, apply each reviewed batch to both games, preserve circulation/clearance, and record what is still uncertain. Facades and local street objects are verified separately in images or field observations and are never inferred from an outline.

## Reproduce the dated source preparation
Use GDAL's OSM driver with JSON tags (tested on GDAL 3.10.3) and Node. Download one [dated archive](https://download.geofabrik.de/europe/albania/) and compare its checksum before running. Example for the 1 December 2026 snapshot:

```sh
set -o pipefail
archive=/tmp/albania-261201.osm.pbf
url=https://download.geofabrik.de/europe/albania/albania-261201.osm.pbf
sha=e54cd9b3ccc8b4b9d4b67273ace324e343b8ee4afc88d28a9a6a112b44d595dd
printf '%s  %s\n' "$sha" "$archive" | sha256sum -c -
ogr2ogr -oo TAGS_FORMAT=JSON -f GeoJSONSeq /vsistdout/ "$archive" multipolygons -where 'building IS NOT NULL' |
  node scripts/prepare-tirana-osm-evidence.mjs 2026-12-01 "$url" "$sha" > /tmp/tirana-osm-evidence.json
node scripts/audit-tirana-city-cells.mjs /tmp/tirana-osm-evidence.json > /tmp/tirana-comparison.json
```

The preparer uses the game's canonical coordinate transform and crops by the current map envelope. It preserves stable OSM way IDs and optional metres/storeys without guessing at unsupported values; separately logs excluded relations, multi-component/courtyard geometry, malformed rings and outside features. The declared archive hash and computed exact input-sequence hash are recorded. This GDAL path emits simple exterior shells only; counts can differ from the initial direct PBF decoder where tags or complex rings are interpreted differently. Data: © OpenStreetMap contributors, ODbL 1.0. Do not use this preparer for Google imagery.

## Action ledger: 60 candidates from the direct PBF comparison
These are existing OpenStreetMap way IDs within the full modeled map, **not additions**, organized by review cell. A planner can open an item's ID at `https://www.openstreetmap.org/way/ID`. These resolved into the initial non-matching set with input date 2026-12-01. The ledger includes all clusters, not only the largest.

```text
1:11 1572368039 1572368040 1572368049 1572368050 1572368051 1572368052 1572368053 1572368054 1572368055 1572368056 1572368057 1572445871 1572445872 1572445873 1572445874 1572445875 1572445876 1572445877 1572445878 1572445879 1572445883
2:11 1572368041 1572368042 1572368043
0:11 1572445880 1572445881 1572445882
-8:8 1583953605 1583953607 1583953608
-12:11 1559971081 1559971082
-6:-1 1566603099 1568394095
-4:6 1568006554 1568006555
5:0 1576298693 1576298697
8:5 1576453673 1576453674
-8:9 1583953610 1583953611
0:-11 1558799740
-1:-11 1558799742
-12:12 1559971080
-12:10 1559971084
-1:-1 1564440176
-8:-7 1568500652
1:12 1572368037
4:11 1572368651
3:11 1572445870
-2:12 1572447333
0:12 1572447334
6:0 1576298698
4:2 1576299933
9:0 1576304104
-2:3 1576354362
6:2 1576453334
8:4 1576453676
-9:8 1583953606
```

Initial planar screen against all 99,544 game street/path records and 8,392 rendered ribbon quadrilaterals from 20 current Racing tracks:
- Road overlap hold: 1576304104, 1583953607, 1583953610.
- Additional road/path proximity within 2 m: 1572445871, 1572445872, 1568394095, 1576298697, 1572368037, 1576298698, 1576299933, 1576453676, 1583953606.
- No candidate within 2 m of a current Racing ribbon or the map border. This is a horizontal screen, not a game/collision pass; all 48 with no street proximity flag still need independent dated roof confirmation and spot checks in both renderers. Never add all remaining candidates simply because this screen did not flag them.


## Resolution log: December 3, 2026

[City infill #26258](https://github.com/TonPlaygramBot/TonPlaygramWebApp/pull/26258) incorporated 14 candidates from cell `1:11` in both worlds. [Roof review and provenance](tirana-south-roof-check.md) identifies the sources and the seven rows held. The 14 are exterior volumes using an explicit default height; confirmed façades, storeys, entrances and gameplay rendering are separate. Do not use this log as deployment verification.

Of 60 original candidates, 14 have been incorporated, seven were visually reviewed but held, and 39 have not completed visual review. Among the 39, three overlap road geometry and seven more sit within 2 m of a road/path; these ten remain held pending better alignment or source evidence. The remaining 29 have no flags in the initial planar screen but still need independent visual corroboration. The initial comparison is not a census of all missing buildings. Keep this footprint queue separate from the 219 same-ID outline reviews, the height work, and frontage/street-object QA.

[Skyline correction #26257](https://github.com/TonPlaygramBot/TonPlaygramWebApp/pull/26257) implements two source-backed heights in both worlds, keeping Downtown One's architect-published 140 m. These are height overrides on existing objects, not three new buildings.


### Follow-on visual review: six candidates in five cells (December 3)

The [ASIG 2026 aerial imagery](https://geoportal.asig.gov.al/geonetwork/srv/api/records/88e20038-8763-4bb1-9118-afa411fbdeb2) supports roofs near two reported mapped centers: 1568006554 (RGB tile 9/32047/33112) and 1576453334 (9/32041/33127). Pending exact boundary alignment and current source tags, not additions. No height can be established from this review.

Hold 1568006555 (obscured/adjacent roof, checked neighboring eastern tile), 1576298693 (roof-edge association uncertain), 1564440176 (trees and pale ground even after checking southern tile), and 1576354362 (unclear yard/ground, also checked northern tile). An inconclusive roof does not establish absence. Official OSM geometry requests did not return during this pass. No imagery copied/reused and no candidate published in this follow-on. The 39 not completed above now break down into six with this provisional visual record and 33 without this follow-on check.
