# Tirana city update — asset credits

## Uploaded models

- **Great Mosque of Tirana, Albania**, by **Archéomatique**. Source: https://sketchfab.com/3d-models/great-mosque-of-tirana-albania-60af8a8211ff45729f2ce88a285a6443. The uploaded GLB identifies **CC BY-NC 4.0** (https://creativecommons.org/licenses/by-nc/4.0/). This is a noncommercial licence; it is not an unrestricted commercial-use asset.
- **Volkswagen Golf GTI 2025**, by **geyges**. Source: https://sketchfab.com/3d-models/volkswagen-golf-gti-2025-84fe6c2b9feb4c8a854d16f3daf33eab. The uploaded GLB identifies the **Sketchfab Standard licence** (https://sketchfab.com/licenses). It is not a CC0/open-source model. Confirm the supplied model's acquisition rights before distribution in a commercial release.

The uploader supplied both originals. Runtime derivatives bake transforms, resize textures (mosque up to 2048 px, car up to 1024 px), and use Draco with 16-bit position quantisation. Their original triangle topology is preserved. The mosque scan is centred and its main plinth aligned with terrain; below-plinth scan fragments are retained. Original SHA-256 and derived SHA-256 values are in manifest.json. Source scans include existing imperfections.

## Original bike models

City bicycle, mountain bike, delivery e-bike, city scooter and street motorcycle were authored for this repository in Blender. Editable .blend files and Python generators are included. These five original meshes may be used under **CC0 1.0**: https://creativecommons.org/publicdomain/zero/1.0/. They do not copy a downloaded third-party bike.

## Identity artwork and raised signs

Brand artwork remains the property of the respective owners; it is not covered by the bike CC0 dedication. Blender creates a metal cassette and extruded silhouette from packaged artwork. Physical mounting sizes are authored rather than surveyed. These marks are attached to matching mapped tenants; they are not endorsements.

- **conad** — https://www.conad.al/
- **mulliri** — https://mullirivjeter.al/
- **spar** — https://spar.al/
- **bkt** — https://aab.al/en/
- **credins** — https://aab.al/en/
- **raiffeisen** — https://aab.al/en/
- **plaza** — https://www.plazatirana.com/
- **rogner** — https://www.hotel-europapark.com/
- **vodafone** — https://www.vodafone.al/
- **one** — https://www.one.al/
- **big-market** — https://bigmarket.al/
- **University of Tirana** — https://unitir.edu.al/ ; artwork https://unitir.edu.al/wp-content/uploads/2019/08/logo.png

## City placement references

Existing OpenStreetMap-derived world data retains its existing repository attribution and ODbL requirements (https://www.openstreetmap.org/copyright). Roundabout records link their source OSM ways. Station names and locations come from mapped buildings, not invented facilities.

Official references reviewed for identity and city context:

- Municipality of Tirana: https://tirana.al/ and https://opendata.tirana.al/
- University of Tirana: https://unitir.edu.al/maps/ and https://unitir.edu.al/njesite-kryesore/
- Polytechnic University: https://itc.upt.al/
- Maritim Hotel Plaza Tirana: https://www.plazatirana.com/
- Conad Albania: https://www.conad.al/

Police dispatch timing, traffic-controller phases, parking bays and pedestrian routines are fictional game rules. They do not describe operational police procedures or surveyed traffic timings.

## Detailed street mobility models

- **City bicycle**, Innerscene Corp, CC0 1.0: https://www.innerscene.com/tools/library/3d-parts/city-bicycle-58a2a324 (source SHA-256 `991f3defc3827f30b0521df257b33f243bf86398f26691a46733e9ef54b1b74a`).
- **Road motorcycle**, Innerscene Corp, CC0 1.0: https://www.innerscene.com/tools/library/3d-parts/road-motorcycle-f2519759 (source SHA-256 `99a43f29580c3ec2c797131b372f67b9be877010d383e2baf5358106e1913ed9`).

Downloaded 2026-12-04. Derivatives keep the source materials and triangles, merge pieces by material within each moving assembly, and put wheel pivots at the hubs. The motorcycle footprint was normalized to the existing 1.98 m game envelope. The original assets remain available for low graphics and load failures. No third-party model is downloaded by the game at runtime.

- **City scooter replacements (Burgundy)** — original unbranded geometry authored for TonPlayGram, governed by the existing project terms; no additional licence is granted here. No external model, texture, logo or manufacturer artwork. Generated with Blender 4.3.2, identical prior outer dimensions and wheel pivots, matched mobile and detailed tiers with the same rider contact points. Mobile GLB 175164 bytes, SHA-256 `ec16ea678347d1651213e53b176f0976cf5aac0df67fa744b68c3bff8de7d37a`; detailed GLB 378732 bytes, SHA-256 `a00116a40e1b7b7096788ef69d8549c15a4073d8b67feac60173dc6e3f1bb390`. Existing original city scooter retained as fallback. Neutral seated visual pose uses the existing Quaternius CC0 operator rig; its original attribution remains in `../living/ATTRIBUTION.md`.
