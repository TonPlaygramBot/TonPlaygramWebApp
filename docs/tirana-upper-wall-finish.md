# Multi-storey exteriors in Tirana 27 and Racing

Both games use the same mapped neighbourhood shells and close glass.
The existing windows have varied frames, blinds and reflections. Previously
the adjoining wall from street to parapet had a single plaster finish.

Four finishes now use the mapped storeys and the existing bay grid to
place painted vertical strips, blue-grey infill, ochre spandrels or paired
sage panels. The sill, rendered surround, slab edge and cornice follow
the same grid. A [later street-level pass](tirana-ground-floor-windows.md) details unclaimed
ground floors. Courtyards and existing balcony details retain their original
geometry and shading.

These are original game finishes. The source is the project's existing
OpenStreetMap snapshot (© OpenStreetMap contributors, ODbL 1.0) for
footprints and level tags. The colour of an individual facade and the
shape of its coping are artistic estimates. No use or shop is assigned
to an unspecified building.

## Scope

The eligibility check requires a consistent mapped level count and
a civilian shell. It skips separately authored and named sites, shops,
specified wall and roof finishes, non-flat roofs, construction, special
models and other protected profiles. Rural and eastern supplement layers retain their own finishes.
It can refine a parapet where
the game already renders a flat roof without a recorded shape.

The shared neighbourhood snapshot has 1,813 eligible outlines with windows across 41
960 m grid cells. Of these, 389 have at least five levels. The exterior
walls have 13,376 projected faces and 97,318 upper bays. Counts exclude
courtyards, empty walls and ground-floor bays.

## Rendering and checks

A spare bit in the existing facade class byte enables the wall shader.
The finish uses the existing fade from 30 to 130 metres and the aperture
pixel footprint. It adds no texture lookups, shader varyings, vertex
buffers or draw passes. Close parapet boxes become bevelled trim within
the old 32 by 18 cm cross-section. Each replaced edge adds eight triangles
to the same streamed roof batch. Terrain, collision and navigation stay
unchanged.

The focused checks are in `upperWallFinish.test.ts`. To compare the four
styles, inspect the longest edges of ways 460558929, 318665826, 318665850
and 543006225 in that order. The comparison fixture uses the retained
plain walls and rectangular coping on the left and the new finishes on
the right, with the same projected openings, glass, textures and light.
