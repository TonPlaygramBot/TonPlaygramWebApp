# Tirana café windows

The full StreetLifeLayer shared by Tirana 27 and Racing now dresses food and drink windows. The two overlays for labels and extra trade detail do not mount the furniture a second time.

| Reference map | Count |
| --- | ---: |
| Food and drink windows with a textile valance | 366 |
| Espresso and bistro ledges | 88 |
| Pastry ledges | 14 |
| Named streets with at least one ledge | 23 |

These are counts from the retained source snapshot before any track exclusions. Furniture, plants, tableware and fabric are original game art. Store names and positions come from the existing [OpenStreetMap contributor data](https://www.openstreetmap.org/copyright), ODbL 1.0. The game adds no new business identities or opening hours. The seating is a visual interpretation of unused map space.

A counter sits under the left display, leaving the right-hand entrance clear. Sites with shallow mounts, special exterior treatments or mapped terrace layouts retain their existing footprint. The selection checks the counter footprint against buildings, carriageways, mapped paths, nearby trees, transit stops, terraces and the active race ribbon. A second clearance check reserves space in front of the stools. The ledges are scenery and leave the base map and collision meshes unchanged.

Eight nearby counters share two geometry batches and one animated steam batch. Battery mode allows three counters and omits steam. Reduced motion also omits steam. Copper lamps share the business light material schedule. The layer does not allocate point lights or external textures.

Run `npm run test:navigation --prefix webapp -- coffeeCounters.navigation` for the placement, geometry, draw budgets, twenty track ribbons and teardown checks.
