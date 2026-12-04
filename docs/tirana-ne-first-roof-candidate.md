# North-east Tirana first scenery candidate

Base: 875a24c205100a20d238c63000080f0f661692f7. Scope x >= 700 m, z < 400 m, in existing game X/Z east/south metre frame with origin 41.3275°N, 19.8188°E. The zone is an assignment rectangle, not a municipal/district boundary.

## Source-backed Ali Demi roof

[OpenStreetMap way 729979417](https://www.openstreetmap.org/way/729979417) has a rectangular polygon and carries roof:shape=gabled in the pinned 12 September 2026 archive (dca70c5d585b90c6c042b033bb4bfb001da8b297d7767b2cd927bb1875611602). © OpenStreetMap contributors; derived footprint and tags under [ODbL 1.0](https://www.openstreetmap.org/copyright). Ridge direction and 2.38 m rise are original visual estimates, not surveyed values. The origin and bounds remain unchanged. The output has four upward roof triangles and two side gables; horizontal projected area is 205.1267 m², identical to the base footprint. The source footprint, wall height and gameplay data are not changed. The candidate is not mounted anywhere, changes no renderer, has no shared callers, adds no asset request, and has no production effect. Do not mount on an accessible roof before separate clearance, roof-height and visual checks. No ETS2/Google geometry, textures or imagery used. The other gabled zone row is a place of worship, intentionally excluded.

## Scope and repeatable next queue

Read-only classification of the exact shared NEIGHBOURHOOD record data (blob 43e8f175f2e6ef9e2ef05990fa3954f9cf817676): 21,589 road records by segment midpoint in 55 occupied 500 m cells, 386 named streets with at least one ground non-walk road record, 5,850 buildings by simple vertex-average centroid (5,523 at 3.2 m, not confirmed wrong), and 434 storefront records. These are source inventory counts, not edited or visually verified sites. 109 roofs have an explicit shape (107 flat, 2 gabled), 20 buildings have explicit wall material, 2 have explicit wall color and 445 have a levels tag.

Largest named at-grade corridor queues by record count: Unaza e Madhe (171), Mihal Grameno (169), Dibra (134), Dhimiter Mole (113), Xhanfize Keko (112), Njazi Meka (110), Ali Demi (109), Shefqet Kuka (108), Hamdi Ferhati (101), Myslym Keta (100). Segment counts are not corridor length. Use road records for assignment and dated, lawful site evidence before asserting specific visible matches; avoid decorative changes to sensitive civic/security sites.

Validate: `node --test webapp/src/games/tirana-east/neAliDemiRoof.test.mjs`. Current evidence is Node geometry-only test run against pinned data, not full game/WebGL/mobile.
