# Tirana 27 Career sky radiance

Poly Haven publishes the following HDRIs under [CC0](https://polyhaven.com/license).
Publication dates and authors come from the Poly Haven catalog. These are lighting references, not Tirana photographs.

| Source | Author | Published | SHA-256 of source |
| --- | --- | --- | --- |
| [kloofendal_43d_clear_puresky](https://polyhaven.com/a/kloofendal_43d_clear_puresky) | Greg Zaal | 2023-07-21 | `de7ba9d0b070470dbb70d0144294c8708068df353537b26ab59c394707e84377` |
| [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | Greg Zaal, Jarod Guest | 2022-11-19 | `fd94c84997b8a3c353b62c2125a9b44e19509956986a126e472684432a02d798` |
| [kloofendal_overcast_puresky](https://polyhaven.com/a/kloofendal_overcast_puresky) | Greg Zaal | 2023-07-28 | `5f98aa01d43a49cd899299751a978b3e5559a76300198b5dd2d9c68ecc4ad130` |
| [qwantani_night_puresky](https://polyhaven.com/a/qwantani_night_puresky) | Greg Zaal, Jarod Guest | 2025-08-22 | `480d67a67c8d7f8b69fe2334461b2004d7b420a61db1f68fa9043d91ee702b98` |

To reproduce the atlas, download each Radiance HDR (1k) from
`https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/<name>_1k.hdr`
and save as `<name>.hdr`. Run `node webapp/scripts/bake-tirana-skies.mjs /path/to/files`
from the repository root. Check the printed hashes against the table.

The 64 KiB atlas contains four log luminance channels from the upper hemispheres.
The existing city clock supplies chromaticity, sun, moon and fog. Clear, broken cloud,
overcast and night radiance blend continuously, with the overcast layer covering
rain, hail and snowfall. No remote service is used in the game.
