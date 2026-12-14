# Tirana residential boundaries in Tirana 27 and Racing

The games share the same offline placement and streamed scenery. The projected building geometry comes from the game's existing map snapshots, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The derived data is available under the same licence. No additional imagery or external requests are needed at runtime.

## Coverage in this snapshot

The offline pass checks 34,061 building records. The compact layer has 54,311 new spans at 15,736 sites, with 7,114 new open gates. These include 2,409 extensions to prior frontages, 730 of which now have a full perimeter. The new layer covers 68 one-kilometre cells and references 1,053 distinct street names. The [base layer](tirana-residential-street-pass.md) retains 5,736 gates.

| Scope | Any boundary before → after | With gate before → after | Full perimeter before → after |
| --- | ---: | ---: | ---: |
| Combined scenery, including inferred low-rise shells | 5,736 → 19,063 | 5,736 → 12,850 | 3,320 → 6,673 |
| Within 567 distinct house-tagged sites | 195 → 558 | 195 → 356 | 125 → 206 |

The nine house-tagged sites without residential rows have twelve mapped commercial frontages between them. One also belongs to the institution registry. These are kept open. Among the remaining 558, 206 are enclosed, 150 have a gate with a partial perimeter and 202 have side or rear sections alone. More enclosure would require better information about shared access and clearances. Of the additional or extended sites, 15,105 are inferred generic shells, 198 are broader residential types and 433 have distinct house tags.

The earlier map refresh in `acca560` added two base driveways. Gate and arbour regression counts now describe that checked-in data. The tests still verify the actual passage and geometry budgets.

## What was checked

The update checks the entire city model. A house tag establishes a building type. It says nothing about the precise position of an enclosure, its material or the existence of a private entrance. These additional boundaries are estimates for the game. The separate layers of mapped walls, fences and gates retain priority.

- The house audit counts house, detached, semidetached house, villa, terrace and bungalow tags after rejecting non-ground, ambiguous and non-residential features. A missing tag is recovered from the source archive only if the reviewed footprint version and every projected vertex match. A current explicit tag wins.
- A broader residential building or an unspecified low-rise shell must pass the original size, shape, height and use filters. A generic shell also requires a nearby residential or living street. It may still have another use. A separate check against the game's shop layers protects active storefronts on house-tagged buildings.
- The base kit provides planted entrances, roofs and gates. Its packed data is unchanged. The infill pass preserves complete yards and joins return walls to the endpoints of existing frontage-only walls. At new entrances, the two folded metal leaves stay on opposite flanks, with 1.42–3.14 m clear between them. Gate positions are visual openings. No collision, door interaction, navigation or driving rules change.
- The planner tries the local house axes, street alignments and progressively narrower offsets. A full perimeter requires a free interior and an open route to the street. Where this fails it tries shorter runs or a narrower frontage. An isolated or unusually sized house can receive short side sections parallel to its exterior walls while its facing side stays open. A failed clearance check leaves a gap.
- Building shells, street margins, paving, paths, water, protected areas, mapped barriers, existing yards and approaches, selected fixtures and the 20 racing circuits constrain placement. The algorithm rechecks the resulting centimetre-rounded segments. In both worlds a custom course can additionally suppress the whole yard when a return crosses its ribbon.

## Reference checks

Street photographs by IrdiIs on Panoramax, CC BY-SA 4.0, were reviewed for proportions, finish and colour. Examples include the [plastered base with a red gate](https://panoramax.xyz/#pic=4c1b80db-f8aa-4b75-8c86-fe411fd31853) and [green metalwork in Ali Demi](https://panoramax.xyz/#pic=e5541c34-77e8-429d-8eb5-d647291125bf) on 12 February 2026, [Laprakë's grey barred gate and stone piers](https://panoramax.xyz/#pic=fafef9ee-97f0-4c12-82a8-5f49a7dd152f) on 17 February and [solid lower panels and railings near Todi Shkurti](https://panoramax.xyz/#pic=b0b44cdd-28af-4378-92e9-b7580ee42ac9) on 24 February. No photographs are embedded.

Esri World Imagery samples in [Ali Demi](https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/97970/145519), [Laprakë](https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/97951/145485) and [Todi Shkurti](https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/18/97973/145519) illustrate irregular roof groups and narrow alleys. They were used for visual context. Coordinates are derived from the project data. Google Street View requested a CAPTCHA during this review. The [prior July Street View observation on Hekuran Mara](tirana-petro-todi-2026-aerial-review.md) provides additional context. No citywide street photography survey is claimed.

## Runtime

The new rows use the existing 72 m cells and stream budget. All sides of a property use a single detail level. Long rails are divided into spans of at most 3 m before terrain deformation. Each visible cell containing compact gates adds one instanced gate batch with a shared geometry for its detail level. The enamel varies by house, while stone and brass keep their own colours. On eviction the cell releases its buffers. Shared gate geometry and material live until the layer is disposed. Infill does not duplicate the base gardens, roofs or doors.

## Reproduction

Run from the repository root after installing webapp dependencies. Regenerate the base kit first only if the map or placement inputs changed.

```sh
node webapp/scripts/tirana/compileYardInfill.mjs
node webapp/scripts/tirana/auditYardCoverage.mjs
node --test --test-isolation=none test/tiranaHouseSurvey.test.mjs test/tiranaYardInfill*.test.mjs test/tiranaYardGateArt.test.mjs test/tiranaResidentialInfill*.test.*js
```

The audit follows real endpoint joins in the decoded data. It counts a site as enclosed only for one continuous loop with a gate. A clipped wall, isolated return or open frontage is partial. The host total is the union of sites with rows in either version. Tiles use the first footprint vertex on the game grid. The infill generator's separate area statistic uses house centres.
