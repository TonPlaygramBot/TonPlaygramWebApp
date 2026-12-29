# Bashkia, Kuvendi and Kryeministria

Tirana 27 and Racing use the same `ReferenceFacades` geometry. The city layer keeps the existing building outlines, height data, streets, courtyards and collision shapes. All additions are static exterior details. The building meshes still use the renderer’s material batches and disposal path.

- **Bashkia** follows the 45 mapped edges of [way 175108137](https://www.openstreetmap.org/way/175108137). The brick entrance follows the curved corner and the straight portal uses the average direction across its width. The western wall has shuttered bays, triangular lintels, round attic ornaments and a continuous stone base. The [2018 exterior by Sebleouf](https://commons.wikimedia.org/wiki/File:Tirana_-_Bashkia_e_Tiran%C3%ABs_(2018).jpg) informs the detailing.
- **Kuvendi** keeps the existing plenary entrance, plaque, palms and stairs on way 256162012. Removing hidden faces from the cornice dentils makes room in the same mesh for the slate parapet, timber panels, recessed window surrounds and transoms.
- **Kryeministria** retains the aligned boulevard face of way 384505310. Stone courses and projecting window surrounds follow the continuous wall, with upper shades, glazed timber doors and a moulded frame around the original relief.

The proportions, counts, colours and surface treatments are interpretations of the project’s dated exterior references. See the [public buildings register](tirana-public-buildings.md) for the 2017 Kuvendi and 2014 Kryeministria photographs. No new imagery or model files are distributed. Map data © OpenStreetMap contributors, ODbL 1.0.

Run `npm run test:navigation --prefix webapp -- BoulevardFronts --maxWorkers=1` for the mapped positions, height and triangle budgets, geometry disposal and footprint preservation checks.

The [later boulevard review](tirana-rogner-civic-review.md) covers the metal canopy at Kryeministria and the shield and raised inscription at Kuvendi.

### Bashkia seen from the square in Career

The archived [Sebleouf photograph, 21 September 2018](https://commons.wikimedia.org/wiki/File:Tirana_-_Bashkia_e_Tiran%C3%ABs_(2018).jpg), available locally as `public/assets/tirana-streets/references/city-hall-2018.jpg` in the web app, shows iron grilles at the plinth, painted shutters and inset glazing. The existing ten bays facing the square now have angled blades grouped by cross rail, a stone head, side reveals and a projecting sill. The opening depths and blade counts are artistic estimates. The reference does not confirm the building’s current condition.

The Career renderer uses the existing civic glass material and the city’s weather uniforms. The shutter blades and grilles join existing colour batches. The filtered brick material supplies the mortar courses in place of redundant, differently spaced strips of geometry. No extra photo, texture or environment probe is loaded. Modes without Career detail or the city weather binding keep the original geometry. The municipal corner doorway, steps, mapped outline, collision and building height are unchanged.

| Previous Career model | Recessed windows in Career |
| --- | --- |
| ![Previous level of detail](tirana-career-street-impacts/bashkia-before.webp) | ![Projected sill, louvres and recessed glass](tirana-career-street-impacts/bashkia-after.webp) |

These are isolated WebGL module renders in Chromium with SwiftShader. Both use `ReferenceFacades` for way 175108137 from `centralWorld.mjs`, the same sun and hemisphere light, dry conditions, 960 × 740 pixels, 62° vertical field of view, camera at (34.225, 1.630, −7.138) looking at (36.802, 2.430, −5.680). The comparison toggles the shutter detail while keeping Career materials active. It excludes the rest of the street, city sky texture and player. It cannot establish frame rates in the full game or on a physical phone.

For this close view Three.js submitted 9,293 triangles before and 7,751 after. The new grilles bring the existing decorative iron batch into the view frustum, increasing visible draws from eight to nine. In a second, straight-on check all nine batches were submitted in both versions, with the triangle count dropping from 9,435 to 7,751. The renderer tracked two textures in both cases. The BoulevardFronts test checks the recessed glazing and grilles with rays, the UVs, angled blade normals, geometry budget and material disposal.
