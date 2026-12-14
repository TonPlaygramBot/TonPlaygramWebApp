# Tirana 27 landing checks

Run the insertion tests from the repository root with
`node --test --test-isolation=none test/tirana27-royale-{insertion,roof-recovery,round-world}.test.mjs webapp/src/games/tiranastreets-november/battle-royale/royaleDropWindow.test.mjs` in Bash.
The map input tests run with `npm run test:navigation --prefix webapp -- RoyaleDropPlanner`.

For a device check, start a flight and drag across the map. The crosshair should move without changing the active pin until release. A second finger, cancellation or release outside the map must leave the previous pin in place. Check that the street label disappears when no nearby named segment exists. With a keyboard, use the arrows, Shift for smaller moves and Enter to commit.

The countdown measures simulated flight time to the selected release window. A new obstruction can delay the jump. The dotted line represents a pending route. The solid line and Jump button should activate together. At the end of the flight, an unreachable pin must not steer the parachute.
