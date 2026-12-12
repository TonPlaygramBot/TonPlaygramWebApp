# Tirana 27 and Tirana Racing Streets

The routes `/games/tiranastreets` and `/games/kartroyale` both load
`WorldEnhancements`. The shared city owns the shopfronts. Race geometry,
vehicle and pedestrian collision, business identities, building footprints,
missions, save keys and lobby routes stay in their existing systems.

## Looking around

* **Mulliri** at map node 6882349785 shows the café glass, trim and terrace.
  Walk past the windows at an angle to see the depth change across the panes.
* **Artigiano** at map node 4603880878 and **Oda** at node 11081948889
  exercise the restaurant openings. Revisit in the evening to see the lights.
* **Racing** uses the same scenery on Tirana tracks. Night Boulevard
  also lights the regional shop windows, projecting signs and raised logos.
  Track clearance can suppress scenery that would enter the race corridor.
* The 24 authored roadside boards rotate between illustrations of Kulla e
  Sahatit, Liqeni Artificial, Piramida and Mali i Dajtit. The four existing
  facade panels use individually composed designs and mounting hardware.

## Rendering and ownership

`shopWindows.mjs` selects a room by mapped business type and stable ID. It
skips estimated neighbours, unhosted sites, custom facades, dedicated
entrances and unknown types. The shop type never substitutes a business
name. The images are artistic interpretations. There are no walkable rooms.
The existing apartment wall batches reserve each mapped shop opening so
sills and air conditioners stay clear of the window and its sign.

`ShopWindowLayer` renders one opening across the existing panes using
view-dependent projection. It shares a lazily loaded, reference-counted
WebP atlas across the main and neighbourhood layers. Meshes use the existing
world transforms, including the scale of the streamed shop kits. Failed or
pending loads leave the original glass in place. The main layer has a limit
of 96 panes and the regional layer 48, within 78 map units. Battery mode
limits each to 30 within 42 units. A shop needs space for all its panes.
Door handles and awning trim use spare capacity after primary geometry.

`OutdoorCafeLayer` keeps the terrace GLB for distance and switches up to four
nearby sets to detailed seating, cups, planters and two-colour umbrellas.
Battery mode limits close sets to two. The generic placement pass finds
24 clear bays on the full city. Two former positions overlap mapped footpaths
and have no clear alternative. Their businesses remain. Dedicated venues
keep their own scenery. All 20 track ribbons are checked in the clearance test.

`upperFacade.ts` varies window treatments by district and apartment, with the
same seed for the near geometry and distant wall projection. It uses the
existing lighting and geometry batches. The poster artwork is drawn in a
reserved strip of the existing sign atlas with a 4096-pixel ceiling.

## Reproduction

```sh
node --test test/tiranaShopWindows.test.mjs test/tiranaOutdoorCafeClearance.test.mjs test/tiranaRegionalMarketFrontages.test.mjs
npm run test:navigation --prefix webapp -- ShopWindowLayer billboardArtwork OutdoorCafeLayer retailNight artistiTerrace InstitutionLayer HousingShopfronts
(cd webapp && ./node_modules/.bin/vitest run src/games/tirana-neighbourhood/upperFacade.test.ts)
```

Credit for the texture and original artwork is recorded in
`webapp/public/assets/tirana-streets/ATTRIBUTION.md`.
