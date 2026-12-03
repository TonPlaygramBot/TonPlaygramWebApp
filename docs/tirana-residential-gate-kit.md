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
