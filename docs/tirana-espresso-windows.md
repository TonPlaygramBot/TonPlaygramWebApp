# Tirana café windows

The full StreetLifeLayer shared by Tirana 27 and Racing now dresses food and drink windows. The two overlays for labels and extra trade detail do not mount the furniture a second time.

## Pavement clearance

Earlier versions added two pavement stools for each admitted serving window. A food shop point alone gives no evidence for outdoor seating. The coffee and pastry displays now use wall brackets, with the lower furniture and stools removed. Mapped [terrace seating](tirana-terraces.md) has its own source and clearance checks.

The default scene has 86 espresso and 16 pastry displays before race exclusions. Furniture, plants, tableware and fabric are original game art. Store names and positions come from the existing [OpenStreetMap contributor data](https://www.openstreetmap.org/copyright), ODbL 1.0. The game adds no new business identities or opening hours.

A counter sits under the left display, leaving the right-hand entrance clear. Sites with shallow mounts, special exterior treatments or mapped terrace layouts retain their existing footprint. The selection checks the counter footprint against buildings, carriageways, mapped paths, nearby trees, transit stops, terraces and the active race ribbon. An additional check keeps the assembly outside the inner 1.20 m of pavement next to the kerb. The ledges are scenery and leave the base map and collision meshes unchanged.

Eight nearby counters share two geometry batches and one animated steam batch. Battery mode allows three counters and omits steam. Reduced motion also omits steam. Copper lamps share the business light material schedule. The layer does not allocate point lights or external textures.

Run `npm run test:navigation --prefix webapp -- coffeeCounters.navigation` for the placement, geometry, draw budgets, twenty track ribbons and teardown checks.
