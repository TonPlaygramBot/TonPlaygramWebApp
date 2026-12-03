# Source-backed shopfronts near main roads and junctions
The shared Tirana street renderer adds 572 shallow physical shopfronts on
visible sides of mapped buildings: 302 have a source name or label and 270
remain unlettered. There are 81 independently identified junction-front
positions, on 134 named street approaches and in 112 separate 500 m map cells.
Examples from the source include Rruga e Dibrës, Myslym Shyri, Don Bosko and
Bulevardi Bajram Curri. These source locations are not a list of currently
trading stores, an architectural survey, or a claim of exact door positions.

The importer checks the existing pinned ODbL OSM archive and requires a
unique mapped host, a clear face toward a major street or an adjoining
street at its junction, checked street and verge clearance, no overlapping
intervening structure, and no nearby existing named or authored facade.
Explicit below-ground, interior, and private POIs are withheld. Unnamed
POIs must still have a retail/food use in the source; existing residential
houses, civic landmarks, roofs and occupied bays are excluded. New models
use editable original geometry and sourced names as plain type, without a
copied logo, Street View texture or guessed business name. Road geometry,
gameplay, and collision are unchanged. Landscape markers are unchanged.

The 73 KB compact registry adds no runtime asset request. A separate
nearby allowance of 12 desktop/high-quality or 4 battery fronts reuses the
existing instanced mesh and sign atlas, preserving the existing shop
budget. Race track clearance still applies. Existing owners stay intact;
the generic fictional storefront layer yields to the source-backed variant
on the same building. Both games use this shared renderer.

Reproduce from the repo root:
```
node webapp/scripts/build-tirana-arterial-frontages.mjs
node --test test/tiranaArterialFrontages.test.mjs test/tiranaRegionalMarketFrontages.test.mjs
```
Retain OpenStreetMap attribution (ODbL 1.0). Coordinates and host placement
are rendered approximations, not photo-verified exteriors.
