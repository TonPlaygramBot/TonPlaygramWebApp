# Tirana 27 and Racing · upper apartment façades

The Blender balcony kit already had a slab, front rail and two handrail returns. From an oblique street view, both sides were open below the returns. The same flat window frame also repeated over entire elevations. `FacadeCompletionLayer` now finishes the returns with steel posts and bars. Some stacks have bronze diamond fillets between the uprights and others have recessed panels in muted green, ochre, clay or blue. A subset of open sills has projecting metal guards or paired shutters with angled louvres and hinge straps.

The existing [coded apartment glass](tirana-balcony-life.md) also has deeper interiors. A view ray meets the nearest wall, floor, ceiling or back of the room. As the viewer moves along the street, the reveal hides the rear shelves and pictures. The existing curtains, blind, tinted glass, reflection and night lighting remain in front. The older dedicated housing kit keeps its own material and projections.

## Evidence and boundaries

Footprints, building use, storey data and available street names come from the existing city extract by [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The geometry and shader are original procedural artwork, informed by the existing Tirana apartment references and [balcony art](tirana-balcony-life.md). The designs and colours are inferred variations. They do not document individual properties or interiors. No street imagery, products or third-party models are embedded.

Only ordinary `apartments` or `residential` shells with an existing upper-floor bay can receive the new physical pieces. The selector checks the shared façade ownership rules, the specialist housing catalogue and each window's storey marker before distance sorting. It pairs each balcony with the matching window on the same host and leaves window boxes, condensers, dedicated east façades and narrow edge bays clear. The screens sit behind the existing front rail and below the troughs. Neither original laundry nor shades move.

## Coverage in the retained city extract

| Candidate feature | Count |
| --- | ---: |
| Residential hosts with new physical detail | 247 |
| Balcony bays with open sides completed and bronze detailing | 4,804 |
| Balcony bays with side rails and enamel panels | 4,137 |
| Sills with shallow guards | 7,148 |
| Paired louvred shutter sets | 7,497 |

The 23,586 candidate mounts span 27 cells of 960 m, using each source ring's mean coordinates, and include 22 explicit street names. Glass depth uses the wider existing room catalogue of 117,909 coded panes on 419 hosts. The numbers count candidate bays once per shared map. Only nearby admitted instances draw.

## Rendering and checks

Both baked and GLB kit instances pass their original world transform to the fittings. The near pass uses four instanced batches, one material and no extra textures, lights or per-frame animation. Normal quality caps the four batches at 26, 26, 28 and 26 instances within 72 m for at most 9,488 triangles. Battery mode uses 7, 7, 8 and 7 within 39 m for at most 2,584 triangles. These are geometry limits. They are independent of device frame rate. Building eviction drops the weakly held placements. Layer disposal releases all batches, geometries and the material. The work leaves roads, entrances, colliders, positions, heights and storey counts unchanged.

`ApartmentTrim.navigation.test.ts` checks ownership, alignment, clearance, normals, culling, disposal, both budgets, room shader isolation and mapped coverage. For a close inspection in the shared coordinate system use a 43° camera at 7–9 m above street level, aimed at about 10 m. The table gives the wall target and a street-side position. Move closer along the line to see individual shutter blades.

| Street | Building ID | Camera X, Z | Wall X, Z |
| --- | --- | --- | --- |
| Rruga Pjeter Dungu | 945596209 | 2505.29, −2214.97 | 2496.70, −2196.18 |
| Rruga Loni Ligori | 746306406 | −3321.30, −675.95 | −3303.12, −699.37 |
| Rruga Mihal Grameno | 548345165 | 1336.91, 406.24 | 1324.47, 379.32 |
| Rruga Ëngjëll Mashi | 671777368 | −3406.12, 260.42 | −3398.48, 243.41 |
