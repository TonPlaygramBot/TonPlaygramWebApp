# Street markings across Tirana

The shared street layer now draws **264 additional pedestrian crossings on 139 named streets**. These add 1,614 white bars. At 143 of these sites, the game already had a blue crossing sign. The original [central and west pass](tirana-central-crossings.md) contributes another 87 crossings, bringing this source to 351 locations and 2,176 bars. The separate traffic light, boulevard and pedestrian way layers retain their existing crossings.

| Area relative to the city origin | Added crossings | Added approach markings |
| --- | ---: | ---: |
| Northwest | 79 | 36 |
| Northeast | 74 | 39 |
| Southwest | 81 | 50 |
| Southeast | 30 | 5 |

Examples include eleven crossings on Bulevardi Migjeni, eight on Bulevardi Bajram Curri, seven on Rruga Bardhyl, six on Rruga e Dibrës, four on Rruga Petro Nini Luarasi and three on Rruga Ali Demi. These figures cover the base map before any circuit exclusions.

The 130 new approach markings include 129 STOP stencils with solid lines and a give-way triangle with a broken line on Rruga Muhamet Malo. The corresponding archive controls occupy 93 named streets and 29 individual unnamed approaches. Their locations and approach directions come from mapped controls. Paint style, condition and dimensions are visual estimates. No current Street View imagery was used to verify paint condition or pavement accessibility.

## Source and placement

The local Albania extract uses © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The extract SHA-256 is `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. Both scripts use the existing Tirana origin of 41.3275° N, 19.8188° E. They leave a ten-metre margin inside the archived city rectangle.

The expanded extract contains 858 named asphalt crossing candidates with explicit zebra tags. The original 205 records remain first. The compiler checks both arms at the source node, road width, surface, neighbouring intersections, existing paint and building clearance. The same reservation stops overlapping lines and guides the existing sidewalk transitions. Among new sites, 24 have lowered kerbs, six have raised kerbs, one specifies flush, one specifies no kerb, and 232 lack a kerb tag. The renderer retains its existing dropped-lip approximation except where raised kerbs are specified.

The control extract contains 342 directed approaches. Each retained approach needs the original control ID, way, preceding node, matching right-side sign and enough asphalt for the entire marking. A two-way street receives paint on its incoming half. Conflicting lane counts, side streets, signal masks, cycle paths, crossings and arrows suppress the marking. Crossing envelopes and control markings also reserve space in the older centreline painters. No route, collision, crossing right of way or driver behaviour changes.

The loader groups paint in one pass. Three local 256 × 384 canvas textures cover narrow and wide STOP lettering and give-way paint. All three share the existing paint wear and lighting. Grouping crossing bars by source keeps their geometry intact across the 100 or 220 metre view radius and the instance cap. Any race barrier clipping a bar removes the entire run from the circuit.

## Local checks

Rebuild the two small data files with Python osmium and the archived extract. Run from the repository root.

```sh
python3 webapp/scripts/extract-tirana-node-zebras.py /path/to/albania.osm.pbf
python3 webapp/scripts/extract-tirana-priority-marks.py /path/to/albania.osm.pbf
node --test --test-isolation=none test/tiranaPriorityPaint*.test.mjs test/tiranaNodeZebras.test.mjs test/tiranaMappedBoulevardZebras.test.mjs test/tiranaTaggedCrossings.test.mjs test/tiranaCentralCycleways.test.mjs test/tiranaStreetDetail.test.mjs
npm run test:navigation --prefix webapp -- PriorityStencils.navigation NodeZebras.navigation CentralCycleways.navigation --maxWorkers=1 --minWorkers=1
```

Suggested camera checks use local X, Y, Z metres, adding the scene's terrain height where applicable.

| Location | Camera | Aim |
| --- | --- | --- |
| [Petro Nini Luarasi](https://www.openstreetmap.org/node/5348130442) | 1122.35, 2, 165.76 | 1133.07, 0.95, 168.48 |
| [Ali Demi](https://www.openstreetmap.org/node/6300933253) | 853.49, 2, −25.71 | 864.49, 0.95, −26.89 |
| [Kavaja](https://www.openstreetmap.org/node/10925292450) | −1292.25, 2.2, 241.75 | −1283.32, 0.65, 236.47 |
| [Qemal Stafa](https://www.openstreetmap.org/node/12989310894) | 1157.45, 2.2, −782.35 | 1166.32, 0.65, −787.50 |
| [Muhamet Malo](https://www.openstreetmap.org/node/6317533344) | 598.99, 2.2, −1229.29 | 598.29, 0.65, −1218.94 |

For later additions and revised totals, see [painted crossing approaches and traffic calming](tirana-crossing-approaches.md).
