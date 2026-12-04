# Shared city mapped boundary batch

This is a **generated candidate dataset**, not a runtime layer or live release.
Adds source-aligned strips from the existing September 12, 2026 urban archive
(1,034 mapped fence/wall ways of these two types; not a census). No parcel or
yard skeleton is inferred. Stable source way/edge IDs are carried per row.

- Source: existing checked-in `assets-source/tirana-urban` archive and its
  SHA-256 parts manifest, with the full archive SHA pinned in both build stages.
  © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
  Open Database License 1.0. Generated data is distributed under the same terms.
- Positive context means the existing mapped line is within 24 m of a tagged
  dwelling edge or 3 m of a mapped public-park edge. It does not establish
  ownership, a precise visual match, or the existence of an unmapped boundary.
  Wall/fence forms and heights without supported tags are original estimates.
- Source gates and access openings are carved, never reconstructed. No access
  objects are generated. Conservative exclusion of tagged restricted/hazard
  lines plus a 75 m buffer around mapped sensitive-site features; large power
  transmission spans are not misinterpreted as entire facilities.
- Exact both-world building, water, road and pedestrian clearance is required,
  with established wall duplicate checks and all active Racing ribbons
  considered at compile time, not just a sampled set of races. Runtime can
  recheck both existing clearance and the selected race ribbon. Full render
  width must fit within the compiled geometry envelope (`depth + 0.055m`).
- Budget: at most 30 new panels per existing 72m stream cell and 2,500 total.
  Stable round-robin across cells is used before the global cap.

Outcome against base `1f6d21e`: 137 fence and four additional wall source ways
yielded 1,063 eligible source-aligned spans before geometry clearance.
The shortlist retains 499 fence panels along 70 ways and 15 masonry panels
along three additional ways, across 119 stream cells (3,343.66 m total).
The 390 older wall panels are not counted. These are verified map-data
shortlists, not verified individual façades, gates, or all Tirana.

```sh
PYTHONDONTWRITEBYTECODE=1 python webapp/scripts/build-tirana-mapped-boundaries.py /tmp/tirana-boundaries.json
node webapp/scripts/compile-tirana-mapped-boundaries.mjs /tmp/tirana-boundaries.json
PYTHONDONTWRITEBYTECODE=1 python test/tirana_ordinary_boundary_source_test.py
node --test test/tiranaMappedOrdinaryBoundaries.test.mjs
```
