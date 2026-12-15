# Tirana 111 · Shared walls and street elevations

## Extent

Both streets worlds and Racing use the same 34,090 building footprints.
Run `node webapp/scripts/audit-tirana-mapped-heights.mjs` to compare their
heights and polygons. The [seven new height reviews](tirana-corridor-levels.md)
replace one-storey fallbacks with 38 visible storeys in total. There are
still 28,644 buildings using a fallback for unknown height. Some are likely
single-storey buildings. This number does not measure the number of errors.

The Selim Brahja house keeps the existing hipped roof. The four corners of
the original eaves must coincide with the footprint and the source eaves
height within 1 mm. We lift the roof by the change in wall height. The 2.7 m
rise from eaves to ridge is part of the existing model. It is not a survey
of the house. The residential yard export stayed byte-identical when rebuilt
after the seven height changes (5,736 sites and 15,696 panels).

## Joins across districts

The close-up facade kits and the distant building shell now use the same
index of paired OSM edges. The lookup key is the original starting vertex
of an oriented wall. Buildings close to one another across a path, or
overlapping the same side of an edge, do not qualify. The neighbouring
roof is measured relative to this building's own ground level. Elevated
neighbours with a gap at the base cannot mask the wall.

Run `node webapp/scripts/audit-tirana-wall-trim.mjs` for the inventory.
The current map has 3,586 joined faces on 2,148 buildings. Of these,
3,256 are fully covered. A lower roof can hide the entrance and some
windows while leaving the original upper rows exposed. The index is
created once per map and works if the other district is out of view.

Comparing nominal placements before and after the mask shows a net
reduction of 11,336 fixtures on 618 buildings. This includes 8,540 window
bays, 327 entrances, 1,286 balcony bays and 1,183 air conditioners.
The inventory measures candidate placements before shop and camera
filtering. It cannot be interpreted as the number of draw calls saved
in a frame. Smaller street fixtures and regional trim are tested separately.

## Individual facades

The [dated Panoramax pairs and OSM way versions](tirana-extra-levels.md)
were reviewed before modelling the following upper storeys. IrdiIs
photographed the buildings in February and March 2026. No photographic
pixels, shop signs or mural artwork are in the new models.

| OSM way | Street | Observed treatments | Edges starting at vertex |
| --- | --- | --- | --- |
| 730225965 | Rruga e Dibrës | Cream finish, grouped windows, warm connecting panels | 1 |
| 295122366 | Bajram Curri near Njazi Demi | Brick tones, narrow railings, roller blinds | 1 |
| 419299141 | Fadil Deliu | Twin stacks of pale balconies against red and blue, sloping fabric | 7 |
| 1313105632 | Sotir Caci | Alternating red and buff surfaces wrapping the bend | 16–20 and 0 |
| 1313105638 | Muhamed Deliu | Orange return with light and dark shades | 3 |
| 1115503303 | Muhamed Deliu | Long side balconies meeting a pink wall with pale seams | 3 and 0 |

Colours, intervals, repeated openings and depths are approximations.
The lower shop layer is preserved. A changed polygon, new explicit height,
building material or colour supersedes the corresponding approximation.
The 12 faces share the existing near cell batch. Each face has a budget of
200 parts with less than 0.76 m projection. The sloping fabric changes
both vertex positions and normals. No additional material, downloaded
texture or per-building light is required.

## Checks

The navigation tests for AdjacentWalls, streetElevation, HouseRoofs and
reviewedBuildingHeights exercise matching, partial coverage, two winding
orders, sloping geometry, three world variants and the retained roof.
The visual comparison uses the 0854b55 tree with identical lighting and
camera settings for each pair. Isolated models show shape and openings.
Street renders use CityRenderer at 14:48 in clear weather. SwiftShader in
Chromium cannot predict a phone's frame rate.
