# Tirana's two separate lakes

Both were already present in the runtime's typed OSM `waterAreas`, including as water restrictions in gameplay, but neither world renderer drew those polygon records. The new shared visual layer renders the two existing records only: Liqeni Artificial i Tiranës at Parku i Madh ([way/249196321](https://www.openstreetmap.org/way/249196321)) and Liqeni i Thatë ([way/466431832](https://www.openstreetmap.org/way/466431832)). It does not extrapolate inundation to a basin, connect lakes, or modify a road, race route, or collision. The visual y offset follows the established city-rendering convention, not a vertically measured water line.

- **Liqeni Artificial:** [Bashkia Tiranë's Grand Park page](https://tirana.al/pikat-e-interesit/atraksione-ne-tirane/parku-i-madh-i-liqenit-te-tiranes), its [mobility guide with existing paths](https://tirana.al/uploads/2021/10/20211025140316_strolling-tirana-guide_albanian-translation_edited.pdf), and [state audit photography](https://klsh.org.al/wp-content/uploads/2026/01/Buletini-vjetor-anglisht.pdf) show the park's public shoreline and subdued olive-green water. Existing mapped paths remain on the land; no uniform edge promenade was assumed.
- **Liqeni i Thatë:** [the municipality](https://tirana.al/pikat-e-interesit/rrethinat-e-tiranes/liqeni-i-thate) records a separate approximately 6 ha lake. The [AADF February 2024 field study, pages 4–5](https://www.aadf.org/wp-content/uploads/2025/01/H__240212_Liqeni_i_Thate_Technical_Report_V1-1.pdf) documents a lake beside the dam and gives its distinct footprint south of the highway. It is rendered only within the existing mapped water outline, not as a new permanent extent or surveyed current level. No studied or proposed pedestrian link is introduced.

Each lake receives one low-cost mesh with wind-driven ripples and a bank-relative shallow color field derived locally from its exact outline. The tints are original art direction, not satellite estimates of depth or turbidity. No third-party photo, texture, or reference image is included. Geographic evidence © OpenStreetMap contributors (ODbL).

## Piers, wetlands and the smaller lake

The December 12, 2026 Albania extract from [Geofabrik](https://download.geofabrik.de/europe/albania.html) supplies these six additional outline records. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Coordinates use the same local projection as the city. The three-dimensional finishes are original artistic estimates. Their colours, water reflections, rail spacings and plant densities have not been verified on site.

| Area | Source way | New detail |
| --- | --- | --- |
| Moli Henry Dunant | [668630372](https://www.openstreetmap.org/way/668630372) | Timber deck with posts and steel rails on three sides |
| Northern platforms | [477566386](https://www.openstreetmap.org/way/477566386), [477566387](https://www.openstreetmap.org/way/477566387) | Two separate decks with capped posts, offset from shore as mapped |
| Western wetland | [473807161](https://www.openstreetmap.org/way/473807161) | 115 groups of rushes |
| Seasonal wetland | [473807162](https://www.openstreetmap.org/way/473807162) | 221 shorter, more widely spaced groups |
| Eastern wetland | [1445972982](https://www.openstreetmap.org/way/1445972982) | 98 groups of rushes |
| Liqeni i Thatë | [466431832](https://www.openstreetmap.org/way/466431832) | 402 clusters of shoreline stones inferred from the existing outline |

The lake layer shares its water surface and time with the existing renderer. Reeds stay within both the lake and the wetland. The offline fit checks island holes, road margins, other clumps and pier clearances. The renderer skips placements inside a race ribbon. Existing shoreline movement limits, lake elevations and physics are unchanged. Platforms are scenery and do not open a walking route over water.

The deck geometry is created on approach. Each visible deck uses one draw. Each lake has at most one additional instanced draw for shore vegetation or stones, with 64 nearby groups within 82 m or 20 within 38 m on battery. The latter also disables plant sway. Moving back into view reuses existing geometry.

To reproduce from the repository root, install Python 3.11 or later with pyosmium for the source comparison. Use the archived file whose SHA-256 is checked in the extractor. Only the generated outlines and fitted positions are needed at runtime.

```sh
python3 webapp/scripts/extract-lake-sites.py /path/to/albania.osm.pbf --check
node webapp/scripts/fit-lake-margins.mjs
node --test --test-isolation=none test/tiranaLakeMargins.test.mjs test/tiranaMappedLakes.test.mjs test/tiranaLakeSource.test.mjs
npm run test:navigation --prefix webapp -- LakeEdges --maxWorkers=1 --minWorkers=1
```
