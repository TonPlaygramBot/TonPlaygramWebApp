# Competition-floor scanned wood

Used by Pool Royale, Snooker Royal, and the six approved tabletop board arenas. The native 4096² compressed detail below is opt-in for Four in Row Royal, Ludo Battle Royal, Checkers Battle Royal and Murlan Royale only. Owned arena geometry and original lighting, branding, contact-shadow and line art remain unmodified.

- Source: [ambientCG Wood Floor 070](https://ambientcg.com/view?id=WoodFloor070), photometric stereo, released 2025-11-30.
- Copyright/license: ambientCG, [CC0 1.0](https://docs.ambientcg.com/license/).
- Exact official archive: https://ambientcg.com/get?file=WoodFloor070_4K-JPG.zip
- Archive bytes: 66075061; SHA-256 `c2be5eaa5a680fbe5110780c408cf0e1a52982d74fabc6059dba9328c667e69c`; ZIP CRC verified.
- Original color map: `WoodFloor070_4K-JPG_Color.jpg` (4096×4096 RGB, 17215049 bytes, SHA-256 `c34250dc83793ce363f2f2f7fb93927732cd9ae9e509f81ca307506cfb3ed4c2`).
- Runtime: Lanczos downsample to 512×512 RGB, JPEG quality 90, 4:4:4 sampling, optimized; 61843 bytes; SHA-256 `b8cc066d66c9a8abee4f78703c257d1def39e0689f93b94f46904ad10a98549c`. Tile is composited into the existing 1024² canvas floor atlas; no added GPU texture, sampler, draw or geometry. Original archive is maintained separately, not served to players.
- Existing satin-finish shader retained. This is a photographic albedo refinement, not a new physically based normal/roughness pass.

## Ultra native repeat derivative
- Source is the same verified 4096² original above (CC0), not the 512px runtime image. Periodic padded/cropped Lanczos downsample, RGB 4:4:4 baseline JPEG quality 92, optimized. `woodfloor070-color-1024-q92.jpg`: 1024×1024, 275776 bytes, SHA-256 `28a1b1bbc8da40ad1931c9dcf3ca2100e4ecdafb9f8e0342ebfec6a29cf0e5f1`.
- Four tile repeats across 11.2m effective 4096 texels/365.7px per metre. Existing 2048² branded contact/lighting overlay retained; one extra sampler only on qualifying Ultra. Not a literal 4096² atlas. RGBA8 mip estimate +5.33MiB vs 2K; no new geometry. 2K/1K fallback unchanged.

## True native 4K repeat
- `woodfloor070-native4096-etc1s.ktx2`: genuine original 4096² RGB photograph, not upscaled. The original JPEG is decoded without resampling and vertically flipped offline to match Three.js JPEG Texture `flipY` versus compressed KTX2 upload orientation. Losslessly staged PNG SHA-256 `13f9d33fb392deaa9cc172aec6588a71c0bd09d7aa29917d58814179be46bc9f`.
- Khronos KTX Software v4.4.2, ETC1S BasisLZ qlevel 255, sRGB, wrap-aware complete 13-level mip chain, single-thread encoder; `ktx validate --gltf-basisu` passed. Compressed bytes 2962349; SHA-256 `9fec8e72638c4893c4d15949010dafa75c2fdecb7af5c57aefab73e56f0ece96`. The tool itself is not distributed. Local decoder comparison MAE 2.722 RGB levels and PSNR 36.81 dB versus the stage pixels.
- Only explicit Ultra next-entry in those four games (Four and Murlan Ultra; Ludo Ultra/Ultra+; Checkers explicit 120/144 Hz marker), never automatic or legacy refresh rate on known ≥8 GB device, WebGL2, native ≥4096 texture capability, no data-saving mode and supported compressed target. Exact asset hash and all mip block sizes checked; uncompressed fallback rejected. Existing 1024² native JPEG fallback and 1K branded board atlas remain; no extra draw or texture count compared with legacy Ultra. GPU mip payload bounded ≤22 MiB (actual private BPTC 22369648 bytes; other qualifying formats may be smaller). Original CC0 provenance above applies to this derivative.
