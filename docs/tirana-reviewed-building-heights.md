# Tirana building height review, December 2026

At the first review the two Streets world exports and Kart Royale Racing agreed on 34,057 unique building IDs, shell outlines and heights. The terrain, map boundaries, source tags and building outlines are unchanged. The shared review runs after authored landmark corrections and again at the mapped-cell boundary for direct consumers. A second pass is a no-op. Each entry checks the original height, outline length and first projected point. Parts, raised shells, prior overrides and new vertical evidence take precedence. The model retains the former height and labels the basis and OSM version independently of source tags.

## Five reviewed shells

Model heights use the map convention of 3.2 m per storey. These are visual estimates. Four use mapped storeys and one uses a name. The latter is explicitly distinguished in the data.

| OSM way and reviewed version | Previous → current (m) | Evidence |
| --- | --- | --- |
| [404972899 v4](https://www.openstreetmap.org/way/404972899/history/4) | 12 → 54.4 | The retained apartment and December record both read “17 katëshi”. This estimate from its name has no numeric height or floor tag. The four “Nëntë katëshi” ways already have nine levels and 28.8 m each. |
| [405763973 v6](https://www.openstreetmap.org/way/405763973/history/6) | 3 → 9.6 | Lois Apartment has three levels and an unusable zero height. The revised v7 outline still has three levels. |
| [838247433 v2](https://www.openstreetmap.org/way/838247433/history/2) | 1 → 25.6 | Rruga Tahir Sinani lists eight levels and a conflicting 1 m total. Keep both tags and render eight levels. |
| [1210631491 v4](https://www.openstreetmap.org/way/1210631491/history/4) | 3.2 → 22.4 | Seven levels on the same outline and address at Rruga Medar Shtylla 40. |
| [1512253127 v5](https://www.openstreetmap.org/way/1512253127/history/5) | 3.2 → 25.6 | Eight levels on the same named pair of staircases at Rezidenca Kadiu. The newer footprint moved, so only the floor count transfers. |

Keep the existing authored tower heights. In particular the revised outline of 885643060 spans an adjoining tower already represented by 885643061. Raising both would duplicate its mass. The revised 624100501 shell also overlaps a neighboring address, requiring separate outline review.

## Coverage and limits

The initial review reduced the number of shells at or below 3.2 m from 29,684 to 29,680. This includes genuinely low structures. That review counted **28,709** unknown-height placeholders in its original scope. Neither street names nor neighboring heights establish their actual dimensions.

The [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) dated 2026-12-12T21:21:21Z matched 33,844 active IDs. 4,302 had a positive numeric height or storey count. No matched shell at or below 3.2 m now has more than one mapped storey or a mapped height above 3.2 m. This check excludes nonnumeric tags.

Of 131 unmatched closed ways wholly within the authored bounds with numeric vertical data, 112 overlap an existing shell by more than 10% of candidate area, accounting for mapped holes. Of the remainder, 18 are building parts. The sole remaining candidate over 55 m², way 1576354362, failed the [earlier independent review](tirana-citywide-current-osm-crosscheck.md). No additional footprint was verified here. This screen does not establish coverage of untagged ways or unmatched multipolygon relations.

## Storey alignment in the retained centre

The legacy centre export kept total heights but omitted the OSM storey tags on ordinary shells. The December extract confirms **189** unnamed, unsplit buildings with a positive integral `building:levels`, the same ordered footprint to the centimetre and compatible total height in both maps. The reviewed set includes 31 apartment buildings, six other residential buildings, six houses, two retail buildings, two offices and 142 buildings of unspecified use. Levels range from two to 17. Direct OSM street addresses include 19 on Rruga e Elbasanit, 12 on Mustafa Lleshi, 11 on Asim Zeneli and 10 on Jul Variboba.

[Way 404972894 v8](https://www.openstreetmap.org/way/404972894/history/8) has 12 levels across 48 m. [Way 459085876 v8](https://www.openstreetmap.org/way/459085876/history/8) has ten across 38 m. Racing previously drew 14 and 11 upper window rows respectively on the fallback shell. Both renderers now reserve the entrance level and align 11 and nine upper rows with the close-detail layer. The other 187 buildings retain the game's existing 3.2 m per storey estimate. The 1,032 tagged levels give 843 upper rows across these buildings. Actual glazing, floor spacing and sill locations remain visual interpretations.

For these approved shells, Tirana 27 keeps the original wall outline at all distances. This bypasses the generic rectangular replacement that could shrink the base to 73% of its footprint. All checks leave gameplay geometry, roof heights, authored sites and the surrounding neighbourhood data unchanged. The compiler excludes unverified, changed and raised outlines, non-flat roof profiles, special models, access sites and conflicting heights. A later plan, height or tag change causes the renderer to fall back to its regular grid.

## Reproduce

The first command checks the three local exports without a regional input. For the optional source comparison, use Python with pyosmium and an Albania OSM PBF. Source updates may change the comparison. The reviewed file has SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`. The extract and intermediate JSON are offline review inputs only.

```sh
node webapp/scripts/audit-tirana-mapped-heights.mjs
python3 scripts/extract-tirana-height-review.py albania.osm.pbf > /tmp/tirana-heights.json
node webapp/scripts/audit-tirana-mapped-heights.mjs /tmp/tirana-heights.json
node webapp/scripts/tirana/compileCentralStoreys.mjs < /tmp/tirana-heights.json > /tmp/centralStoreyData.mjs
cmp /tmp/centralStoreyData.mjs webapp/src/games/tirana-city-source/centralStoreyData.mjs
node --test test/tiranaCentralStoreys.test.mjs
node --test --test-isolation=none --test-concurrency=1 test/tiranaReviewedBuildingHeights.test.mjs test/tiranaLandmarkHeightAudit.node.mjs
npm run test:navigation --prefix webapp -- reviewedBuildingHeights --minWorkers=1 --maxWorkers=1 --testTimeout=60000 --hookTimeout=60000
```

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0.

## 21 Dhjetori and the Kavajës frontage

These four archived footprints had a 3.2 m placeholder and no vertical tags.
The level counts below include the ground floor. For the long frontage on
the Kavajës side the value is a **visible minimum**. Its west end appears
higher, but the available views do not establish where that change occurs.
Heights use the existing 3.2 m per storey convention for gameplay and rendering.
Facade colours, balcony spacing, window bands and trim are visual estimates.
The original tags, streets and outlines remain unchanged. A new footprint,
height, storey count or building type invalidates the corresponding estimate.

Observations from street photography by **IrdiIs** on [Panoramax](https://panoramax.xyz/)
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
No panorama pixels are distributed with the game.

| OSM building | Visible storeys | Observation | Photographs |
| --- | --- | --- | --- |
| [Kavajës shop row at the bus stop](https://www.openstreetmap.org/way/1170406861) | ≥4 | Four distinct tiers at the Tris Optics end. Street-level shops, the academy signage on the first upper storey, a pink balcony with pale glazing, then a higher enclosed balcony beneath the eaves. Trees obscure part of the roofline and the western corner has a higher section. Do not infer a uniform exact height. | [2026-02-13](https://panoramax.xyz/#pic=3c7c7eb6-9e61-4179-a16f-b9b69c5d67a5) · [2026-02-13](https://panoramax.xyz/#pic=bc195fdc-3682-42e3-9ceb-ae197b4101e6) · [2026-02-24](https://panoramax.xyz/#pic=13a7617a-cd72-44a4-9667-5b8803d67b75) · [2026-02-24](https://panoramax.xyz/#pic=81160deb-9d17-4301-a98a-cae5da591ece) · [2026-02-24](https://panoramax.xyz/#pic=9fbf76fb-28f7-4b44-8f1e-d7ed60451b22) |
| [EHW and red neighbouring sign on Muhamet Gjollesha](https://www.openstreetmap.org/way/1170406860) | 4 | Ground-floor shops and three tiers of windows and green balconies on pink plaster. A straight parapet runs above the highest balcony row. Street hedging masks the bottom of the shops. | [2026-02-24](https://panoramax.xyz/#pic=5caa57e2-0c92-4990-8a5e-d657bce55230) · [2026-02-24](https://panoramax.xyz/#pic=9ff0f543-24c6-47d7-acfe-a75984773d74) |
| [One and Vodafone on the opposite corner](https://www.openstreetmap.org/way/1170406859) | 6 | Ground-floor shops with five distinct upper rows of windows and balconies. The top glazing meets the parapet. The two perspectives establish the same pink corner building. | [2026-02-24](https://panoramax.xyz/#pic=d5ac402b-fe59-4f7b-b3ab-fed083302fda) · [2026-02-13](https://panoramax.xyz/#pic=046e5c22-9620-4e3d-8f80-97ea1cf0d6cb) · [2026-02-13](https://panoramax.xyz/#pic=68af350b-9d6f-43ae-aed3-7f5999857460) |
| [Diamond Dental](https://www.openstreetmap.org/way/1170406862) | 5 | Ground level, three blue advertising bands separated by dark horizontal frames, then one upper glazed tier beneath a flat roofline. The beige tower behind is separate. | [2026-02-15](https://panoramax.xyz/#pic=a26ea632-ce22-40b9-8378-fd9a1f27989f) · [2026-02-15](https://panoramax.xyz/#pic=af47aa05-0e11-4169-b545-60149104a600) |

## Kavajës from the junction to Poliklinika Nr. 9

The same checks apply to the following footprints. The February 2026
street views are by **IrdiIs** on Panoramax under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The colour palette and placement of balcony panels, shades and air conditioners
are interpretations of the visible street sides. The renderer retains the mapped
footprint throughout the height, including at setbacks. Existing shops and their
ground clearance are unchanged. Street imagery is linked as evidence only.

| OSM building | Visible storeys | Observation | Photographs |
| --- | --- | --- | --- |
| [Kavajës clinic at Poliklinika Nr. 9](https://www.openstreetmap.org/way/400651071) | 3 | Two upper rows above the clinic entrance, with a straight cornice. Mauve-grey walls, white window frames, balcony fronts in the same tone as the walls and air conditioners below windows. A flag hangs above the entrance. Small low windows at pavement level may face a basement and are excluded. Both edges face Kavajës. | [2026-02-24 (1)](https://panoramax.xyz/#pic=c321625a-4718-4624-ba16-e319c2c5cdac) · [2026-02-24 (2)](https://panoramax.xyz/#pic=226a1544-66fc-4421-ad44-5e6842ec0d1b) |
| [Raiffeisen Bank at 21 Dhjetori](https://www.openstreetmap.org/way/1010185352) | 6 | The junction frontage has a yellow bank fascia and five upper rows. Pink and pale yellow plaster with yellow balcony fronts, a slightly recessed top row and flat roof edge. The count applies to the corner facade. Edge 2 faces Kavajës and edge 1 faces Muhamet Gjollesha. | [2026-02-15 (1)](https://panoramax.xyz/#pic=bfdfaedf-77f7-4f2e-90c5-852754673832) · [2026-02-24 (2)](https://panoramax.xyz/#pic=5caa57e2-0c92-4990-8a5e-d657bce55230) |
| [Atlete.Gjermane21 and SIGAL on Kavajës](https://www.openstreetmap.org/way/1196135047) | 4 | A ground shop row and three upper window rows beneath the flat roof edge. White plaster with pale pink bands and an end balcony partly covered by green fabric. Both street edges face Kavajës on the north curb, across from Tris Optics. | [2026-02-13 (1)](https://panoramax.xyz/#pic=4877950f-db0f-439b-81c2-e846e5c94b62) · [2026-02-24 (2)](https://panoramax.xyz/#pic=2ea54525-8d55-4710-8682-2eaecc4dc7bf) · [2026-02-13 (3)](https://panoramax.xyz/#pic=3c7c7eb6-9e61-4179-a16f-b9b69c5d67a5) |
| [Ochre apartments at the Poliklinika Nr. 9 bus stop](https://www.openstreetmap.org/way/1196135182) | 4 | Street shops and three rows of windows to a straight roof edge, seen at the west end. Ochre plaster, shop awnings, air conditioners and blue panels in the first upper row. Edge 2 faces Kavajës on the north curb. The taller red frame behind is separate. | [2026-02-24 (1)](https://panoramax.xyz/#pic=636a10e4-b74e-4613-a66b-4edcd5f38393) · [2026-02-13 (2)](https://panoramax.xyz/#pic=a1a71187-baa2-40f7-91b8-b8b1357ad7cb) · [2026-02-13 (3)](https://panoramax.xyz/#pic=3c7c7eb6-9e61-4179-a16f-b9b69c5d67a5) |

## Rruga e Dibrës, Bardhyl, Arkitekt Kasemi and Ali Demi

These five footprints retain their mapped shape, shop positions and street clearance.
The upper floors use the same 3.2 m visual estimate per visible level, including
the ground floor. The count on Ali Demi is clearest at the west end.
Balcony grouping, awnings, shutters and plaster colours approximate the photographed
street edges. The views do not establish the appearance of the courtyards.
The photographs below were taken in February and March 2026 by **IrdiIs** on
Panoramax under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The game uses original geometry and colours only.

| OSM building | Visible storeys | Observation | Photographs |
| --- | --- | --- | --- |
| [Optik-A, London 2 and Kasara on Rruga e Dibrës](https://www.openstreetmap.org/way/471736071) | 3 | Two upper window and balcony rows above the shops. Ochre plaster and patched salmon brick, enclosed projecting bays, metal window frames, a shallow roof overhang and scattered dishes. Edge 2 faces southeast onto Dibrës. Edge 3 is the short southwest return on Ibrahim Buzhiqi by Optik-A. | [2026-02-13 (1)](https://panoramax.xyz/#pic=37ad365a-4108-4f53-bc5e-ec5356b553ef) · [2026-02-15 (2)](https://panoramax.xyz/#pic=7cfce0fd-5dd3-4388-9f96-fe40598c05bd) |
| [Brick corner by the ROYAL sign on Rruga e Dibrës](https://www.openstreetmap.org/way/1243582165) | 3 | Two window rows rise above the black shop sign to dark projecting eaves. Pale worn plaster and red brick infill on the projecting corner bay. Edge 2 faces southeast onto Dibrës. Edge 1 is the short northeast return across the side street from Optik-A. The taller yellow building to the southwest is separate. | [2026-02-15 (1)](https://panoramax.xyz/#pic=7dcea620-265e-49d2-9a79-84b0b4416346) · [2026-02-15 (2)](https://panoramax.xyz/#pic=ccaec0fc-3e09-4267-bea1-146de6613e97) |
| [Farmaci Livida on Rruga Bardhyl](https://www.openstreetmap.org/way/725969177) | 5 | Four rows of open balconies over the shops beneath a dark roof edge. Pale walls divided into a dark rectangular grid, with broad light grey balcony fronts and narrow inset detailing. Edge 3 faces east-southeast onto Bardhyl. | [2026-02-18 (1)](https://panoramax.xyz/#pic=66818faf-8312-4abe-a28f-fc5c420fd516) · [2026-02-25 (2)](https://panoramax.xyz/#pic=69511eff-8983-4dfd-8a5a-628f0e3ea0c8) |
| [Brick apartments at the One corner on Rruga Arkitekt Kasemi](https://www.openstreetmap.org/way/725983913) | 5 | Four upper rows above shops. Pale tan brick, a mix of enclosed and open box balconies, white shutters and projecting awnings. Edge 8 is the long west-southwest street frontage and edge 0 continues the frontage to the north corner. The north end is distinguished by the purple One shop band. Opposite views along the street establish the block between the junction and the taxi stand. | [2026-02-18 (1)](https://panoramax.xyz/#pic=95e93791-0ff2-44fe-b127-dc09425c9a60) · [2026-02-15 (2)](https://panoramax.xyz/#pic=c8d7aec4-98e1-4705-8c72-776a4d86210a) |
| [Farmaci Bora on Rruga Ali Demi](https://www.openstreetmap.org/way/726180756) | 5 | Ground-floor shops and four upper rows visible at the west end under shallow eaves. Taupe walls with shallow projecting bays, white shutters, wall-mounted air conditioners and short flights of entrance steps. Edge 2 faces south onto Ali Demi. | [2026-02-13 (1)](https://panoramax.xyz/#pic=1500873c-2673-4735-8296-4dc5d4a1c927) · [2026-03-04 (2)](https://panoramax.xyz/#pic=f1314881-7203-4031-90c4-331ae69582c5) · [2026-02-18 (3)](https://panoramax.xyz/#pic=2f2dd8e9-f7c3-4adc-b256-ad398991108d) |

## East Tirana and the Fresku approaches, 15 December 2026

The preceding review at `f6d9bcc` had 34,064 unique building IDs including [three additional footprints](tirana-apartment-way-review.md). [Five other buildings](tirana-occupied-levels.md) use minimum heights from mapped interior levels.

The three apartment outlines below still lack height and floor tags in the 12 December Geofabrik Albania extract. Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. We matched each corner to an existing game shop, counted the tiers up to the roof edge and checked another view. Heights include the street storey at the shared game scale. These estimates describe the visible front, with one height per footprint. They do not establish hidden roof setbacks, exact paint colours or the current state of the street.

| OSM footprint | Game height | Front and edge indices | Panoramax, IrdiIs |
| --- | --- | --- | --- |
| [Rossmann corner, Ali Demi, v3](https://www.openstreetmap.org/way/1188700754/history/3) | 3.2 → 25.6 m | Seven rows above retail. Stacked balconies on edge 0, grey end wall and dark blinds on 1. | [4 March](https://panoramax.xyz/#pic=e04dba62-b5e2-4dc0-b7c9-15b33aaf0b24) and [21 March 2026](https://panoramax.xyz/#pic=421dd12f-c8ca-4b3b-8487-66e00ab79d5c) |
| [Alna, Sotir Caci, v2](https://www.openstreetmap.org/way/725980211/history/2) | 3.2 → 25.6 m | Seven rows above the café. Pale projection and glazed bays on 2 and 5, recessed centre on 4. | [20 February 2026, roofline](https://panoramax.xyz/#pic=9a21429f-4af2-45df-aec0-b90e4f9a1b9d) and [entrance](https://panoramax.xyz/#pic=431426eb-c0d8-498e-bb60-26c8052306b8) |
| [Emili corner, v7](https://www.openstreetmap.org/way/443666780/history/7) | 3.2 → 22.4 m | Six balcony tiers above the entrance, excluding the parapet. Cream fronts, red rail detail and covered balconies continue around edges 4 and 5. Balcony curvature is simplified on the existing polygon. | [20 February 2026, front](https://panoramax.xyz/#pic=8f2b5f34-f651-4474-94b5-fad471dbe973) and [approach](https://panoramax.xyz/#pic=c8d69de9-f559-4c58-8ad1-d5038dbb2a96) |

The [Petro Nini Luarasi block](https://www.openstreetmap.org/way/1210708943) already has its five-storey correction when the map loads. The [4 March 2026 view over Ozone](https://panoramax.xyz/#pic=533a67f9-d905-46b6-9d9b-66b1bfb664b6) and [approach](https://panoramax.xyz/#pic=da3c89c2-3dbe-4c04-ac4e-a7fdbc41ecfb) show a tall glazed stair between the white reveals, ochre plaster and a grey section to the east. The existing aged housing layer now draws this on the street side only. The shorter grey frontage shares the game outline and its simplified roofline. All references above were used for orientation. No photograph, new business sign or third-party texture is packaged.

### Visual checks

Use the high quality preset and a 900 × 540 viewport. In the local CityRenderer review harness the sky is clear at 14:48. The middle coordinate in each triple is the vertical offset from ground at the target.

| Location | Camera | Target | Vertical field of view |
| --- | --- | --- | --- |
| Petro Nini Luarasi | 1041, 2.3, 193 | 1033, 7.75, 161 | 46° |
| Ali Visha | 1513, 58, 464 | 1549, 10, 518 | 53° |
| Emili | 3468, 2, −2242 | 3516, 10, −2264 | 43° |
| Rossmann | 1590, 3, −237 | 1576, 11, −181 | 40° |
| Alna | 3094, 2, −2122 | 3073, 11, −2073 | 43° |
| Petro Nini Luarasi, raised | 1037, 20, 206 | 1028, 7.2, 158 | 41° |

Check the browser console as well as the images. The base build 9e8c8bf produced a fragment compilation failure for both apartment pane materials when the shared night lighting hook attempted to call a missing GLSL function. Both paths now import the same definition as the distant facade.


## Muhamet Gjollesha, Don Bosko and Fresku, 15 December 2026

The two Streets worlds and Racing each load 34,076 distinct IDs after adding
[12 roof-confirmed footprints](tirana-compact-roof-review.md). Eight older
footprints previously used 3.2 m despite visible upper levels. Four use
[additional indoor evidence](tirana-occupied-levels.md) and four use the
photographs below. Heights in metres follow the 3.2 m convention. The visible
window pattern, shades, colours and offsets are visual estimates.

| OSM way and site | Height in game | Panoramax by IrdiIs | Visible evidence used |
| --- | ---: | --- | --- |
| [462428113 v6](https://www.openstreetmap.org/way/462428113/history/6), Mulliri | 16 m | [24 February 2026](https://panoramax.xyz/#pic=5246208d-75ca-4122-982d-91b6bf97ea97) and [approach](https://panoramax.xyz/#pic=ec10bc0e-176c-494b-a375-c7733ca3a20f) | Shop and four upper rows. Both exposed fronts show stacked balconies with enclosed and open sections. |
| [462428112 v6](https://www.openstreetmap.org/way/462428112/history/6), Sophie | 16 m | [24 February 2026](https://panoramax.xyz/#pic=5246208d-75ca-4122-982d-91b6bf97ea97) | Four upper levels along the long frontage with canopies. Leave the blind return free of upper windows and omit the temporary advertisement. |
| [1264125166 v1](https://www.openstreetmap.org/way/1264125166/history/1), Bosco Restaurant | 6.4 m | [17 February 2026](https://panoramax.xyz/#pic=91079d6c-68ac-48bc-a504-1bd36a4efa3a) | Low wings flanking a narrower glazed room with three dark window grids, the left grid narrower. Both render paths use the same foundation and setbacks. World queries retain one bounding height over the original footprint. |
| [443666789 v7](https://www.openstreetmap.org/way/443666789/history/7), Big Market on Muhamed Deliu | 19.2 m | [20 February 2026](https://panoramax.xyz/#pic=c46be08c-59b2-48c7-acfc-510bc53c20be) | Store, tall glazed level, striped balcony level, pale row, blue band, upper window row. Exclude the narrow roof trim. |

The 12 December Geofabrik extract matches the first three retained rings to
the centimetre. On Muhamed Deliu the same mapped operator and street remain
but the later twelve-point way extends up to 13.5 m beyond the retained
four-point ring. The review keeps the game's existing corners so the shops,
road and adjoining buildings stay aligned. Recheck the extension separately
against adjacent map geometry before adopting it. The visual trim is tied to
the exact retained coordinates. A changed ring or a new height or levels tag
invalidates the estimate.

For repeatable comparisons with `f6d9bcc`, use the high preset, clear sky at
14:48 and a 900 × 540 viewport. Coordinates are relative to the target's
ground elevation.

| View | Camera | Target | Vertical field of view |
| --- | --- | --- | ---: |
| Muhamet Gjollesha | −1363, 2.3, −59 | −1333, 7.45, −27 | 46° |
| Don Bosko | −1238, 2.4, −1041 | −1191, 4, −1052 | 29° |
| Muhamed Deliu | 3360, 2.8, −2191 | 3386, 9, −2232 | 43° |
| Sadik Hoxha | 2502, 45, 711 | 2532, 5, 734 | 50° |
| Gjollesha, second angle | −1362, 6, 1 | −1332, 8, −17 | 48° |

## Petro Nini Luarasi near Administrative Unit 2

The [apartment building on way 651919188 v6](https://www.openstreetmap.org/way/651919188/history/6)
stands between Vath Koreshi and the unnamed eastern access road
[467502294](https://www.openstreetmap.org/way/467502294). Its eleven corners
match the 12 December 2026 Geofabrik extract to the centimetre. The
[corner shops on way 728217060 v5](https://www.openstreetmap.org/way/728217060/history/5)
occupy their own low footprint. The two outlines share a 7.31 m wall.

[Approach](https://panoramax.xyz/#pic=3ff489fe-443e-49b6-8116-dfafb6aff421),
[front](https://panoramax.xyz/#pic=30de61ee-ee34-430f-9e1a-5de2ac38d037)
and [turn](https://panoramax.xyz/#pic=7a152c12-5a12-43ee-8046-8e23ff994d8d)
views show a light glazed enclosure, two shades and a dark glazed upper bay
above ground level. The roof line leaves the frame, so five storeys is the
visible minimum. The 16 m visual model uses the common 3.2 m estimate per
tier. Its north face has a stack of enclosed bays, blind masonry to the
sides and narrow pale bands. The model leaves the shopfronts, municipal
office and road geometry intact.

At the Zonja Çurre turn, the eight vertices of
[way 1210708942 v2](https://www.openstreetmap.org/way/1210708942/history/2)
also match the December extract. Both the [approach](https://panoramax.xyz/#pic=52ec0b9f-04d4-4253-a032-4de57f5c344d)
and [closer view](https://panoramax.xyz/#pic=15fcfbcb-b901-4790-b904-3d850c36f57f)
from 27 February 2026 show the same end wall to the right of the pale
shop block. Its ground windows and five upper rows around the corner
correspond to the barred, shaded, glazed, open and shaded bays on the end
wall. The visual estimate is 19.2 m. Only that end wall receives the
offset balcony treatment. The pale building to its left retains its
earlier height.

Isolated 900 × 540 WebGL checks use the same daylight and camera before and
after each correction. Heights below are relative to the building base.

| View | Camera | Target | Vertical field of view |
| --- | --- | --- | ---: |
| Off Vath Koreshi | 881.8, 2.7, 223.3 | 872, 7.9, 240 | 50° |
| Zonja Çurre | 1100, 2.7, 157.5 | 1055, 9.4, 140 | 31° |

Photographs by IrdiIs on Panoramax, 27 February and 4 March 2026,
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
The game contains no copies of these photos. Map data © OpenStreetMap
contributors, ODbL.
