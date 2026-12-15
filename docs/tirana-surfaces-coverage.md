# Tirana 27 and Tirana Racing Streets surface inventory

The two games share **34,061 building records and 99,544 road and path rows**. Only 36 building records specify a wall material. The road data carries 80,392 surface values before local reviews and 86,392 afterwards. Most facade materials therefore come from visual rules and architectural models.

Run the [offline audit](../webapp/scripts/audit-tirana-surfaces.mjs) from the repository root with Node 24 and the webapp dependencies installed.

```sh
node webapp/scripts/audit-tirana-surfaces.mjs
```

The script checks both world adapters for identical origin, bounds, buildings, roads, plazas, parks and water layers. Its JSON includes every finish ID, tag value, zone and district sample. The counts describe inputs to rendering before clipping, streaming distance, overlap, generated sidewalks and race overlays. They do not measure visible area, material accuracy or frame rate.

## Shared map

Tirana 27 loads `tiranastreets-november/shared/world.mjs`. Racing loads `kartroyale/racingWorld.mjs` through `tiranastreets/shared/world.mjs`. Both use the same urban base. The rectangle spans 8.6 × 6.6 km (56.76 km² including open land) from (−5000, −3500) to (3600, 3100). X runs east and Z south in metres from 41.3275° N, 19.8188° E.

| Input | Buildings in crop | Road rows in crop | Road rows added |
| --- | ---: | ---: | ---: |
| Central map | 1,377 | 8,265 | 8,265 |
| Neighbourhood archive | 32,568 | 99,543 | 91,279 |
| Eastern archive | 0 | 675 | 0 |
| Additional building records | 116 | — | — |

The neighbourhood and eastern archives start with 44,543 and 1,821 buildings and 127,143 and 31,508 road rows respectively. Overlap explains the smaller road contribution after merging. The combined world has 48 building records flagged as parts, 99,513 distinct segments when direction is ignored and layer, bridge and tunnel flags are retained, 1,529 nonempty street labels and 246 occupied 500 m cells by road midpoint.

The world includes 160 park records, 3 plaza rings, 2,146 water records and 81 water areas. Of 1,376 neighbourhood polygons, 377 lie wholly inside the central rectangle and are skipped there by `MappedNeighbourhood`. The remaining candidates include 251 pitches, 14 marketplaces, 7 covered reservoirs and 727 other polygons. These layers can overlap.

## Building finishes

The world carries `building:material` values for 19 brick, 6 stone, 3 concrete, 3 steel, 2 plaster, 2 metal and 1 glass records. No world record carries `roof:material`. The shared neighbourhood renderer has 32,522 ordinary candidates after excluding dedicated models and access sites. On these records the exterior selectors return the following wall classes.

| Class IDs | Wall finish | Records |
| --- | --- | ---: |
| 0 | Default or protected | 1,080 |
| 1, 2, 3 | Brick, plaster, concrete | 18, 2, 3 |
| 4, 5, 6 | Representative housing, retail, generic civilian | 3,820, 325, 27,187 |
| 7, 8 | Hillside plaster, Todi stucco | 52, 2 |
| 9 | Source or reviewed tone | 19 |
| 10, 11, 12, 13 | Glass, metal, stone, sheeting | 1, 5, 6, 2 |

On roofs 29 candidates select a colour and 32,493 retain class 0. Classes include reviewed overrides, so they can differ from raw tags.

In the centre, `cityBaseRenderer.buildBlocks` has 1,416 generic shell candidates for Tirana 27. Four use dedicated property groups. The remaining 1,412 background shells use eight material slots grouped into concrete (518), modern concrete (347), light stucco (381) and blue plaster (166). Racing's `FpsCity` has 1,415 such candidates, all shared, using tinted `plastered_wall_02` and `rough_concrete` roof caps. Racing handles building `885643061` as a native landmark. Dedicated architecture and supplementary volumes have their own handling.

## Road and path finishes

`reviewedSurface` matches 6,489 rows, including rows already carrying a surface. The largest effective groups are asphalt (47,279), concrete (12,052), paving stones (11,854) and compacted (7,910). For rows of positive width outside bridges and tunnels the script applies `streetSurfaceStyle`, then `asphaltFinish` or `pavementFinish`. The two batches reuse IDs. A further 39,069 carriageway rows qualify for wear bands.

| Finish ID | Carriageway | Explicit path | Family |
| --- | ---: | ---: | --- |
| 0 | 13,989 | 9,851 | Generic base |
| 1–18 | 3,911 | 47 | Named corridors and special finishes |
| 19 | 6,843 | 3,435 | Concrete |
| 20 | 9,520 | 2,661 | Aggregate |
| 21 | 2,535 | 223 | Paving |
| 22 | 11 | 1,450 | Herringbone on roads, steps on paths |
| 23–25 | 19,357 | 0 | Residential, driveways and parking |
| 26–31 | 14,097 | 10,224 | Road wear variants or path asphalt, setts, pavers and pebblestone |
| Total | 70,263 | 27,891 | 98,154 eligible rows |

