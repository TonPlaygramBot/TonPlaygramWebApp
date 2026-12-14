# Tirana 27 and Racing street atlas

Both explorers use their own world data with the same street index, result panel, label layer and SVG geometry grid. The current snapshots agree on 1,516 distinct normalized street names and 37,755 named segments eligible for the atlas. Older map data also contains anonymous links, tunnels, private roads and features outside playable bounds. No new road, address, entrance, geographic name or connection is inferred. The catalogue includes in-bounds districts from both local datasets, including Qyteti Studenti.

## Use

Search **rr. myslym shyri**, **rr elbasanit**, **blv deshmoret e kombit**, **Hoxha Tahsim**, or **bankomat**. The text on the map preserves the stored spelling, including *Rruga Hoxha Tahsin*. Select the result or press Enter. The highlighted parts share a name. Gaps and parallel carriageways stay separate. A pin projects onto the nearest eligible segment from the player, or the centre of the view when there is no player. At street scale a tap on a label selects that street. Tap another part of the line to move the pin. Visible service pins take precedence.

Saved pins use the existing versioned geographic storage. Multiple pins on one street can have individual names. Career sends a destination to the existing route planner. Its walk and drive graphs still decide whether the place is reachable. The Racing atlas supports inspection and favourites. Race guidance remains tied to the circuit.

## Reproduction

```sh
node --test --test-isolation=none test/tiranaStreetAtlas.test.mjs test/tiranaMap.test.mjs test/tiranaMapViewportGeometry.test.mjs test/tiranaDajtiAtlas.test.mjs test/tiranaTabakeveNavigation.test.mjs test/tiranaNavigationHandling.test.mjs
npm run test:navigation --prefix webapp -- AtlasStreets BankServices NavigationGuidance --minWorkers=1 --maxWorkers=1
```

For a browser comparison, mount the large Racing map at 390 × 844 with a 12 px page inset, an empty route and a player at (55, 520). Count characters in the SVG path data after the initial resize.

```js
Array.from(document.querySelectorAll('.ts-map-viewport path'))
  .reduce((total, path) => total + path.getAttribute('d').length, 0)
```

The measured count changed from 6,874,303 to 503,953 for this view. The atlas still loads the world. This metric measures the amount of SVG geometry submitted to the browser. It cannot predict frame rates or download sizes. The local Chromium checks also covered portrait views at 360 × 800 and 430 × 932, saved pins, direct label selection, and five pedestrian routes in the game's graph.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

## Arrival and access to the last stretch

Both maps index the walking and driving graphs separately in 128 m cells.
The lookup checks segment projections in the cells intersecting the
permitted access radius and examines very long segments separately.
Original edge order breaks ties. The index is discarded with the graph.
Walking directions now count down the last stretch between the end of
the route and the selected destination. Parking and walking time are
handled separately.

In a local Node 24 comparison on the November map, 68 routes matched the
previous results. A check of 1,800 access positions agreed with the full
scan. With indexes warm, the following median CPU-side lookup durations
were measured under concurrent load. Initial index construction and GPU
rendering are outside this measurement.

| Query | Full scan | Indexed |
| --- | ---: | ---: |
| Short walk | 25.108 ms | 0.300 ms |
| City walk | 47.825 ms | 10.703 ms |
| Short drive | 17.179 ms | 0.216 ms |
| City drive | 20.292 ms | 4.080 ms |

For stop search and onward destinations see [the city transit notes](tirana-northern-transit.md).
