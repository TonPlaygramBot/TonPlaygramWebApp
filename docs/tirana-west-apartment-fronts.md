# West Tirana apartment fronts

The shared aged housing layer now dresses the upper residential bays of 95 existing apartment shells along visible streets. The four style zones cover 193 wall edges. These counts describe the current source map before Racing exclusions and camera culling.

| Style zone | Buildings | Wall edges | Example host | Camera x, z | Look at x, y, z |
| --- | ---: | ---: | --- | --- | --- |
| 21 Dhjetori and Muhamet Gjollesha | 3 | 5 | 839895819 | −1204.9, 438.7 | −1217.3, 7.6, 442.7 |
| Kavaja | 20 | 43 | 415810112 | −726.1, −41.5 | −731.1, 7.6, −53.7 |
| Myslym Shyri | 27 | 69 | 405490645 | −262.4, 233.6 | −264.6, 6.4, 222.9 |
| Blloku | 45 | 76 | 256328743 | −347.0, 624.4 | −350.7, 6.3, 607.1 |

## Scope and references

The survey uses the existing OpenStreetMap footprints, road names and roof eligibility. © OpenStreetMap contributors, ODbL. Ages retain the original source-date or estimated-typology flag. The style zones, colours and individual flats' shutter positions are artistic choices. No new photographs, textures or facade measurements were introduced.

The district references already recorded for [Myslym Shyri's commercial corridor](https://tirana.al/pikat-e-interesit/shopping/dyqane-ne-rrmyslim-shyri) and [Blloku](https://akt.gov.al/en/attractions/BLOCK/) inform the mixed-use context. Existing mapped coatings, materials, special structures, reviewed fronts, landmarks, economy residences and ground-level shops take precedence. The survey checks a short outward line from each eligible wall to a named street against the other mapped buildings. Only the approved host ID, zone and edge indices ship with this layer.

## Rendering

The plaster pass adds faded vertical washes, course lines and weathering below the sills. A common enamel palette ties an apartment stack together. A stable per-flat variation chooses open, partly closed or closed louvres, roller blinds, drop shades or bare glass. Folded leaves sit on the free side opposite the existing air conditioner. Window boxes rest on the current sills. Balcony boxes need an open bay without textiles or a concrete canopy.

Hardware shares the existing steel batch. Louvres use filtered shading, avoiding individual geometry for the slats. Each host keeps the five existing material batches and adds at most 2,304 triangles. No new textures, clocks, collision shapes or shadow lights are allocated. The normal and battery limits remain 24 and 12 visible apartment shells, with one new model per streaming step. A blocked Racing wall receives no new finish or hardware.

To regenerate the checked-in table from the repository root, run

```sh
node --input-type=module -e "import {housingWestSource} from './webapp/src/games/tirana-city-source/housingWestSurvey.mjs';import {writeFileSync} from 'node:fs';writeFileSync('webapp/src/games/tirana-city-source/housingWestSites.ts',housingWestSource())"
```

Run `npm run test:navigation --prefix webapp -- --maxWorkers=1 --minWorkers=1 --no-isolate HousingWest HousingBalconies HousingTextiles HousingShopfronts` for the survey, geometry limits, shop and track exclusions, animated fabric and draw count.
