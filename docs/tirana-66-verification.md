# Tirana and the 3D games

This pass extends the shared city, the active Revolucion route, the common arena set, Texas Hold’em, Snake & Ladder and Tennis Royal. All changes use the existing renderer families. There are no new third-party models, dependencies, backend migrations or reward changes.

## Njësia Administrative 2

The existing municipal GLB includes a generic barred window in the entrance bay. Its old generic storefront drew a second frontage, with bars through the doors and a counter in front of another window. The dedicated portal covers the baked opening. Its approach follows the footpath from the road, to the side of the bench. The municipal label and noticeboard, metalwork, planting, entrance lights, paving and cashpoint case are original interpretations. The cashpoint is now a separate street object. There are no asserted opening hours or invented business names.

The shared source coordinates use map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0. The local Albania extract is dated 12 December 2026. Relevant elements are way 1227869701 and node 10950616148 for the municipality, way 1227869702 for the path, nodes 11386381421 and 11386381422 for the gate and cashpoint, and 12479397199 for bicycle parking. The renderer owns the model and texture lifetime. The entrance and cycle stands have separate race ribbon exclusions. The added details are visual and do not add colliders or change street navigation.

For the other neighbourhoods see [public exteriors](tirana-institution-exteriors.md) and [low-rise fittings](tirana-low-rise-sills.md). Registry counts refer to existing mapped shells. They do not establish coverage of every institution or architectural correspondence with current photographs.

## Play checks

* At the Revolucion route, the initial Free Protest district is the Pyramid. Alternative starts still work. First-person mode initially folds the secondary readings. Tap the clock to show them. Check stamina, selection and stock on a walk, then enter a gathering on foot and with Join. The street bag retains its own marking rules. The shared city stays mounted and the active local encounter changes as before. Neither a pressed action nor an old local effect is transferred.
* Compare a moving crowd, an open gathering and a contact. The linked animation uses one confirmed pair and stops on release. A fast unbraced collision can reduce health once per recovery window. The existing armour and recovery logic applies. A landed drone changes its four moving blades to eight pieces within its existing instanced mesh. A new flight resets the display. The scene retains its reduced-motion mode.
* In Texas Hold’em, check every seat, pot and board position relative to the felt surface. Card lift is limited to explicit animation. The surface suite checks two through eight seats. In Snake & Ladder check the rim, the four-piece cluster, the seat height and the win sound on tile 50 with audio enabled and disabled.
* In Tennis Royal, enable the placement pad. Move, hold, release and cancel. Inspect service, the returning player, the score and the view after a resize. The legacy controls remain available.

## Reproduction

```sh
node --test --test-isolation=none --test-concurrency=1 test/tirana27-revolucion*.test.mjs
npm run test:navigation --prefix webapp -- Revolucion.navigation SessionLook SessionUI.navigation ViewControls.navigation drone.navigation ArcadeBar.navigation FrameBudget DistrictTwo.navigation --maxWorkers=1 --minWorkers=1 --testTimeout=45000
npm run test:navigation --prefix webapp -- TexasSurface CivicExterior WindowSills Roofline --maxWorkers=1 --minWorkers=1
node --test test/arenaFurniture.node.mjs test/tennisPrecision.test.mjs
```

The local production bundle check uses the app's Vite config with in-memory outputs. CI still needs its ordinary external asset provisioning and deployment checks. Software WebGL and portrait viewports on a Linux host cannot establish phone frame rates.
