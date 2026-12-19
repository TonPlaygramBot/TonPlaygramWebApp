# Tirana 27: Eyes of Tirana facade finish

The existing CityRenderer resolves the mapped Eyes of Tirana landmark at
`[-269.17735, 0.12, -126.90480]`, with its nearby source building
[`885643061`](https://www.openstreetmap.org/way/885643061). Its current mesh
is a simplified original approximation, not an as-built model. This finish
does not correct the existing silhouette, section setbacks or dimensions.

Visual references (no reference pixels included):

- [Zanetti, installed facade package](https://www.zanettisrl.it/en/project/eyes-of-tirana/):
  glazed cells, exterior shading and prismatic aluminum-composite cover panels.
- [XPlan Studio's project submission](https://www.theplan.it/award-2025-large/eyes-of-tirana-tower-sculptural-landmark-with-iridescent-facade-and-sustainable-design-in-albanias-capital-xplan-studio):
  restrained dark purple and yellow color shift on the composite.
- [Andrew Shenouda, street-level project photography](https://andrewshenouda.com/portfolio/eyes-of-tirana/),
  including photograph 5: blue-gray glass with dark vertical profiles and a
  warmer highlight in oblique daylight. Construction features in this photo
  are not added to the game.

The Tirana 27 renderer opts in to shared near/far materials: muted blue-gray
glazing plus a weather-weighted view-angle sheen, dark composite framing,
and a bounded warm shift on the existing accent fins. This is an inexpensive
sky approximation, not scene reflection or physical multilayer simulation.
The existing vertex/normal buffers, LOD switch, draw groups, placement, shadow
flags, collision, routes and all shared callers' defaults are retained. No new
textures, geometry, lights, network requests or reflection capture passes.
