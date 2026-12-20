# Matching window frames to Tirana's mapped floors

The shared street and racing renderer projects windows onto the building shell,
then adds merged glass and a nearby kit of full 3D frames. On ordinary
`building=yes` outlines, the kit previously started at 4.70 m and repeated
every 3.20 m. The other two passes use actual game height divided by
`building:levels`. Even on a nominal 3.20 m storey the first upper frame was
16.4 cm too low. Near a wall this could show two sets of windows.

The kit now uses the shell's row centres, column count and glass dimensions.
It omits covered rows on exact shared wall segments, including partial
coverage by a shorter neighbour. Regional balconies and air conditioners
follow those bays instead of another window grid. Their existing six-column
and eight-storey limits still apply. No changes to map geometry, collision,
gameplay, textures or draw budgets.

## Coverage

The census uses the shipped neighbourhood data and existing building height
overrides in the shared world. It applies the facade layer exclusions before
counting upper panes, without per-view culling or per-shop occlusion.

| Measure | Result |
| --- | ---: |
| Eligible outlines with upper frames in the source snapshot | 1,553 |
| Eligible outlines after existing world height overrides | 1,554 |
| Occupied 960 m cells, using the first footprint vertex | 33 |
| Buildings with a different horizontal grid | 244 |
| Buildings with covered frames | 130 |
| Covered frames omitted | 698 |
| Potential upper frames before / after | 36,453 / 35,149 |

Examples include Selita (55972698), Ali Demi (443993959), Astir (332414739),
Pazari (405907471), Kombinat (968587397) and Kinostudio (1281231570).
On OSM way 836446510, five levels over 14 m produce four upper rows in
place of three. On 1226929922, two levels over 10 m produce one in place
of two. The ground tier stays with the existing entrance and shop layers.

Source credit goes to © OpenStreetMap contributors (ODbL 1.0). The floor
counts come from tags already in the project. The appearance and exact
number of windows are game art. This pass used no new street imagery.
It leaves named or specially authored exteriors, reviewed shopfronts,
apartments with a dedicated window grid and untagged heights on their
existing paths.

Run `npm run test:navigation --prefix webapp -- MappedStoreys.navigation MappedEntrances.navigation ShopClearance.navigation --maxWorkers=1` to check the
source inventory, sloping terrain, door clearances and mobile instances.
