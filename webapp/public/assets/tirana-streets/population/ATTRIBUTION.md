# Tirana city population assets

`tirana-articulated-bus.glb` is original geometry authored in Blender 4.2 with `webapp/scripts/blender/build_tirana_population.py`. It is 18 m long and 2.55 m wide, with three axles, an articulated rear section, door leaves, seats, handrails, mirrors, destination signage and a driver cabin. Units are metres; glTF forward is -Z and up is +Y.

The municipal green livery and articulated silhouette were informed by these visual references:

- https://greentirana.com/bus/ — Tirana green hybrid fleet.
- https://busphoto.eu/photo/715218/ — Solaris Urbino III 18 Hybrid in Tirana.
- https://fotobus.msk.ru/photo/3720278/ — Mercedes-Benz Citaro G in Tirana.
- https://fotobus.me/photo/3723391/ — articulated Kombinat–Kinostudio service.

No source photographs, logos, textures or third-party bus meshes are bundled. The model is an original game approximation, not an exact manufacturer replica. The plate is fictional. Route names are scenery; buses follow the game's road graph rather than real timetables.

`citizen-0.glb` through `citizen-7.glb` are Blender derivatives of the repository's existing `webapp/public/assets/table-tennis/chess-human.glb`. They retain its rig, textured facial features and UVs, with eight combinations of head proportions, facial hair and clothing palettes. Runtime body proportions add further variation. They are variants of one source avatar, not eight independent scans.

Original human source: https://threejs.org/examples/models/gltf/readyplayer.me.glb

Creator/platform: Ready Player Me. These models are not CC0. The original metadata and existing project permissions apply to these derivatives; see `webapp/public/assets/table-tennis/CREDITS.md`. This change grants no additional licence.

`bus-occupants.glb` is a derivative of the two Ready Player Me variants `citizen-0.glb` and `citizen-1.glb` above, under the same terms. It uses seated driver and passenger poses, decimated meshes, vertex colours sampled from the original materials and separate head meshes. Rebuild from `webapp` with Node 24 using `node scripts/tirana/bakeBusOccupants.mjs`. Nearby street NPCs use the eight rigged assets above.

`street-readers.glb` uses the same two Ready Player Me source characters and terms as `bus-occupants.glb`. Rebuild the outdoor seated poses, page geometry and sampled colours with `node scripts/tirana/bakeBusOccupants.mjs --public-seats` from `webapp/` under Node 24. The book is procedural.


## Optional neutral detailed civilian pilot

`neutral-detail-male-ab894360.glb` (7,974,196 bytes, SHA-256 `ab894360132bf7eccfec4b2471242a8080cf91b14e0ec1bbcdbe542751061dc0`) is a fully clothed original MPFB/MakeHuman assembled civilian. Source MPFB 2.0.18 (https://extensions.blender.org/add-ons/mpfb/) and MakeHuman official CC0 system graphics (https://www.makehumancommunity.org/about/license.html ; https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html). Underlying graphical assets CC0; MPFB plugin code GPL-3.0-or-later, not bundled here. Chosen graphics: middleage_caucasian_male, male_casualsuit01, shoes02, short01, eyes, eyebrow001, eyelashes01 and teeth_base.

Neutral walking motion adapted from RAI Institute and Boston Dynamics, **HOLD: Humanoid Omniskill Loco-manipulation Dataset** (October 2026), https://github.com/rai-opensource/hold/tree/f80b04d384d4ec8922c88deada878c88597a3cf9 ; Creative Commons Attribution 4.0 International — https://creativecommons.org/licenses/by/4.0/ . Performer Jonathan Foster credited by the source authors. Source `data/bvh/100_percent_scale/S0_normal_walk_0.bvh`, SHA-256 `eeb5177978352827450be7f8612c039cfad2b36a1d3bb054136a91b8fbbb762b`. Retargeted body joints, in-place cyclic timing, and visual-only support correction; no source root path or simulation behavior is transferred. Derived motion under CC BY 4.0; no new licence claimed for pre-existing project assets. Other roster entries remain held, are not runtime sources, and are not included in this package.
