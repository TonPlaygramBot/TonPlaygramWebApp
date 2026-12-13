# Street-level windows in Tirana 27 and Racing

The two games share the mapped building shells, close glass and detailed entrances. On multi-storey buildings the earlier [upper wall finish](tirana-upper-wall-finish.md) stopped above the first row of windows. Many of the plain panes were at the driver's or pedestrian's eye level.

## What changes

A stone plinth, pale window surrounds and horizontal drip mould finish the existing ground storey. The shared glass shader now draws recesses, raised or partly closed blinds and short privacy curtains on selected panes. The glass, the light mask at night and the projections on walls use a stable code per column derived from the source ID. Existing texture atlases still supply the plaster grain and roughness.

Close to a facade, each eligible bay has a sloped louvre pair, a terracotta flower box or a slim metal guard. These three small models were made in code for this project. The glass position, size, storey count, exterior walls, roof, navigation, collision and address remain unchanged. A distant painted opening on a wall too narrow to support a full glass pane receives no projecting model.

The footprints and level tags come from the repository's OpenStreetMap snapshot (© OpenStreetMap contributors, ODbL 1.0). The details are artistic estimates. A generic mapped building does not establish the actual occupant or the appearance of a particular window. This pass uses no imported street imagery or external assets.

## Coverage

Of 1,813 eligible multi-storey buildings, 1,314 have a separately treated base. The remaining 499 mapped buildings occupy 36 of the existing 960 m grid cells. Their address tags include 40 distinct street names.

| Treatment | Ground-floor bays |
| --- | ---: |
| Wall projections, including narrow walls | 10,697 |
| Close glass on the existing pane grid | 9,862 |
| Pairs of painted shutters | 3,148 |
| Terracotta flower boxes | 3,156 |
| Metal guards | 2,906 |

The three projecting designs occupy 9,210 of the close openings before race-route exclusions. These are source coverage counts. Only nearby details within the rendering limits appear at any one time.

Eligible exteriors must already satisfy the upper wall check, including the existing filters for named or finished sites, shops, construction, special assets and roofs. Bases claimed by residential yard or regional architecture layers retain the earlier treatment. Physical details also leave clearance around the mapped model's existing entrance and use the same race ribbon exclusion as adjacent scenery.

## Cost and verification

The wall and glass programs use the existing facade byte and pane byte, with no additional samples, varyings or draw passes. The projected detail fades over the same distance and pixel footprint as the upper floor. Physical details share one material and at most three instanced draws. Selection runs on the existing 0.3 second refresh within the nearby building list. The limits are 24 per design within 56 m or seven per design within 26 m in battery mode. The three models have 204, 98 and 174 triangles. The combined ceiling is 11,424 triangles in normal mode and 3,332 in battery mode. On subsequent refreshes the buffer update covers only active instances. The layer releases its geometry, instancing buffers and shared material on disposal.

Run the following in `webapp` to measure the source counts and verify the clearance, rendering budgets, projection flags and protected sites.

```sh
node_modules/.bin/vitest run --pool=forks --maxWorkers=1 --minWorkers=1 --no-isolate src/games/tirana-city-completion/GroundBays.test.ts src/games/tirana-neighbourhood/{upperWallFinish,upperFacade,facadePhotomaterials,lowRiseFacade}.test.ts
```

From the repository root, `node --test test/tiranaCityCompletionRuntime.test.mjs` exercises streaming, retirement and disposal in the integrated completion layers.

### Camera checks

The local WebGL comparison uses the shell, close panes, entrance, shared material shaders and facade layer of four individual source buildings. The ground and lighting in this comparison are neutral so the change is visible. In the complete city, traffic and foliage can obscure a facade. Use these street-side coordinates in game metres, placing the eye 1.9 m above the local ground and looking towards the centre of the wall 2.55 m above the building base.

| Street | Way | Eye X, Z | Wall X, Z |
| --- | --- | --- | --- |
| Don Bosko | 449516371 | −1020.29, −802.54 | −1025.12, −816.42 |
| Aleksandër Moisiu | 474257387 | 2423.23, −2137.31 | 2428.80, −2150.91 |
| Petro Korçari | 448521226 | −1340.58, 980.84 | −1334.05, 967.67 |
| Sulejman Delvina | 56015573 | −860.63, 1017.63 | −852.62, 1005.31 |
