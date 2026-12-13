# Shared Lana channel finish

Street-level reference: [European Investment Bank field photograph](https://www.eib.org/files/publications/country/the_eib_in_the_western_balkans_2021_en.pdf) shows the characteristic narrow concrete-lined channel, grass above it, and subdued water. [51N4E's Lana Bridge project](https://51n4e.com/projects/lana-bridge/) provides views of Lana's central river corridor. These are visual references only; no photograph or material is copied. Retained center lines are OpenStreetMap-derived (ODbL); finish, water color and wet band are authored interpretations, not a hydrological survey.

Both landscapes use one visual staging module. Water reaches the point at which it meets each existing sloped concrete wall, with 3.5 cm hidden overlap. Previously the water stopped at the foot of the slope, leaving artificially bare strips even where the visual water datum was above the foot. The channel's centerline, outer banks, bed elevation, original water datums (-2.85 racing / -2.15 story), jet skis, bridges, race routes, collision, and navigation remain unchanged. Water widens only under that already cut channel, not across the elevated public realm.

A low-cost local longitudinal ripple and a narrow muted waterline darkening replace the grid-like normal waves. No new image request, reflection camera, render pass or per-channel draw call is added.

## Channel, drainage and bridge pass

The shared terrain displaces mesh vertices to the local city elevation. One
retained Lana span near Brryli is over a kilometre long. The two landscapes
now sample the existing mitered edges of all 16 Lana paths at intervals of
at most 6 m before the common surface refinement. Water, lower concrete
and planted slopes use the same stations. Indexed strips reuse vertices.
The water and liner retain the original crossing point, including 35 mm of
submerged overlap, at both gameplay water levels.

The liner now has a narrow cast lip, a bevel, panel seams aligned along the
channel and mineral streaks above a darker, smoother wet band. A tangent
computed from the banks orients ripples in world space. Fine detail fades
with distance. The existing scene clock drives the current, with the same
phase on consecutive source ways. No additional reflection camera or water
texture is required.

### Drainage

The site selector follows the original shoulder miters on sufficiently long
urban spans. It leaves room at bridge decks, spaces outlets apart and faces
them into the channel. The retained source contains no verified inventory
of pipes. The 56 placements, dimensions, finishes and occasional trickles
are original scenery estimates. They are not observations of active
discharges.

A single instanced mesh contains the concrete headwalls, inclined wings,
flanged metal mouths, fixing heads and recessed bores. The normal limit is
seven instances within 164 m. Battery mode limits the group to three within
84 m. A second instanced draw provides the small runoff arcs and expanding
rings at selected outlets within 48 m, using the appropriate water level.
It is disabled in battery mode. Both meshes ignore ray picks and are
released with the landscape.

### Bridges

There are 96 bridge segments near Lana in the retained road data. A
segmented deck can have an endpoint over open water. Previously a wall
from the river bed to the underside of the deck appeared at both ends of
each segment. A clearance check across the full width now places 125
abutments on dry margins. Interior pieces span between their neighbours.
The side stringers, cross members, fascia, rail infill and base shoes use
one extra instanced batch per nearby bridge cell. The original road deck,
bridge navigation, walking and racing exclusions stay authoritative.

### Review

The new tests are in `webapp/src/games/tirana-environment/LanaEngineering.test.ts`.
Review the landing near Ibrahim Rugova from world position (-136, 1.2, 466)
towards (-130.6, -1.7, 449.7). The opposite-facing outlet near the main
boulevard is at (21.8, -1.7, 431.3). Positions are game-local metres before
the shared terrain lift. These are suggested inspection views. They do not
identify real drainage sites.

A local geometry count used the Story water level and all 104 source
paths after the city's normal surface refinement. It compares the prior
triangle-list banks and water against the new indexed profiles. It excludes
the unchanged bed, nearby instances and all other city geometry.

| Water, lining and planted slopes | Previous | Updated |
| --- | ---: | ---: |
| Vertices | 159,621 | 144,922 |
| Triangles | 155,738 | 172,578 |

The lip adds visible faces while the indexed strips share more vertices.
These counts describe geometry. Frame times still depend on hardware.
