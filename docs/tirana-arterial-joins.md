# Arterial bends and cycle-path levels

The audited surface is the shared Tirana map. The source consists of the in-repository road sequences, ground-level building outlines with their interior rings and rendered shop thresholds (© OpenStreetMap contributors, ODbL, plus authored geometry). This is an internal geometry check. It does not verify street widths, building dates or storefront identities against street photography.

## Where the geometry changes

The former 6 cm end extensions left wedges on the outside of a turn and two overlapping faces on the inside. Straight runs also drew the shared 12 cm twice. For ground-level arterial roads and links a pair now shares both corners when the two consecutive segments have the same way, class, width, layer and common endpoint/node. For older central streets without way IDs the records must also be named alike and only two legacy roads can meet at that point. The segment order must continue from end to start. There is no proximity search for missing connections.

The shared cross-section is evaluated separately at the width of the asphalt, clearance mask and paving. Each new corner can project up to 1.9 m along the road and at most 40% of either segment. Bridges, tunnels, width changes, unnamed legacy records, short or sharp turns, the asymmetric frontage exceptions and occupied corners retain their former treatment. Centreline, collision and traffic data are unchanged.

Detailed cycling surfaces now split at the same mask and apron corners, including the raised half of one-sided sidewalks. Invalid fan triangles at coincident intersections are dropped before upload. This leaves the recorded route, UV frame and access clearances intact.

## Reproduce the check

Run `node webapp/scripts/tirana/auditStreetJoins.mjs`. It checks the new asphalt wedges against solid ground footprints and shop surfaces. If those data change, inspect the conflicts and regenerate the small node list with `--refresh`, then run the check again. The exceptions spare the renderer a full building intersection pass on mobile.

| Pairwise measurement | Asphalt | Clearance mask | Paving donor |
| --- | ---: | ---: | ---: |
| Overlap before, m² | 10,277.873 | 15,259.329 | 20,060.512 |
| Overlap after, m² | 0 | 0 | 0 |
| Outer gaps closed | 5,601 | 4,214 | 6,646 |
| Added area at former gaps, m² | 2,029.081 | 1,421.691 | 6,688.532 |
| Invalid seams or folds | 0 | 0 | 0 |

The sample covers 11,235 accepted joins across 293 distinct names, including 1,285 legacy joins. The checker leaves 36 potential building and 2 shop conflicts untouched. A gap is an area above 0.00001 m² present in the corrected pair and absent from both former strips, with only their shared end changed. Areas are summed pairwise before water, terrain and neighbouring strips are considered. The three columns describe different layers of the same road, so their areas cannot be added. This does not count independent junctions or claim a citywide absence of overlaps.

For visual checks, use Rruga Luigj Gurakuqi at local (545.71, −208.36) and (540.89, −201.75), Rruga Dedë Gjo Luli at (−170.19, −293.02) and Rruga Abdi Toptani at (323.61, 2.91). The shop at (155.97, −368.37) on Rruga e Barrikadave is an excluded corner.

## Local streets

Local streets already extended the outside of bends. Their inside corners still overlapped and the white edge lines stopped short. The same checker now reports local streets separately under `neighbourhood`. It compares each local pair with its former outside treatment. Both world exports share the same ordered road records.

Only consecutive sections of the same mapped way, width and class can share a local edge. They must agree on the exact endpoint and supply the same node ID. Width is limited to 8 m. The same ground and projection limits apply as above. Other local turns keep their prior treatment. For a pair of examples see [Rruga Abdurrahim Buza](https://www.openstreetmap.org/way/163025891) at (146.48, −1759.16) and (149.69, −1762.10).

The audit found 36,735 qualifying pairs at 36,653 distinct nodes in 236 cells of 500 m each. They span 1,276 distinct nonempty names and include 20,470 residential, 13,866 service and 2,399 living street joins. These are geometric checks on the stored map. Street widths and [white edge markings](tirana-road-paint.md) retain their existing visual estimates.

| Pairwise measurement | Asphalt | Clearance mask | Paving donor |
| --- | ---: | ---: | ---: |
| Overlap before, m² | 49,800.021 | 61,831.542 | 127,314.059 |
| Overlap after, m² | 0 | 0 | 0 |
| New area outside the previous pair, m² | 0 | 0 | 0 |
| Invalid seams or folds | 0 | 0 | 0 |

The renderer, ground cuts and terrace checks reuse a single bend index per static road list. Partial lists and audits can build independent indices. Run `node --test test/tiranaResidentialBends.test.mjs test/tiranaArterialJoins.test.mjs test/tiranaDistrictStartup.test.cjs` for both directions of the sample bends, mixed short segments and streamed geometry.

On skewed strips the renderer chooses the shorter diagonal of each quad. This keeps the 8 m sampling limit with fewer subdivisions. The 45,842 affected flat local strips use 393,082 triangles, down from 398,318 before this change. Run `node webapp/scripts/tirana/auditStreetJoins.mjs --mesh` with Node 24 to check triangle winding, spacing, area and batch limits across all 98,570 flat strip candidates. This measures the sampler before plaza cuts, camera selection or hillside draping. Device performance still depends on the scene.
