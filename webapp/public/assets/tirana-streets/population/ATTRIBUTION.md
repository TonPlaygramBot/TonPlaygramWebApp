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


### Additional 14 optional neutral civilian profiles

All 14 models are distinct, fully clothed MPFB2/MakeHuman assembled identities using the same verified core CC0 graphical source and neutral HOLD CC BY 4.0 capture attribution above. Five former high-resolution authoring models have separate 1K/512-pixel runtime texture derivatives, preserving original authoring assets, rig, geometry, skin, UV and material semantics. The baseline female and compatible female casual suit variants use the same corrected unbranded garment diffuse from the verified CC0 garment source; the original unresolved printed graphic is not distributed in the corrected derivative. Each neutral gait was individually retargeted to the original bind proportions, with visual-only foot support calibration, not a transferred game root or controller. Refer to source motion credits above; all derived neutral motion remains CC BY 4.0. The optional high-detail solo roster selects one source and one actor per scene lifetime; it is not a blanket simultaneous replacement of all city residents. No Turi asset or legacy graphic licence changed.

| Runtime file | SHA-256 | Original identity SHA-256 |
| --- | --- | --- |
| neutral-detail-athletic-ac27945a.glb | `ac27945aef775747e676f5be47ccfac0c24298be88e58d91e1e8b6e692c445b6` | `2ae385320c0a55b14e6b32501b10ab0609deb4ae70cf717059b32cdff415c261` |
| neutral-detail-formal-fc24f345.glb | `fc24f345595454ac7258ee0f1cc9263f04e2bef296f15f9136fc2a568a360a54` | `c88ea436949b29748aa5e593755bdbb3a0464d060b2f6d1880cbd0bdcbbf605c` |
| neutral-detail-olderformal-b23355e5.glb | `b23355e520c730a7f4ac5e37f8d0aceee03f3fae6417591a0c1d3b39554d1e98` | `0b64fbf696d2734f54acc378a2f48b67d0fd63797a8d589e981cb0ca6502e6dc` |
| neutral-detail-workwear-92faabb8.glb | `92faabb89fa77e255cc7913504d0771db3d2daf144569d3618dff7cca2b98198` | `9e7859ca0cbd2c6e453c870d5c1b44b604b2a4eab39533929ffdcfb70d73cef4` |
| neutral-detail-female-7540d6ed.glb | `7540d6edaeeaab70f3e263db8f7503d3c9a91a4001cf8782a0155567013d0a8a` | `d18263fc452505e31cb232fc9203060645c8c26a5ec5dac0cf22852bf48e4dbe` |
| neutral-detail-darkbob-9d1cbd03.glb | `9d1cbd03c1cdc7449808ea38c2b1f644b512edb56808e05e3261949dcf163b87` | `9ce456bb98782655c044b146abf1917e73c79fa2c8e4dd65e1c4f3be6dbe217e` |
| neutral-detail-elegantcurls-562043dc.glb | `562043dc76b305f6688dec00b0c48b79f31e1352fa257027edd5f43f0426ed32` | `5ee1ac69f198dad7dc35375d10c439c09b5761ed4da0fc547cee596bba8ef726` |
| neutral-detail-olderjacket-a77337c2.glb | `a77337c23fd81f05f64bccc66ff177cbf2693c891cf98797088da5d9660fcda7` | `6039d84802ea4eb1b09b5c1c10f408b057af62a5c9afff9b5d1904046351228a` |
| neutral-detail-longhair-a58bdfed.glb | `a58bdfedd131306588ddd6fcbd04207a801524f1734a9d2bd5dce0bc22821f18` | `6ade45698931e65547447bbb5a9d32d265bfcc046f6744ce8a1991148e964667` |
| neutral-detail-sportbob-d65de101.glb | `d65de101d4711a58eec86cf5a2a0db1baa2c4c4123b470c9102d74c32a102af6` | `301f47604adf3489d8700b52014e41fc38c360a67a91475d15285669c86a5384` |
| neutral-detail-broadbuild-195a4aac.glb | `195a4aac10ec159a8ecda7bb7855ae86f27ebcdc5de087e32c80e084dcb2dcf4` | `0052417654f7ba483b18fb950a29dc465e0b7df460cad554560072a33e6effeb` |
| neutral-detail-workwearcurls-fd463e76.glb | `fd463e76dbd60e7e08c8e014886fa4785620537bcc3d082cd8ede7ffd1e03114` | `6c5e0239f6aa34e217dada9b15dc0b4dc6623d5f023865ce0e5e3f0b121bfd96` |
| neutral-detail-burgundy-f32b65af.glb | `f32b65afe152669d72655431df4861cef26e04a700d070b95dd3589bfbb4993c` | `05a582548324e29b0d966a7c2a0535e0d36442b27b46a22378ebccccdba789db` |
| neutral-detail-elegantbob-d4c1dcc4.glb | `d4c1dcc4bd907270296bc1749fc3ec8573f359d8dfddc526c08f79368c53171e` | `aaa6a4812b85bac2f0ffde4e1ca449684116f26fa24c8097dddaa71e7c5177a7` |
