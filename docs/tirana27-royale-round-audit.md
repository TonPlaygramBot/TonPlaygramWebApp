# Tirana 27 — local Battle Royale round audit

Tested baseline: 55b58bf (#26547), layered on public 899a41c. Nothing in this change touches Career, online mode, Racing, the city art or camera.

| Phase | Verified baseline | This update / next priority |
|---|---|---|
| Queue and setup | The lobby routes to existing Solo/Duo 3D; custom virtual loadout works. Initial boot assembles the world and prepares the selected avatar and held item before Start. | Keep the layout. Profile time-to-Start on a cold phone before changing LOD or loading policies. |
| Flight and landing | Headless real-map traversal exercises the flight, manual/timed release, eligible rooftop choice and collision capsule landing. | Keep the flight and artwork already on the base. Check signposted rooftop access in a full-rendered session. |
| Start and midgame | Rivals spread, first engage each other early, respect occlusion, and the supply windows are bounded. | Display time until closure and the destination ring. Present drops below the minimap, not over it. Main follow-up: profile fixed steps and test navigation across disconnected and multilevel map segments. |
| Endgame | A wide stationary last circle could stall until the time-limit draw; the UI did not distinguish arena loss from rival elimination. | A second, announced ring close applies only to terrain-certified finales. No new shrinking circle is forced onto uncertified ground. The recap attributes the final loss without showing a replay for ring damage. |
| Recovery/rematch | WebGL loss prohibits Resume, while the mode previously showed the loading screen behind a stale resume state. Rematch rebuilt the world/runtime. | Show a clear return-to-loadout action on renderer loss. Full runtime reuse for instant rematch needs an isolated reset of input, simulation, audio, replay and persistence, not a shortcut that leaks previous state. |

Verification boundaries: focused game tests and real-map headless paths do not verify render performance, physical touch/audio, or online networking. Retest the entire flow on the S25 Ultra before claiming a device FPS or latency result. Existing 135-second hard cap remains a valid draw if competitors are still tied; the game does not invent a winner.

## Street relays and ring movement

In the existing Solo and Duo VS AI route, three optional recovery windows run from seconds 6–23, 30–50 and 57–77 after touchdown. Follow the mint chevrons on the map to the corresponding 3D circle. Stay inside on foot for 1.5 seconds. Leaving the circle, switching floors, losing contact through an obstruction or getting in a vehicle breaks the hold.

The three stages award 15, 20 and 25 points respectively. They refill health first and then armor, both capped at 100. A nearby living Duo ally on the same level can recover health on the same completion. The recap reports secured relays and successful ally heals. Progress lasts one match and never writes to Career or weekly rewards.

The simulation searches for a clear walk from the local avatar, checking at most one 2.5 m segment per AI update. Each destination must remain in the future ring through the window's end. A window can expire without a relay when the player is airborne, driving or in an unsuitable area. The mini-map zooms in as the zone shrinks, tracking the existing north-up street paths. EDGE IN estimates the next 12 seconds at the player's current location and updates while moving. The outside warning takes priority.

Entrants returning to the ring and AI companions following their teammate now keep a short memory of the tangent around an obstruction. They also steer apart on the same level. Each move uses the existing collision world. The relay marker uses three reusable meshes with no new assets or independent timers.

Run the Battle Royale module tests, `node --test test/tirana27-royale-relay.test.mjs` for the real city collision world, and `npm run test:navigation --prefix webapp -- RoyaleRelay` for the HUD and Three.js resource lifecycle.

## Safe-zone compass

Local Solo and Duo now show an amber chevron alongside the white player heading. It follows the existing north-up compass. **GO** points toward the projected ring during the 12-second edge warning and toward the current ring when outside. **TURN** suggests a local detour. The meters shown outside describe the straight-line gap to the current edge. Actual travel can be longer.

An amber line previews up to 18 m of walking. **Next** gives the compass direction and walking distance to the first bend. **Path** shows the checked distance when the preview is straight. The open dot marks the end of the preview, which may still be outside the ring. When a longer route is unavailable, the immediate 1.8 m cue remains available where a clear step exists.

The search checks the same capsule, ground, ceiling and vehicle constraints as relay placement. Each AI update considers up to four edges, stopping new expansions after a 1.6 ms budget. A sweep in progress can finish. Reconnecting to the current step and validating passing vehicles are separate checks. Search is capped at 64 edge attempts. The plan expires after 2.4 seconds of simulation and is discarded on a large change of destination or position. Jumping or driving hides the guidance. No rival positions are read or shown.

Zoom backs out for a returning player within the cached street view. A final countdown shows the last 25 seconds of the 135-second round, including any last pause in ring movement. The clock follows simulation time and freezes with the match.

Run `node --test --test-isolation=none webapp/src/games/tiranastreets-november/battle-royale/*.test.mjs test/tirana27-royale-relay.test.mjs` for local rules, the real-world collision fixture and compass checks. Run `npm run test:navigation --prefix webapp -- RoyaleRelay` for HUD states.
