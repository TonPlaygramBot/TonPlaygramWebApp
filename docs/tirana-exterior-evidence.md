# Tirana exterior review · 14 December 2026

## What the data establishes

The review compares closed OSM ways on the stored neighbourhood map against
[Geofabrik Albania](https://download.geofabrik.de/europe/albania.html), dated
2026-12-12T21:21:21Z. The input SHA-256 is
`93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.
Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
ODbL 1.0.

An exterior change requires the same way ID and every outline point in the
same order at the game's centimetre precision. The renderer checks the old
use, wall, roof and construction tags before applying a copy. Source records,
heights, outlines, movement and collision remain unchanged. Existing construction
records and storey corrections keep their separate review paths.

| Revised exterior | OSM way IDs |
| --- | --- |
| Hospital instead of generic residential treatment | 471788947, 471788948, 471788953, 471788956, 471788957 |
| Bridge instead of hospital | 1181852091, 1181852092 |
| Active works | 464136287, 1222372448, 1482331507 |
| Ruin | 1200007723 |
| Wall colour, part or sheeting tags | 1366700920, 1414079432, 1529330668 |

Changes to 407713431, 478273057, 478498100, 1090286848, 1134751980 and
1352781470 are withheld because their outlines differ. A classification such
as hospital only determines which game treatment is appropriate. It provides
no evidence of actual window placement.

## Texture and geometry checks

On the 32,522 ordinary streamed neighbourhood outlines after dedicated,
authored and landmark exclusions, the previous axis projection compressed
the horizontal texture coordinate by more than 10% on 76,011 of 203,434
wall segments of at least 10 cm. Those segments belong to 14,241 buildings.
The corrected UVs use the wall tangent for each metre, including courtyard
walls. The roof projection stays horizontal. Both the batched renderer and
the extruded fallback use the same function.

29 mapped roof tones now remain visible on both shell passes. Previously the
distant shell used the wall tone and the close pass covered it with concrete.
Tagged sloping roofs lose the inferred flat-top parapet. Separate authored
roof meshes remain in place. This change does not infer roof pitches.

189 tagged roof-only, ruin, bridge, garage and greenhouse outlines in the
same inventory are excluded from ordinary near residential glass. The
distant pass already excluded these types. Existing solid collision shells
remain in place, so a canopy is still not guaranteed to be walkable.
The four reviewed central multipolygons keep their street floor free of
generic window rows so the shop renderer can own those openings.

## Corner of Qemal Stafa and the avenue

The two street-facing returns on [way 682795211](https://www.openstreetmap.org/way/682795211/history/5)
meet at the projected point (206.37, −290.24). This is a separate ten-level
record next to the four nine-storey buildings. The 32 m game estimate is
unchanged. The shared reference model keeps the shop layer and uses narrow
dark glass panes and charcoal piers with horizontal joints above the shops.

* [Panoramax, IrdiIs, 13 February 2026](https://panoramax.xyz/#pic=38a69f68-5961-45b6-8c00-c477e61f3d3d),
  CC BY-SA 4.0, shows the two faces across the junction, the Qemal Stafa
  street sign and the dark finish.
* [KartaView photograph 1289948781](https://api.kartaview.org/2.0/photo/1289948781/)
  from 2020 corroborates the glazed return and panelled piers above the
  Auto Rental Ami frontage. It is used for visual context only. The camera
  GPS is unsuitable for positioning the wall or deciding the current tenant.

The cladding from 3.7 to 9.55 m and the lengths of the two glass runs are
visual fits. The reference does not establish upper-floor treatment. Ordinary
game bays remain there. No photograph, advertising texture or sign was copied.
The 2020 courtyard photographs lack a reliable camera direction, so no colour
or individual balcony has been assigned to a specific nine-storey tower from
them.

## Reproduction

From the repository root, with pyosmium and an existing Albania extract,
regenerate the review and compare the exact table.

```sh
python3 webapp/scripts/tirana/extract_exterior_revisions.py /path/to/albania.osm.pbf > /tmp/tirana-exteriors.mjs
diff -u webapp/src/games/tirana-neighbourhood/exteriorRevisions.mjs /tmp/tirana-exteriors.mjs
node --test --test-isolation=none test/tiranaMobileWorldUpgrade.test.cjs test/tiranaDistrictStartup.test.cjs
npm run test:navigation --prefix webapp -- exteriorRevisions.navigation QemalStafaCorner.navigation --minWorkers=1 --maxWorkers=1
```
