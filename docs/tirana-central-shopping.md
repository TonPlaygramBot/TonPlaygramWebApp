# Central Tirana shopfronts and public transport

Tirana 27 and Racing both use the shared `StreetLifeLayer`. This pass uses
the existing shop, doorway and stop positions in `streetLifeData.mjs`,
`additionalCommercialFrontages.mjs` and `boulevardBusinesses.mjs`.
The original OpenStreetMap contributor credits and ODbL provenance remain
with those registries. The colours, joinery, bus pictogram and displays
are original interpretations. The later [courtyard and promenade update](tirana-elbasan-bays.md)
details the dated imagery and the remaining unverified shop designs.

| Existing mapped street or area | Shop bays | Close details |
| --- | ---: | --- |
| Rruga Xhorxh W. Bush | 8 | Bronze trim and small panes above displays |
| Shëtitorja Murat Toptani, Abdi Toptani and 28 Nëntori | 8 | Deep green surrounds and divided upper glazing |
| Kalaja e Tiranës | 5 | Timber lintels, louvres and pale piers |
| Rruga Luigj Gurakuqi | 17 | Green frames and striped canvas on existing food awnings |
| Rruga Papa Gjon Pali II | 10 | Sage joinery and divided upper panes |

At the junction of Dëshmorët e Kombit and Bajram Curri, the Laguna kiosk
uses its mapped ID `way/1111613943` to select two dessert-shop windows.
Its slats, case, lighting and service fittings leave the door clear. Other
Laguna locations retain their existing designs. The source of its position
is documented in [the boulevard frontage notes](tirana-pyramid-boulevard-frontage.md).

The 44 mapped bus stops use a shared pictogram. Only the 29 existing
shelters have a roof nameplate, mullions, safety strips and light strips.
They keep their original boarding areas, benches and stop names.

The 48 central bays share five finishes. Their close trim uses at most
14 additional boxes per bay in the existing spare-capacity pass, within
48 metres for 14 shops or 24 metres for five shops in battery mode.
Shelter lighting uses the existing awning material. The palette adds no
textures, lights, render passes, collision surfaces or route changes.
Existing race exclusions and shallow mounts still apply. Declared depth
of plaster and shutter planes now reflects thin finishes. Wash portals
have paired side drains so the driveway remains clear.

A component check sampled the existing spatial index at all 93 updated
locations against 1,338 storefronts and 44 bus stops. At the busiest
sample the generated shop and stop parts, including selected shop trim,
totalled 1,368 on the battery profile and 3,122 on the regular profile.
This counts parts in the isolated shop and stop batches before race
exclusion. It excludes other scenery, separate counters and GPU timings.

Run the focused checks from the project root.

```sh
node --test --test-isolation=none test/tiranaCentralShopping.test.mjs test/tiranaDistrictFrontages.test.mjs test/tiranaAdditionalCommercialFrontages.test.mjs test/tiranaRetailSurfaces.test.mjs test/tiranaShopWindows.test.mjs test/tiranaPyramidBoulevard.test.mjs test/tiranaFrasheriBoulevard.test.mjs
```
