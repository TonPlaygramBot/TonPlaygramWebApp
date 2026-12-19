# Blloku corner: reviewed first upper frontage

The Pjetër Bogdani / Sami Frashëri corner (OSM way 400645216) has a pale
painted frontage and dark slab edge over the shops in [denisju_osm's
22 March 2025 Mapillary photograph](https://commons.wikimedia.org/wiki/File:Mapillary_Blloku_Tirana_by_denisju_osm_-_2025-03-22_06H25M13S986_(616245771235465_of_nZcf2CRPTuK59wxDXOb0tN).jpg).
The image is used as a dated visual reference only; no pixels are shipped.
It is not a survey of the currently occupied shops or upper stories.

Apply the finish only to the existing marked first upper band of the
surveyed corner faces. Preserve the existing shell/panes, storefronts,
walkable surfaces, dimensions, positions, collisions, and gameplay. This
pass deliberately excludes the one-window shutter trial. The material relief
here is shading, not an enlarged structural slab.

The central city shell's original material is replaced asynchronously when
the embedded street plaster and normal maps are ready. A diagnostic raycast
through the frontage confirmed that replacement is actually visible.
Three.js's material clone does not retain custom shader hooks, so this
particular opt-in finish is installed on both the original and the PBR
replacement, reusing the replacement's maps and UV layout. Other finishes
are not copied by default. The packed wall mark is scoped by exact ordered
footprint and height and does not add triangles, assets or submissions.
