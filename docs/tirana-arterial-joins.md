# Arterial bends and cycle-path levels

The audited surface is the shared Tirana map. The source consists of the in-repository road sequences, ground-level building outlines with their interior rings and rendered shop thresholds (© OpenStreetMap contributors, ODbL, plus authored geometry). This is an internal geometry check. It does not verify street widths, building dates or storefront identities against street photography.

## Where the geometry changes

The former 6 cm end extensions left wedges on the outside of a turn and two overlapping faces on the inside. Straight runs also drew the shared 12 cm twice. For ground-level arterial roads and links a pair now shares both corners when the two consecutive segments have the same way, class, width, layer and common endpoint/node. For older central streets without way IDs the records must also be named alike and only two legacy roads can meet at that point. The segment order must continue from end to start. There is no proximity search for missing connections.

The shared cross-section is evaluated separately at the width of the asphalt, clearance mask and paving. Each new corner can project up to 1.9 m along the road and at most 40% of either segment. Bridges, tunnels, width changes, unnamed legacy records, short or sharp turns, the asymmetric frontage exceptions and occupied corners retain their former treatment. The previous local street outer corners are unchanged. Centreline, collision and traffic data are unchanged.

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
