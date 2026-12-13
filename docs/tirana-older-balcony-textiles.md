# Older apartment balconies in Tirana 27 and Racing

Both games use the [same apartment models](tirana-aged-housing-and-entrances.md) on existing [OpenStreetMap footprints](https://www.openstreetmap.org/copyright). The clotheslines, striped sun awnings and patterned throws fit the older blocks’ handrails and concrete slabs. All three designs are original procedural art. They illustrate residential activity and make no claim about individual apartments.

The current upper-floor placement rules select **5,854 balconies on 534 buildings** before distance culling. The inventory comes from the loop in `HousingTextiles.navigation.test.ts`. Of 11,107 eligible open balcony bays, 2,123 have a drying rack, 1,906 have a throw over the handrail, 1,825 have an awning and 5,253 keep the bare railing. Glass enclosures and retail tiers stay clear. The generator favours sunnier walls for awnings and skips those under an existing concrete canopy.

Each choice is stable across visits and between games. The textile panels share the building's metalwork draw, with separate roughness and reflectance for fabric. The mounting points stay still while the loose hems move slightly. Battery mode and reduced motion stop the movement. Each decorated balcony adds 40 to 60 triangles and no textures, lights or draw calls. The existing distance, cache and disposal rules still apply.

## Review

Check the upper floors of building `356918575` on Rruga e Durrësit and `361451884` near Rruga Alqi Boshnjaku. Compare the same view between the regular and battery profiles. The nearest windows, handrails and air conditioners should retain their positions.

Run `npm run test:navigation --prefix webapp -- HousingTextiles HousingBalconies HousingEntrances HousingShopfronts --maxWorkers=1` and `node --test test/tiranaAgedHousing.test.mjs`.
