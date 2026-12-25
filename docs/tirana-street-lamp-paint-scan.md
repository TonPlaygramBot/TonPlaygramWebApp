# Existing street-lamp graphite paint microfinish

Scope: the two existing near kits in UrbanLighting (pedestal and curved LED arm/head housing); preserve all original placements, dimensions, mesh indices/positions/normals/colors, LED optics, shafts, far/crown models and local lighting. Only the dark graphite paint is adjusted; bright zinc keeps the original flat material response. Near limits are 32 normal / 12 battery mode and original distances 90m / 48m. The scan is anonymous surface detail, not a new model or surveyed site.

## Source and conversion

- Poly Haven [Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate), Rob Tuytel, [CC0](https://polyhaven.com/license/). [Official files API](https://api.polyhaven.com/files/blue_metal_plate).
- Free [1K diffuse](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_diff_1k.jpg), 395,923 bytes, MD5 a906d0e554596fb76c6969f2f644c5e6, SHA256 a0162bffce47d4a35613a12af22571b28c18412dc5805cbb69eac343554ef750.
- Free [1K roughness](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_rough_1k.jpg), 402,450 bytes, MD5 76c3911d8ad2416e4db3104a2ef831c7, SHA256 37168cf57144db28dd0743dab47fbebc09147fac919d5e2b5610b069c0b13a46.

Crop the same painted, unseamed panel rectangle from both images (330,518,762,734), Lanczos downsample to 64×32. Convert diffuse RGB sRGB to linear and calculate Rec.709 luminance. Use roughness in grayscale as scalar data. Each channel normalized around its median using the greater of the fifth/95th percentile spans, signed value clamped to [-1,1], packed as round((.5+.5*signal)*255). Diffuse relative data in R, roughness in G, B=0, A=255. Source relative luminance percentiles .0392627/.0452623/.0553374, roughness .254902/.286275/.329412. Exact 8,192-byte RGBA data SHA256 916debea5f4f2db7c7e5663c61bb086a587894d8d2d5b71ed03570312cdf94ee.

Packed data embeds in the local JS module, one shared mipmapped texture per UrbanLighting. Mirror repeat avoids cut-crop discontinuities. Primitive-provided UVs are retained with local part-scale/offset; only UV is added to existing merged kit. Existing vertex color red <.16 selects graphite and door paint; brighter zinc remains unchanged. Relative diffuse modulation ±18%, relative roughness offset ±.11 around original .47; graphite treated as coated metal with .14 metallic factor rather than .5 for whole kit. No new shader behavior in LED or lighting system. Dispose scene-owned texture once with original trim material.

## Verification and cost

- 3/3 `node --test test/tiranaStreetLampPaintScan.test.mjs`: exact texture bytes, shader coat split, original 5d8558f geometry array hashes, finite UVs, original budgets/lifecycle source.
- 32 actual matched WebGL executions (16 paired original/candidate comparisons): portrait 390×844 + landscape 844×390, daylight/night, ordinary/battery, pedestal/head cameras. 16 screenshots for ordinary mode. Uses original UrbanLighting class and anonymous one-lamp registry/flat ground, no production location data.
- Same 5 primary calls, 870 triangles and 5 geometries in neutral fragment; all active instance matrices and 10 local light intensities matched. Original pedestal 600 vertices/360 faces, arm 598 vertices/464 faces. Original mesh arrays identical; +9,584 bytes UV attributes, +8,192 bytes base texture/~10.7KB mip chain and one sampler; no asset network fetch.
- Private scene-fragment evidence only, not a full-city or physical mobile FPS claim.
