# Petro Nini Luarasi and Todi Shkurti, upper floors

Both street and racing views use `TabakeveQuarterLayer`. The update dresses 17 wall faces along Petro Nini Luarasi and 43 along Todi Shkurti. It preserves the 47 building footprints, road and collision data, and ground-floor shop ownership. It covers selected visible walls on both streets. It does not reconstruct every address in Tirana.

## Evidence and interpretation

- The retained [OpenStreetMap contributor data](https://www.openstreetmap.org/copyright) is under ODbL 1.0. `eastFronts.ts` identifies wall segments by way ID, level tag and midpoint in the existing city coordinates. Moved or retagged hosts drop out of the pass. Twenty enamel number plates use retained numeric house numbers and matching street tags.
- The market building on way 651919189 uses the existing 22.4 m visual height estimate in `OBSERVED_HEIGHTS`. The raw 3.2 m fallback is preserved in the source snapshot. Its former low trim across the market storefronts has been retired. The quarter detail cache also follows the existing 6.4 m Big London and 16 m apartment estimates. Dedicated façade renderers retain ownership of these walls. The stacked Byrektore fascia now leaves a 2 cm break below the upper office, matching the other pair of shops on this frontage.
- Window rows and bay spacing are shared with the underlying rendered homes. Balcony occupancy, enclosures, colours, doors, flower boxes, shutters, trim and plate mounting positions are original interpretations. No additional models or downloaded photographs are required.

## Rendering and checks

One instanced batch and one indexed plate atlas are allocated on approach. The nearest complete walls have priority. The budgets are 2,700 instances within 130 m in normal mode and 1,000 within 65 m in battery mode. Existing racing ribbon exclusions apply to the full wall segment. The quarter layer retains its existing update cadence.

Run `npm run test:navigation --prefix webapp -- EastBalconies` to check both world snapshots, fit of the upper floors, road clearance, market trim removal, the rendering budgets and disposal.
