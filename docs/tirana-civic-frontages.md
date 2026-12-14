# Bashkia, Kuvendi and Kryeministria

Tirana 27 and Racing use the same `ReferenceFacades` geometry. The city layer keeps the existing building outlines, height data, streets, courtyards and collision shapes. All additions are static exterior details. The building meshes still use the renderer’s material batches and disposal path.

- **Bashkia** follows the 45 mapped edges of [way 175108137](https://www.openstreetmap.org/way/175108137). The brick entrance follows the curved corner and the straight portal uses the average direction across its width. The western wall has shuttered bays, triangular lintels, round attic ornaments and a continuous stone base. The [2018 exterior by Sebleouf](https://commons.wikimedia.org/wiki/File:Tirana_-_Bashkia_e_Tiran%C3%ABs_(2018).jpg) informs the detailing.
- **Kuvendi** keeps the existing plenary entrance, plaque, palms and stairs on way 256162012. Removing hidden faces from the cornice dentils makes room in the same mesh for the slate parapet, timber panels, recessed window surrounds and transoms.
- **Kryeministria** retains the aligned boulevard face of way 384505310. Stone courses and projecting window surrounds follow the continuous wall, with upper shades, glazed timber doors and a moulded frame around the original relief.

The proportions, counts, colours and surface treatments are interpretations of the project’s dated exterior references. See the [public buildings register](tirana-public-buildings.md) for the 2017 Kuvendi and 2014 Kryeministria photographs. No new imagery or model files are distributed. Map data © OpenStreetMap contributors, ODbL 1.0.

Run `npm run test:navigation --prefix webapp -- BoulevardFronts --maxWorkers=1` for the mapped positions, height and triangle budgets, geometry disposal and footprint preservation checks.

The [later boulevard review](tirana-rogner-civic-review.md) covers the metal canopy at Kryeministria and the shield and raised inscription at Kuvendi.
