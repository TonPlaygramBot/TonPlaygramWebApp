# Street entrances in Tirana 27 and Racing

Both games reuse the double-leaf entrances in the shared Blender facade kit. The doorway centre, rotation, footprint and existing glazing stay in place. New raised enamel panels, kick plates, geometric ironwork, brass details and bell plates fit within the original jamb and canopy. The hardware uses two original designs and six finishes keyed to the existing building ID. These are artistic variations on the local architecture. They do not identify the use of a building, add an address or claim to reproduce an individual doorway.

## Coverage

The neighbourhood snapshot contains 31,468 existing entrance bays after the building exclusions. The current facade renderer also reserves civil buildings for their own art. After its exclusions and the door checks, **20,469** entrance records qualify for the shared treatment in **78** cells of 960 metres. Of those, 853 lie within one kilometre of the game origin, 9,656 from one to three kilometres and 9,960 beyond three kilometres. A generic OSM building tag accounts for 18,171, while 2,298 have housing types explicitly tagged. These counts precede camera selection, changes to active heights and display limits. At 24 locations two entrances face in opposite directions at the same point. One pair of overlapping footprints (ways 1110752433 and 1183048126) has the same doorway pose. A single set of metalwork and glass details appears when both are selected.

To reproduce the count, take the source buildings filtered by the exclusions in `FacadeCompletionLayer`. From each call to `facadeModules(building, {allowEstimatedHeight:true})`, take the existing `entrance_bay`, if present. Skip `CIVIC_EXTERIORS`, then count doors with a defined `doorSeed`. The low bit chooses the metalwork. Storefront hosts, protected sites, authored yards and buildings with a regional porch are among the exclusions. Map data © OpenStreetMap contributors under the [existing attribution](../webapp/src/games/tirana-city-source/DATA-LICENSE.md).

## Halls behind the glass

The near entrance now has a stone surround, steel canopy brackets, a brass-edged fascia and a louvred wall light. The glazing sits behind the existing number plaques, ironwork and pulls. The wall light and recessed ceiling light follow the apartment lighting schedule when the atmosphere system is active. A shader follows the view through both leaves to the same hallway, placing the pendant closer than the far wall. Sixteen combinations of finishes and layout show a separate internal door or slats, mailboxes and a small framed landscape. The detail fades between 18 and 42 metres. These are original visual estimates in the existing doorway. The game adds no rooms to enter, house numbers, occupants, collision or pathfinding changes.

## Rendering and review

The nearest 18 eligible doors within 58 metres can display the detail, or six within 27 metres on battery. Two reusable instanced batches share the enamel material. The surround and the parallax glass share one extra opaque draw of 384 triangles per entrance. There are no additional textures, shadow passes or light sources. A cached door retains its finish across quality changes and the asynchronous switch from baked meshes to the GLB. The material, geometries and instance buffers leave with the parent layer.

Run `npm run test:navigation --prefix webapp -- DoorTrim HomeWindows BalconyLife --maxWorkers=1` and `node --test test/tiranaCityCompletion*.test.mjs`. Examples for visual review include ways 795458426 near Rruga e Barrikadave, 682795187 near Rruga Ali Begeja, and 669682207 near Rruga Myslym Shyri.