## Palette zones

The [palette selector](../webapp/src/games/tirana-neighbourhood/districtBuildingPalette.mjs) assigns each position to the strongest of 12 named anchors or one of four directional backgrounds. The audit applies the same partition to road midpoints for comparison. A zone name describes an art decision. Buildings may have protected finishes, and roads have independent material rules.

Both tables count building records, records with a wall tag, all road and path rows, rows with an effective surface, eligible ground rows and ground rows using finish 0. A generic base can have a valid surface tag.

| Zone | Buildings | Wall tag | Roads | Surface | Ground | Finish 0 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ali-demi | 866 | 0 | 3,186 | 3,073 | 3,137 | 681 |
| allias | 2,250 | 0 | 4,173 | 3,536 | 4,095 | 1,004 |
| astir | 2,807 | 3 | 8,397 | 7,528 | 8,148 | 1,681 |
| blloku | 605 | 0 | 3,776 | 2,902 | 3,735 | 1,189 |
| brryli | 248 | 1 | 1,216 | 1,154 | 1,195 | 414 |
| east | 3,911 | 18 | 10,493 | 9,798 | 10,362 | 1,667 |
| kinostudio | 1,184 | 0 | 6,649 | 5,807 | 6,559 | 2,030 |
| kodra-priftit | 51 | 0 | 188 | 166 | 188 | 17 |
| kombinat | 2,394 | 0 | 5,987 | 4,741 | 5,939 | 1,445 |
| north | 7,724 | 0 | 10,923 | 9,518 | 10,823 | 2,293 |
| pazari | 853 | 1 | 2,291 | 2,027 | 2,262 | 690 |
| qendra | 194 | 0 | 1,781 | 855 | 1,767 | 985 |
| sauk | 565 | 1 | 3,080 | 2,866 | 2,992 | 633 |
| selita | 1,216 | 0 | 9,623 | 8,146 | 9,495 | 2,428 |
| south | 1,315 | 7 | 7,979 | 6,690 | 7,921 | 2,380 |
| west | 7,878 | 5 | 19,802 | 17,585 | 19,536 | 4,303 |
| **Total** | 34,061 | 36 | 99,544 | 86,392 | 98,154 | 23,840 |

## District and camera samples

The archive contains 60 named district points, including 11 municipal unit labels. These samples count records within 250 m of a point using the mean of each footprint's outer vertices or the road midpoint. Circles may overlap and extend beyond the cropped map, especially at Sauk. District labels and palette anchors have independent coordinates.

| Sample | X, Z (m) | Buildings | Wall tag | Roads | Surface | Ground | Finish 0 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Qendra | -54.03, -199.7 | 56 | 0 | 893 | 251 | 887 | 680 |
| Kavajës camera | -726.1, -41.5 | 148 | 0 | 572 | 497 | 567 | 142 |
| 21 Dhjetori | -1284.6, 186.83 | 124 | 0 | 639 | 583 | 626 | 170 |
| Kompleksi Delijorgji | -2094.86, 581.6 | 100 | 0 | 664 | 580 | 652 | 115 |
| Astir | -2979.58, -185.45 | 161 | 0 | 827 | 752 | 805 | 176 |
| Astir camera | -3010.17, -774.6 | 100 | 0 | 583 | 554 | 558 | 121 |
| Blloku | -228.52, 686.48 | 150 | 0 | 547 | 345 | 542 | 209 |
| Ali Demi | 1715.7, -21.04 | 142 | 0 | 443 | 410 | 436 | 86 |
| Lapraka | -2475.23, -1834.22 | 128 | 3 | 369 | 336 | 369 | 147 |
| Kombinat | -4691.88, 1735.94 | 122 | 0 | 291 | 272 | 290 | 60 |
| Kinostudio | 2454.75, -2054.09 | 58 | 0 | 540 | 449 | 537 | 149 |
| Sauk | 1114.01, 3011.5 | 43 | 0 | 111 | 108 | 111 | 22 |

The exact street label `Rruga e Kavajës` spans 232 rows across the map. Of those, 217 have an effective surface and all 230 eligible rows select a nonzero finish. The [21 Dhjetori](https://www.openstreetmap.org/node/6298022016) sample includes nearby side streets and paths too.

The map uses archived data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the [ODbL](../webapp/src/games/tirana-city-source/DATA-LICENSE.md). The crop, local edits and procedural materials limit comparisons with present conditions. See the [street reviews](tirana-current-street-surfaces.md) and [exterior evidence](tirana-exterior-evidence.md) for the scope of individual updates.
