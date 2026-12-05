# Tirana relief: protected connections

The draft geometry is not an activatable road/physics upgrade. Run `node webapp/scripts/check-tirana-relief-joins.mjs` after installing webapp dependencies. The optional `--require-ready` deliberately fails with the current inputs.

Both game maps produce the same exact-endpoint screening: 691 carriageway joins to a bridge/tunnel/layer/covered/ford feature, 673 proposed datum shifts above 1 metre, including 179 mapped bridge joins. These are differences between the proposed and legacy ground datums at shared mapped endpoints, not measured road steps or deck elevations. For example, a covered endpoint at Rruga e Elbasanit changes ground datum by about 80.7 m; never infer a real structure height from that value.

Before activation, solve continuous approach and protected route height profiles and propagate them into visible asphalt, sidewalks, terrain, bridge decks, water interfaces, objects, and collision/physics; exact joins alone do not cover offset crossings. Preserve horizontal paths, existing camera and controls. Verify actual game renders and travel on the resulting surfaces. This check is offline and ships no geometry or gameplay changes.
