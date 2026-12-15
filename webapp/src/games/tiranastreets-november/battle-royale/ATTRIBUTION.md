# Tirana 27: Battle Royale character assets

New rounds use Field, Maya, Night, Tactical and Polish. Adrian and City Operator remain available for saved appearances.

- [Field and Night](../../../../public/assets/tirana-streets/battle-royale/CREDITS.md) use meshoptimizer reductions of two existing MakeHuman characters, adapted for the Royale skeleton. The build tool and credits ship with the repository.
- Adrian and Maya: Quaternius CC0; `public/assets/table-tennis/CREDITS.md`.
- City Operator: Quaternius CC0, existing modular human asset; `docs/tirana-free-asset-sources.md`.
- [Tactical by DanlyVostok](https://sketchfab.com/3d-models/850593a8c7114c188395ba1849a66eb9) and [Polish by buh](https://sketchfab.com/3d-models/fb96a663fc4a4246a57ca85de3228c00): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Existing files and attribution are tracked in `public/assets/tirana-streets/players/manifest.json`. The runtime scales and poses imported models for the game; no authorship is claimed.

## Battle Royale movement and outfits

`SharedHumans` selects five local GLBs for new matches. Each Royale clone receives its own material colours from a stable six-palette set. The first palette distinguishes the duo companion. Adrian and Maya get an original running kit drawn from their bind-space positions. A single reference-counted attribute set per source describes the seams for all its instances. Skin, face and eye maps keep their original artwork. The other rigs keep their authored fabric detail. The existing Polish costume's duplicate static prop is hidden. Materials and cloned pattern geometry are released on eviction.

The presentation layer reads displayed movement, heading, stance, stamina, exertion and intent. It drives weight shifts, counter-rotation, breathing, glances and direction-dependent gait. City Operator retains its native shoe tracks in upright clips. For the lowered stance it uses separate ankle endpoints to accommodate that asset’s independent foot controllers. The renderer uses the same distance, visibility and battery update budgets as before. These are visual changes only. The simulation continues to own movement, height, objectives and scoring.

Run `node --test --test-isolation=none test/tirana27-royale-presence.test.mjs test/tirana27-royale-authored-gait.test.mjs test/tirana27-royale-gait-reversal.test.mjs` to exercise all seven supported rigs, the alternate skeleton controls, material ownership and the movement clock.
