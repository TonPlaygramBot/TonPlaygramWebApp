# Pallati i Kulturës on Sheshi Skënderbej

The Tirana 27 and Racing renderers already exclude the Palace of Culture from
their procedural street shells. Their shared `ReferenceFacades` now installs
`OperaPalace.ts` on OSM way 1249637844. It selects the approximately 96.4 m
western edge by its normal and length, so reversing or rotating the footprint
does not move the entrance. Both wings and the open rear courtyard follow
the existing in-game footprint. The mapped vertices, road graph, collision
polygon and objective coordinates are unchanged.

## References and interpretation

* [Diego Delso, Palacio de Cultura, Tirana, 17 April 2014](https://commons.wikimedia.org/wiki/File:Palacio_de_Cultura,_Tirana,_Albania,_2014-04-17,_DD_11.JPG),
  CC BY-SA 3.0. The archived reference
  `public/assets/tirana-streets/references/culture-palace-2014.jpg` shows
  16 slender rectangular piers between broad end walls, a continuous pale
  fascia, raised OPERA lettering over the northern entrance, rose stone,
  glass transoms, theatre posters and café awnings. The mesh and playbill
  patterns are original. The photograph is not used as a texture.
* © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright).
  The in-game [palace outline](https://www.openstreetmap.org/way/1249637844)
  remains authoritative. The local Albania extract supplies the theatre
  [name](https://www.openstreetmap.org/node/14330757647) and
  [Opera Café](https://www.openstreetmap.org/node/9753009781). The axes of
  the [northern](https://www.openstreetmap.org/way/1572216301) and
  [southern](https://www.openstreetmap.org/way/1572216302) step approaches
  project approximately 18.5 m and 69 m along the game frontage. They inform
  the two portals. No newer footprint was substituted for the game map.

The 18 m architectural profile predates this work. Recess depth, stair
count, stone finish, lettering dimensions, additional nameplate, display
graphics, glazing and canopy design are visual estimates. The stairs are
exterior scenery. The update does not open a playable theatre interior.
Existing storefronts and signs can differ from the 2014 photograph.

## Rendering and verification

The colonnade is open to view. The foyer wall sits 4.42 m behind the
original western edge while the roof and piers mark the original alignment.
Four geometry batches draw stonework, glazing, raised lettering and nearby
details. The fine batch drops out beyond 245 m, or 105 m on battery.
The stone grain is a deterministic 128 × 128 texture. The letterforms use
the existing institution font. The fixed glyphs are triangulated offline.
Run `node webapp/scripts/tirana/compileOperaLettering.mjs --check` to verify
the checked-in table, or omit `--check` to regenerate it after a font change.
The new façade makes no network requests.

Run `npm run test:navigation --prefix webapp -- OperaPalace --maxWorkers=1 --minWorkers=1`.
Tests trace sightlines between the piers, check descending step heights and
the raised name, verify that both worlds keep their original footprints and
check distance culling and single disposal of each GPU resource.
