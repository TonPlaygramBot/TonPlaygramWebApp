# Parking marks on the shared Tirana map

The parking boundaries in City Completion are from OpenStreetMap contributors
(ODbL). The stall layout, wear and asphalt finish are estimates. This pass
does not survey pavement material, invent new lots or change collision,
routing, entrances, signs or the original map records.

After changing the parking importer, road widths, sidewalk eligibility or
ground building footprints, run these commands from the repository root.

```sh
node webapp/scripts/build-parking-clearance.mjs
node --test test/tiranaCityCompletionRuntime.test.mjs webapp/src/games/tirana-city-completion/parkingClearance.test.mjs
```

The offline pass restores the row spacing lost by rounding the imported
centres. Only consecutive estimates within 15 mm of the expected position
share an edge. It then checks the oriented rectangle against carriageways,
paths, raised sidewalks and ground buildings. Each intersection reserves a
small margin. The compiler records the least costly viable edge inset for
each obstruction. If that would lose more than 65 cm of local width or
45 cm of local depth it suppresses this estimated mark. These are visual
tolerances, not a parking regulation. The index in each record is the bay
index within the OSM way. Regenerate the cuts if the ordering changes.

This snapshot has 3,845 source estimates. The city's existing urban bounds
admit 3,406. Of those, 358 need trimming and 166 do not fit. The remaining
3,240 are candidates for streaming, with the race ribbon filter applied
independently. Each surface uses four triangles and borrows the road
renderer’s three texture references on the street refresh tick. Ownership
and disposal stay with the road renderer. The visual only covers the marked
stall. It does not pave the rest of the parcel or change generic apron meshes.
