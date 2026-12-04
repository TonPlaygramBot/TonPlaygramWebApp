# Tirana Racing overhaul

The existing 20 closed-loop kart circuits are the compatibility baseline. Keep the existing mobile camera, controls, world coordinates, records and player progress. Offline experimentation must not change the online protocol or payout logic.

1. **Race flow on the 20 existing circuits.** Vary defensive lines and boost timing by circuit, keeping the same physical rules and safety checks. Show the starting phase, the final lap and nearby rivals from real timing. Make landings readable using rear-tyre effects, with reduced motion respected. This PR adds this slice.
2. **Distinct playable routes.** Add a separate, unranked Ali Demi → Astir point-to-point prototype with two navigable alternatives that converge on the same downstream gate. Keep mandatory route gates, validated race distances and safe recovery so shortcut choices are intentional. Check branch visibility, completion and competitors using both lines. Expand only after the prototype passes. Existing circuits and records remain intact.
3. **Track-specific events.** Add optional, telegraphed events selected per course, such as streetworks that redirect a lane or a boost opportunity on the final lap. Provide visible advance notice and a clear alternate line. Events must not spawn hazards underneath a player or on blind bends; clean races and time trials stay predictable. Validate passage and recovery for all kart sizes and all AI skill levels before enabling any course.
4. **Presentation and physics readability.** Evaluate pull-away, kerbs, landings and contact responses at player height. Layer surface-specific tyre audio and effects without new draw calls or input changes. Keep route readability ahead of spectacle.

Release gates: fixed-step completion on each affected course; mode isolation; matched portrait browser checks (390 × 844) for actual start-to-finish and recovery; a separate physical Android check on supported hardware. Do not label simulation evidence as a phone test.
