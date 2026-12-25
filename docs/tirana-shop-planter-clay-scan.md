# Existing ordinary entrance terracotta finish

The authored entrance planter in ShopPavingLayer has a separate exterior clay and lip finish, soil, leaves, stems and flowers. Existing material used synthetic sine-wave tone and random speckles on clay. This changes the marked clay/lip only to real surface data while retaining original tint, shape, contact darkening and thrown bands. Existing 1,452-vertex geometry, colors, foliage smoothing and all other material branches remain unchanged; no new planters, model replacements, or locations.

## Source

Poly Haven [Planter Pot Clay](https://polyhaven.com/a/planter_pot_clay), Amal Kumar, [CC0](https://polyhaven.com/license/), official [files API](https://api.polyhaven.com/files/planter_pot_clay). Only a compatible clay surface band is used, not the source model.

- [1K diffuse](https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/planter_pot_clay/planter_pot_clay_diff_1k.jpg), 596,319 bytes; MD5 6823eb18ca73c8cdcb3cbc04704c443b; SHA256 4f2962fd238401e49fd400596fdccd1ee9e2cca9ed21e44bb924dca3076f524c.
- [1K roughness](https://dl.polyhaven.org/file/ph-assets/Models/jpg/1k/planter_pot_clay/planter_pot_clay_rough_1k.jpg), 525,864 bytes; MD5 5fc4679257bc6646d37132d8f6b9f804; SHA256 65a9dba6051eaed405a26783ef6a7fc993d870e339ea616b9223e4d686a70382.

Crop matching visible lower exterior atlas rectangle (8,680,1016,1008), excluding UV padding, bases, inside, rim and green moss. Lanczos resize both to 128×64. Convert diffuse sRGB to linear, compute Rec.709 luminance, use grayscale roughness as scalar. Normalize signed variation relative median, dividing by larger of 5th/95th percentile spans, clamp [-1,1]. Pack rounded (.5+.5×signal)*255 into red/green channels, B=0/A=255. Luminance q5/median/q95 .1166238/.1561934/.2016708; roughness .4823529/.5529412/.6627451. Exact packed RGBA 32,768 bytes, SHA256 3f58c0e747bd1fac7407ab436148c5c08cf824f13070eca592efd957b91adcc9.

Existing clay and lip tags sample one embedded texture only while original broad-detail footprint >0. Mirrored angular wraps and explicit angular derivatives avoid a seam; the texture is vertically mapped in original 0.37m pot frame. Neutralized luminance multiplies original color; original contact shading and thrown fine band remain. Original clay/lip roughness .88/.69 adjusted by measured variation up to ±.09 near the pot. Other tags retain exact original response. No network fetch; original owner disposes the texture once with existing material.

## QA

- 3/3 exact Node source tests verify scan bytes, shader tag scope, original geometry arrays, unchanged foliage smoothing, existing 24/8 normal/battery instance limit and one-time disposal.
- 48/48 actual pinned Chromium WebGL executions, 24 matched original/candidate pairs on an anonymous fixture using exact existing planter geometry, foliage smoothing and production material. Portrait 390×844 / landscape 844×390, daylight/night, both sides of angular wrap, near/far/no-clay controls. All 16 far and no-clay pairs pixel-identical; eight close pairs show the material update. All 24 candidate textures retired exactly once. Existing integration test expectations updated; its complete mapped runtime test was not run.
- Exact 1,452 vertices, 484 pot triangles plus two neutral ground triangles, 2 primary draws and 2 geometries unchanged. No-clay control 318 triangles incl ground. 0→1 embedded texture per original material owner (32KB base/~42.7KB mip chain), no changes to geometry or vertex attributes and no asset network requests. Original placement and 24/8 cap intact. Far control uses fully faded footprint; intermediate LOD still blends.
- The existing foliage remains faceted, as before; this is a clay-material pass, not a complete photorealistic plant replacement.
- No full-city or physical S25 claim.
