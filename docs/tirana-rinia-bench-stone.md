# Parku Rinia: public seat pads
The [Strolling Tirana municipal/GIZ guide, p.56](https://www.transformative-mobility.org/wp-content/uploads/2023/03/Strolling-Tirana-Youth-Edition-2022-6KXyVo.pdf#page=58), photo by Esta Hasa, provides park-level visual context for the matte beige/grey hardscape and its mineral finish. It does not identify the individual pads or certify their material or dimensions. No photo pixels are reused. The ten exact public bench nodes and eight-pad-flag arrangement per node remain the ones documented in [the mapped Rinia garden layer](tirana-rinia-gardens.md); the apron geometry itself is an existing artistic interpretation.

Only Tirana 27 opts into the bench-pad detail. A compact two-component local tile coordinate field in the same batch marks the original wood-bench flag tops; all other positions, normals, colors, and collision are unchanged. Fine original stone pits, tonal aging, and a small bevel tint fade before they alias; no texture fetches, added draws, topology changes, or startup scheduling changes.

The narrow mapped footway 1111644193 is a tunnel (layer -1) and is intentionally not given a street-level treatment.

Four focused tests pass. Same-camera 390×844 Chromium/SwiftShader staging of exact node 4642346148 used the actual bench kit and the actual mapped pad geometry on a neutral ground plane; 3 draw calls/1442 triangles unchanged. This is not full-route or physical-phone QA.
