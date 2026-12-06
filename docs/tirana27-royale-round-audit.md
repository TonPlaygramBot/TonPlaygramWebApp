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
