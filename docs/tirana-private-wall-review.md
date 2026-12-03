# Private house wall review: no inferred perimeters

Run `python webapp/scripts/audit-tirana-private-perimeter-walls.py` against
the existing pinned urban OSM archive. It verifies SHA-256 for all parts and
the entire archive, then independently enumerates real mapped masonry ways
and exact shared gate node IDs. It excludes explicit non-house uses, linked
parking aisles and customer/delivery entrances. A gate must be within 25 m of
an explicitly tagged house edge to enter the public-view review queue. The
tool includes evidence of a topologically connected service driveway when
mapped, but it does not infer or create one.

Only a dated, public street-facing view showing a house frontage, the actual
wall, and its entrance can support the next modeling step. An unavailable or
inconclusive view remains unreviewed. Do not use parcel lines, inferred
heights, shared parking aisles, or the mere presence of a gate as evidence of
private house enclosure. Use only geometries licensed for republishing;
Street View can be checked by hand, not traced or copied.

Initial archive review found 270 mapped wall ways, 78 with exact shared
gate nodes, and 61 with explicitly non-house use. Just two gate nodes were
near tagged houses and free of detected parking-aisle conflicts. Neither
had a mapped topologically connected driveway. They are review candidates,
not evidence of two verified private enclosures. No game runtime changes.


## Manual public-view spot checks

- **Rruga Halim Xhelo**: intended local camera unavailable. Viewer snapped to
  a September 2020 image over 800 metres away, unusable for this wall. The
  map also shows this candidate as a short pedestrian gateway; its short
  mapped line cannot justify a solid wall. **No reliable coverage.**
- **Rruga Shemsi Haka / Dali Ndreu**: June 2026 panorama
  `KDl3UCK88PjZTX5-TFhS1g`, about 15 metres southwest of the mapped candidate,
  shows street-facing tan masonry, a narrow foot passage and a small gray
  gate deeper in. The view did not identify the exact gate as the mapped one
  or link the wall unambiguously to a private house. **Inconclusive.**
- **Rruga Vedat Kokona**: not a qualifying candidate. The gate joins a mapped
  paved service way tagged `service=parking_aisle`, not a confirmed house
  driveway. Nothing was placed.

Verified private-house properties and production changes remain zero.
