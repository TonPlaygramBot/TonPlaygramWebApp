# Original residential gate kit (not placed)

Three low-cost, dimensioned visual styles: charcoal steel and raised kick
plates, timber slats inside steel frames, and olive open steel mesh. Each
uses capped masonry piers, hinge plates, a latch and wing frames. Three.js
batches the independent pieces into at most three instanced draws per gate.
Source is authored repository code and a schematic preview, not Google
imagery, reconstructed dimensions, or commercial models.

![Orthographic gate style preview](../assets-source/tirana-residential-gates/open-gate-kit.svg)

The visual pilot intentionally parks wings along the property side instead
of closing the entrance. There is no collider, navmesh edit, or gameplay
interaction. The staging validator requires a known mapped gate node, the
two mapped flank references and overlap-free space on the confirmed side.
It checks the full modeled clearance against buildings, footpaths, roads,
water and the current Racing ribbon. A blocked shape is omitted rather
than shifted to a guessed location.

No residential gate locations are enabled. The earlier wall review
(#26293) did not establish exact position, public appearance and property
side for either of its two promising mapped candidates. The available
dated view at Shemsi Haka was inconclusive and the mapped Halim Xhelo
candidate lacked usable imagery. Unreviewed map tags must not be promoted
by this project. None of the models are mounted in either live game.

Run `node --test test/tiranaResidentialGateVisual.test.mjs` with current webapp
dependencies linked or installed. The test covers dimensions, open width,
materials/disposal, exclusions and that no unverified sites mount.

## Expanded archive screening

The complete 2026-09-12 ODbL urban archive was checked against all eight pinned
part SHA-256 values and its concatenated SHA-256. This pass included 270 wall
ways and 764 fence ways. Of 2,180 gate-tagged nodes, 283 met the initial mapped
flank criteria. After filtering public/visitor driveway conflicts and looking
for tagged home geometry nearby, five nodes remained. Four had opposing
flanks and a plausible dwelling side. None had a topologically connected
private driveway tag, gate width, or independently confirmed dwelling side.

As an internal clearance probe only, generic 1.1 m and 3.2 m openings were
tried against the exact shared world, without committing the sites. The
public-footway candidate failed both geometric probes. The other three passed
this geometric filter but failed the real evidence gate: they have no width
or access tag, no exact corroborated frontage and no confirmed direction for
parking a wing. They remain out of the staging list. These are inventory
counts, not house classifications or gate completeness measures.
