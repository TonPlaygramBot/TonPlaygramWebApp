# Tirana Streets living-city and weapon-store architecture

## Audit and integration

The upgrade extends the existing OpenStreetMap-derived `WORLD` road/footway graph, deterministic `engine.mjs` simulation, pooled `CityRenderer` actors, `LivingVisuals`, street-detail GLB, regional shopfront layer, and environment enhancement layers. It does not replace the Tirana map, missions, career, combat, driving, flight, room snapshots, or portrait controls.

## Existing living city

Pedestrians are generated on mapped `walk` segments and park polygons. The current cast includes ordinary citizens, children, cyclists, dog walkers, café guests, police, soldiers, gangs, and the Arben shopkeeper. Nearby characters use the shipped Adobe/Mixamo human GLB and animation clips; palette/accessory variation is applied by `LivingVisuals`. Simulation is deterministic for network snapshots. Rendering sorts by player distance, caps animated actors, culls distant actors, throttles far animation, reuses loaded geometry, and retires pooled clones.

Civilian, taxi, sedan, sports sedan, city-car, motorbike, police and military-SUV assets are reused from the existing Tirana asset registry. Traffic follows the OSM road graph, selects connected nodes at junctions, maintains headway, reacts to shared traffic-signal phases, and is culled beyond the selected quality radius. Emergency service variants share that simulation rather than duplicating it.

## Environment

The integrated enhancement stack supplies PBR asphalt/pavement/grass materials, modeled curbs, crossing and lane recipes, synchronized traffic lights, correctly oriented road signs, street lights, benches, bins, bollards, planters, bus stops and bicycle racks. Repeated props and vegetation use merged or instanced geometry. Shopfront/café recipes add awnings, shutters, fictional signs, terraces, tables, seats and aligned social groups.

Vegetation zones are based on the existing OSM-derived geography. Both Lana banks form a continuous green corridor; Grand Park/Artificial Lake uses denser trees, shrubs and grass; Dajti uses progressively cheaper forest layers; street trees use road-edge offsets and building/road exclusion tests. Ground materials distinguish urban lawn, park, riverside and mountain cover.

## Original walk-in weapon store

`WeaponStoreInterior` places an original open-front TonPlaygram shop at the existing Arben interaction point. It contains a floor, three walls, counter, display wall, shelves, seven physical displays, shopkeeper position and local lighting. The open threshold keeps the existing player controller and city scene active. The Arsenal overlay is portrait-safe and can only purchase while the player is on foot, alive, nearby and not wanted.

## Career wallet

The active November Career client and Express import the shared offer list in
`careerProducts.mjs`. It contains 23 account unlocks from the existing catalog
(including its free entry) and 43 single-use refills. The provisional price of
one full refill in TPG is the existing single-pack price, with no exchange
between TPG and street cash. Check this pricing decision before release.

The shop reads `GET /api/store/tirana-streets/inventory` when opened. Only the
verified Telegram or Google identity with the selected account can check out.
The in-game shop requires proximity and normal shopping conditions. These
are local gameplay rules. The server enforces identity, catalog, price,
wallet and ownership independently.

1. Selecting an offer opens a confirmation showing the price and resulting
   wallet balance. A cancellation sends no debit. The local street-cash
   buttons continue to use the existing save.
2. `POST /api/store/tirana-streets/checkout` checks the expected price,
   selected account, item and unique order key. One conditional MongoDB
   update debits the balance, records the ledger receipt and stores the
   unlock or pending refill. An ambiguous client retry reuses its key.
   Another concurrent wallet change returns a conflict for refresh.
3. Permanent unlocks return on a signed inventory read. The Career runtime
   isolates accounts on this device. The first selected profile can inherit
   the previous guest save once. The original guest save remains available.
4. A refill requires Free Roam, an owned item, space for the full pack and
   writable local storage. Only one refill can be pending per account.
   The client saves the receipt and inventory in the same checkpoint before
   calling `POST /api/store/tirana-streets/received`. A storage error leaves
   the paid pack available. An interrupted acknowledgement can be retried
   on the same save without adding the same quantity twice.
5. Free Roam progress and collected refills remain local. Clearing local
   storage removes them. Simultaneous use of the same offline save on
   separate devices has no cross-device inventory synchronization. Do not
   treat local quantities as transferable or redeemable assets.

For release QA run the Career tests with a disposable MongoDB instance and
check sign-in, cancellation, restored unlocks, storage errors, and retries
after disconnecting on a physical phone. Keep staging separate from live
wallets. The local purchase suite uses a test identity verifier and the real
Mongoose schema and database writes.

## Quality and performance configuration

The existing `auto`, `high`, and `battery` tiers control DPR, shadows, pedestrian caps, vegetation counts and render radii. Battery mode also disables the store point light. Low/battery retains nearby citizens, traffic and dressing rather than emptying the city. Population, simulation and visual work remain bounded by distance, actor pools, instancing/merging, shared textures/geometries, frustum culling and lazy GLB loading.

## Assets and attribution

No new third-party binary assets were introduced. The store is original runtime Three.js geometry. Existing human/weapon GLBs retain their Adobe Mixamo and Quaternius attribution; existing vehicles retain Kenney/Quaternius attribution; street kit and ambientCG surface licenses remain documented under `webapp/public/assets/tirana-streets/ATTRIBUTION.md`, `living/ATTRIBUTION.md`, and `materials/sources.json`. Geographic placement remains © OpenStreetMap contributors under ODbL 1.0.

## Known limitations

The store uses an open-front seamless interior rather than door animation. Display meshes are deliberately low-cost silhouettes while thumbnails and held weapons use the shipped GLBs.
