# Lana promenade and neighbourhood shopfronts

Tirana 27 and Racing load the same additional sites. The street-level details
use the existing game projection, building rings, water paths and night clock.
The geometry represents the game city. A source point supports the location
and identity of a feature. It cannot establish the current materials, design
or operating status of a shop.

## Coverage and ownership

* The [Lana channel](tirana-shared-lana-surface.md) supplies all 16 retained
  reaches. The new bank layer places 4,183 patches of low foliage along the
  mitered strips, between the concrete shoulder and top of the bank. It keeps
  the outlet mouths and bridge crossings clear. The central reaches also get
  789 tree sites, 134 benches and 127 lamp posts on the dry verges.
* Existing inventories keep their mapped trees, benches and lamps. No
  additional surveyed points survived all the spacing and clearance checks.
  The new verge sites and drainage outlets are estimates. An empty source
  field in the generated verge list records that distinction.
* An additional check against the actual strip triangles seats 107 existing
  tree trunks at the local slope height, with a small root overlap. Two more
  points fall inside the liner. The renderer skips those two visuals while
  retaining their source records. No tree coordinates in the registry move.
* The new shrubs, grass, seats, lamp housings and opal lenses share five
  instanced meshes. The local pools cap the foliage at 96 patches in normal
  quality and 46 in battery mode. Lenses follow the boulevard night value
  without new dynamic lights. Trees use the shared canopy renderer. Race
  ribbon filters, distance budgets and the camera reduce visible counts.
* The supplemental shop pass mounts 122 named businesses across 85 streets.
  It leaves the 572 original arterial sites in their own registry. Each
  record retains the source node, version, projected point, building ID and
  estimated wall placement. The pass requires one containing building,
  an outward-facing edge and a clear view of a public street. It skips
  landmarks, houses, existing owners and conflicts at the main entrance.
  Generic regional frontage generators yield these walls to the shop layer.
* [Window displays](tirana-shop-displays.md) are selected by mapped business
  type. Lighting changes with the existing shop material.
  Individual shop interiors, precise doors and opening hours remain unknown.
* Related work covers [the two gardens](tirana-square-gardens.md),
  [the statue, paving and fountain](tirana-street-life.md),
  [9-katëshet and Pazari i Ri](tirana-pazari-trade.md) and
  [bus stops and bicycle parking](tirana-northern-transit.md).

## Sources and reproduction

Geography © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
ODbL 1.0. The [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html)
used here has replication timestamp 2026-12-12T21:21:21Z and SHA-256
`93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.
The latest download can change daily. No new Street View imagery was reviewed
or embedded. The drawings and models in this pass are original.

From the repository root with Python 3, osmium and the local PBF, run

```sh
python3 webapp/scripts/extract-tirana-street-nodes.py /path/to/albania.osm.pbf > /tmp/tirana-points.json
node webapp/scripts/build-tirana-arterial-frontages.mjs --neighbourhood /tmp/tirana-points.json
node webapp/src/games/tirana-environment/compileLanaBanks.mjs /tmp/tirana-points.json
node --test test/tiranaDistrictShops.test.mjs test/tiranaLanaBanks.test.mjs
npm run test:navigation --prefix webapp -- LanaBanks NorthernTransitLayer ShopWindowLayer SquareGarden PazariMarket SkenderbejSquare
```

The compilers are offline tools. Neither the PBF nor its point extract is
needed by a client. Review counts, ownership, clearances and the scene after
any source refresh. For a quick visual check use the Ibrahim Rugova bridge,
Rruga Hoxha Tahsin at the Rossmann & Lala shop, the market hall and the path
from Parku Europa to the statue.
