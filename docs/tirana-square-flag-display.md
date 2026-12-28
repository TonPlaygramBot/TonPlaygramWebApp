# Square-side visual display (Career)

Artur provided a short visual reference showing a flag and dense smoke. This candidate interprets the visual motif as a fictional, read-only display in the game's paved public square near its Durrësit approach. It deliberately does not recreate specific real-world violence, burning property, people on burning objects, road obstructions, ignition, hazards or interactive actions.

- One anonymous existing flag-bearing crowd mesh from the already-loaded Career presentation pool, no new actor in game simulation or identifiable real person.
- Six decorative grey haze sprites, one canvas alpha texture, no dynamic lights, physics, explosions, smoke damage, collision or score. Idle/fixed with reduced motion. Visible only in the active local square view, within a bounded distance and hides close to the viewer. No Festival menu.
- Runtime placement chooses an existing plaza surface near the named approach, rejects roads, paths, buildings, parks and water with clearance, and stays within the existing square presentation distance. If the source data fails verification, no prop is emitted. No geographic data changed. Existing municipal fixtures are untouched.

Tests: two targeted Node checks against the repository's actual central world JSON (repeatability, occupied/absent-map rejection, nearby-only visibility), syntax compilation for the changed classes. Detached real Chromium WebGL haze fixture produced six draws, animation update, static reduced-motion frame, zero JS errors and complete scene removal. This is not the full Career scene, mobile FPS or physically tested handset. Verify one actual free-roam approach and leave before merging.
