# Walking on raised sidewalks

Free Protest, Career and local Battle Royale use the same visible pavement triangles under Turi. The local rig and walking camera share the rise from the simulated floor to the sidewalk. This preserves movement, collisions, saved positions and camera controls. Other characters keep their existing presentation.

`WalkingPavement.ts` indexes only visited pavement batches in 8 m bins. A weak key lets each index expire with its geometry. Shader profile 1 identifies the attached top. Interpolating its height accounts for dropped crossings, clipped openings and draped terrain. The sampler ignores curb walls, steps, explicit paths and hidden batches. CityRelief applies the regional slope once to the whole scene.

The view eases over a curb or a batch arriving during streaming. Teleports start at the new height. Bridges, rides, aircraft and replays retain their own levels. In Free Protest the active district transform maps both gathering and travel positions into city coordinates before sampling. Spectator and overview cameras remain independent.

Run the focused tests from `webapp` with `node_modules/.bin/vitest run WalkingPavement StreetRendererProjection sidewalkLevels --maxWorkers=1 --minWorkers=1`.
