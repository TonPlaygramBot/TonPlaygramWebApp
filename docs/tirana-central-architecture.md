# Central Tirana architecture

Tirana 27 and Racing share these exteriors. The existing mapped footprints, pedestrian paths and collision shapes stay in place. The detailing uses original geometry, flat material batches, and the existing distance and disposal rules.

| Site and OSM way | Exterior detail | Reference already recorded in the project |
| --- | --- | --- |
| Galeria ETC · 535208028 | Floor bands continue around the short western arc segments. The roof projects above the glazing. The entrance sits below the gallery panel. | [Façade contractor](https://www.metalyapi.com/projects/european-trade-centre) as described by the existing profile and [ETC corridor notes](tirana-etc-corridor.md) |
| Katedralja Ngjallja e Krishtit · 469978008 | Recessed arches, west portal facing the steps, a glazed drum, slate dome and cross | [Daniel, 2016, CC BY-SA 2.0](https://commons.wikimedia.org/wiki/File:Orthodox_Church_Tirana_2016_albania.jpg), local reference `city-orthodox.jpg`, and [entrance notes](tirana-cathedral-railings.md) |
| Taivani · 236569963 | White ribbons follow the fountain-facing perimeter, with projecting shade, dark glazing and a ribbed skylight | [Avi1111 / Dr. Avishai Teicher, 2014, CC BY-SA 4.0](https://commons.wikimedia.org/wiki/File:Taiwan_center_in_Tirana.JPG), local reference `taivani-2014.jpg` |
| Xhamia e Et’hem Beut · 175108083 | Five close-range arcade bays, alternating masonry, entrance and window grilles. The far silhouette stays unchanged. | [Existing restoration references](tirana-fps-city.md) |

The building profiles and archival images guide the appearance. Dimensions, bay spacing and colours are artistic estimates. Current street-level conditions were not independently verified. The ETC roof retains its simplified height. The cathedral offices remain separate, and a separate bell tower and chapel await verified footprints. Namazgja keeps its existing Blender model. No photographs or external textures are added by this change.

The mapped geometry is © OpenStreetMap contributors, ODbL.

## Verification

Run from the repository root.

```sh
node --test test/tiranaCentralArchitecture.test.mjs test/tiranaNativeLandmarks.test.mjs test/tiranaPublicBuildings.test.mjs
npm run test:navigation --prefix webapp -- CentralArchitecture.navigation
```

The first suite checks triangle normals and budgets, footprint bounds, spacing for existing signs, the cathedral portal and the mosque's near and far geometry. The second mounts the actual layers for both maps and checks culling and disposal. A local 1200×800 Chromium WebGL inspection of each isolated exterior measured these geometry counts, excluding the test ground plane.

| Exterior | Draws | Triangles |
| --- | ---: | ---: |
| Galeria ETC | 6 | 6,140 |
| Resurrection Cathedral | 7 | 4,850 |
| Taivani | 5 | 4,255 |
| Et’hem Bey (near) | 5 | 4,628 |
