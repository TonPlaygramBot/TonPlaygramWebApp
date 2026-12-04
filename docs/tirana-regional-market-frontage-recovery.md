# Regional market storefront recovery

The regional map already carried 374 labels in the supermarket, convenience,
greengrocer and marketplace categories. The regional 3D-kit selection filters
these categories out. As a result, many had a business label but no dedicated
storefront geometry. This is not a count of newly discovered shops.

This pass recovers up to 281 shallow storefronts across 106 500 m grid cells:
221 supermarkets, 52 convenience stores, and 8 greengrocers. It uses only
existing named ODbL OpenStreetMap records and their mapped hosts. It requires
a road-facing wall of usable length, skips protected and conflicting properties,
keeps one recovered site per building, and leaves marketplaces out. Places
whose street frontage is unclear keep their old presentation. The authored
Todi SPAR still owns the presentation where its reviewed entrance mounts.
Both games keep existing track exclusion.

The frontage is original generic geometry with the stored name in text. It is
not a photo, logo reproduction, confirmation of current occupancy, or playable
entrance. No collision, roof, opening or terrain data changes. The prebaked
allowlist comes to less than 8 KB uncompressed and the labels layer can use one
existing box batch without extra asset requests. Reproduce via
`node webapp/scripts/build-tirana-regional-market-frontages.mjs` from the repo
root. Retain existing OpenStreetMap attribution.

## Billboards: evidence and limits

The retained OSM map API receipt covers 19.752–19.878 E, 41.285–41.375 N,
acquired 12 September 2026. That archived import retained source tags and has
zero `advertising` tags in its 580,579 elements. This is not a count of present
OSM coverage or physical signage. A read-only live Overpass query did not
return usable result data; no zero-current-coverage assumption was made.

[BNI LED Screens](https://bni.al/) publishes site references and operator photos
for Air Albania, Bulevardi i Ri, Diga e Liqenit, 9 Katëshet, Kupola, 15 Katëshi,
Sheshi Skënderbej, UFO / Zogu i Parë, Taiwan / Parku Rinia and central Rruga e
Durrësit. [CityScreens Albania](https://www.cityscreens.al/) advertises 33
locations via its own map. [RING](https://ring.al/ledwall/) advertises its LED
wall. These are leads, not a deduplicated or dated site survey. This pass
neither adds any new billboard geometry nor changes existing boards: precise
side, support, local placement, and current visibility must be confirmed before
mounting. No source imagery was copied.

## Separate tenants on one mapped block

Keep the original shared renderer, road-facing edge, reserved-tenant,
carriageway, and neighbouring-footprint checks. Replace the one-business-per-host
gate with distinct normalized tenant names and at least 0.70 m between separate
shopfront spans. The retained ODbL source now supports 294 mounts in 107 cells,
up from 281 mounts in 106 cells, with no previous mounts removed. The additions
are 11 supermarkets and two convenience shops. Occupancy and exact facade
appearance have not been re-surveyed. These are original, shallow models at
already mapped business locations, not new business discoveries or new buildings.

The generic above/below-ground exclusion is unchanged. July 2026 Google Street
View at no. 71 Petro Nini Luarasi shows upper entrances reached by individual
stairs and recessed lower services; the existing local quarter renderer already
has special multilevel mounts opposite Big Market, documented separately. Do
not copy panorama imagery, derive geometry from the screenshot, or infer that
the 13 regional additions are those Petro Nini businesses.
