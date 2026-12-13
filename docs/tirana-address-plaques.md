# Tirana entrance numbers

Tirana 27 and Racing share 17 new blue enamel house numbers on 13 streets through `FacadeCompletionLayer`. The numbers and street names come from the archived [OpenStreetMap](https://www.openstreetmap.org/copyright) building tags, © OpenStreetMap contributors, ODbL 1.0. The artwork, treatment and exact mounting points are original interpretations. These are in-game addresses, without a claim of current physical sign verification.

The neighbourhood archive contains 567 numbered footprints. Of those, 528 include a street name. This update covers a smaller group where the existing residential door faces a matching street with a clear approach between mapped buildings. It excludes the bespoke Petro Nini Luarasi and Todi Shkurti plates, shopfronts, special residential sites, conflicting courtyard entrances and ambiguous locations. Existing door placement, building geometry, navigation and collision data stay unchanged.

The renderer checks a pinned segment index against its archived ID, street name, ground level, door orientation and setback. A mismatch suppresses the sign. The runtime reads a single road record per candidate. The test checks nearby footprints separately to keep the spatial search out of gameplay.

The enamel plates share one lazily allocated 1024 × 128 texture and one draw. Standard mode admits up to four plates within 45 m. Battery mode admits two within 22 m. These are configured limits, not measured phone performance.

Run `npm run test:navigation --prefix webapp -- AddressPlaques DoorTrim HomeWindows --maxWorkers=1 --minWorkers=1` for the source, fit, rendering and cleanup checks. Run `node --test test/tiranaCityCompletionRuntime.test.mjs` for integration with the streamed city.
