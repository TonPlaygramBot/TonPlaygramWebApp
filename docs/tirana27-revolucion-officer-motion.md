# Revolucion · Officer movement in Free Protest

Each officer retains a small motion record on the existing crowd actor. The fixed simulation step measures movement after contact correction, caps displacement against actual velocity and ignores long position resets. Forward and reverse travel rotate the walk cycle in opposite directions. Moving sideways narrows the stride. Running, settling and idle glances vary by identity without advancing the session's random generator.

A valid player encounter turns only the officer who owns it. The visual turn follows the player's movement and leaves the collider and input direction alone. A marcher encounter still uses the original paired pose. Losing either participant releases the gesture over a short, individual transition and eases ordinary walking back in. Priority movement, an existing outcome or a new owner take precedence. The animation cannot create an arrest or extend its timer.

Both detail levels sample the same cycle, including during district travel. The close rig adds knee lift, ankle correction, finger curl, shoulder counter-rotation and a shift of weight on stopping. The existing distant atlas uses its four walk samples and three encounter gestures. Reduced motion keeps the authored gait and removes the secondary movement. No clips, new models, animation mixers or lights were added.

## Checks

Run `node --test test/tirana27-revolucion-officer-motion.test.mjs test/tirana27-revolucion-dynamic-cast.test.mjs`. The tests use both existing GLBs, measure boot clearances across a cycle on flat ground, check ownership and interruptions, and replay the movement at 30, 60 and 120 Hz. These are simulation and animation checks. Sloped terrain and rendering performance on mobile hardware require separate device testing.
