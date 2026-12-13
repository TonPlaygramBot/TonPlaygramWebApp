# Street entrances in Tirana 27 and Racing

Both games reuse the double-leaf entrances in the shared Blender facade kit. The doorway centre, rotation, footprint and existing glazing stay in place. New raised enamel panels, kick plates, geometric ironwork, brass details and bell plates fit within the original jamb and canopy. The hardware uses two original designs and six finishes keyed to the existing building ID. These are artistic variations on the local architecture. They do not identify the use of a building, add an address or claim to reproduce an individual doorway.

## Coverage

The neighbourhood snapshot contains 31,468 existing entrance bays after the facade layer's site exclusions. The trim selector accepts 20,641, including 10,371 with panelled leaves and 10,270 with diamond ironwork. The accepted doors span 78 cells of 960 metres. Of those doors, 859 lie within one kilometre of the game origin, 9,765 from one to three kilometres, and 10,017 beyond three kilometres.

These are potential placements before streaming and culling. To reproduce the count, iterate the source buildings filtered by the exclusions in `FacadeCompletionLayer`. From each call to `facadeModules(building, {allowEstimatedHeight:true})`, take the existing `entrance_bay`, if present. Count doors with a defined `doorSeed`. The low bit chooses the metalwork. Storefront hosts, protected sites, authored yards and buildings with a regional porch are among the exclusions. Map data © OpenStreetMap contributors under the [existing attribution](../webapp/src/games/tirana-city-source/DATA-LICENSE.md).

## Rendering and review

The nearest 18 eligible doors within 58 metres can display the detail, or six within 27 metres on battery. Two reusable instanced batches share a material and add no textures or lights. A cached door retains its finish across quality changes and the asynchronous switch from baked meshes to the GLB. The material, geometries and instance buffers leave with the parent layer.

Run `npm run test:navigation --prefix webapp -- DoorTrim HomeWindows BalconyLife --maxWorkers=1` and `node --test test/tiranaCityCompletion*.test.mjs`. Examples for visual review include ways 795458426 near Rruga e Barrikadave, 682795187 near Rruga Ali Begeja, and 669682207 near Rruga Myslym Shyri.
