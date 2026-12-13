# Directional guides in Tirana 27 and Racing

The shared street layer displays 380 roadside boards with 760 directions across 291 named approach roads. The current archive supports 48 distinct printed destinations. There are 590 directions to squares or districts, 146 to main roads and 24 to sights. The driver sees 241 left turns, 240 straight continuations and 279 right turns. Albanian names retain their accents. Brown indicates a sight, blue a road, and ivory a city destination.

The signs are original artwork for the virtual city. Their messages follow the game's connected road network. Physical locations, lettering, colours and supports are authored approximations. The game does not model every real turn restriction. These signs describe the city outside the race rules. The race HUD and gates still define each event's route, and boards intersecting its protected course are omitted.

## Source and validation

The compiler reads the existing OpenStreetMap archive, © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). It combines the shared world's road graph, road attributes and central landmarks with named district nodes from the neighbourhood dataset and identified buildings from the landmark catalogue. The target list preserves source identifiers and uses short Albanian forms such as “Rr. e Dibrës”. Only destinations reachable in the game are eligible.

A reverse shortest-path search uses the directed game edges. A matching road must have the same stored endpoints. Private links, ambiguous duplicates, footpaths and unsupported vehicle access are excluded. Landmark routes stop on a connected street within 120 metres of the source location. A main-road direction must reach a node with a legal outgoing link bearing that road's name. A sign requires two different destinations on two distinct, unambiguous exits. No shortcuts are created across nearby roads.

The current test follows all 760 directions to their destinations, checking 42,196 edge traversals including shared segments. It checks approach side, orientation, distance before the junction and clearance from buildings, traffic signals, street fixtures and other signs. The signs are at least 135 metres apart. The original paired junction plates and traffic signs take precedence. Street name infill is compiled last and keeps at least four metres clear.

## Rendering and refresh

Only the small compiled rows enter the game. The two instanced draws share one 1024 × 448 inscription atlas with four reusable slots. Battery mode limits the visible set to two boards within 95 metres. The regular limit is four boards within 165 metres. Each panel faces oncoming drivers and has a plain metal back to avoid reversed directions. The layer releases its meshes, geometries, materials and texture on retirement.

When the source archive or traffic fixtures change, regenerate the guide rows before street name infill and run these checks from the repository root.

```sh
node webapp/src/games/tirana-street-detail/guideSignsCompile.mjs
node webapp/src/games/tirana-street-detail/compileStreetNames.mjs
node --test --test-isolation=none test/tiranaGuideSigns.test.mjs
npm run test:navigation --prefix webapp -- GuideSigns --maxWorkers=1
```
