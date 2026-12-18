# Street elevations shared by Tirana 27 and Racing Streets

The near detail follows the previously checked outlines listed below. The second column is
the zero-based **start vertex** of the street edge in the ordered OSM ring.
Changing any centimetre coordinate or the footprint use makes the review inapplicable.
An explicit wall colour or material supersedes the finish. The linked tables include
both dated Panoramax views and the versioned way for each row.

| OSM way | Edge | Reference | Visible cues used in the model |
| --- | ---: | --- | --- |
| 1256330706 | 6 | [Ali Demi](tirana-street-levels.md) | Red and charcoal bands, pale central strip, shaded balconies |
| 1176708948 | 0 | [Lord Bajroni](tirana-street-levels.md) | Ochre end, thin windows and two upper corner projections |
| 478500683 | 1 | [Fresku, pharmacy bend](tirana-street-levels.md) | Four green balcony fronts, approximated with shallow stepped pieces |
| 1313244486 | 16 | [Fresku, crossing](tirana-street-levels.md) | Pale balcony slabs and glazed stair strip opposite the pharmacy |
| 478500680 | 2 | [Fresku, turn](tirana-street-levels.md) | Paired pink recesses on the cream end |
| 1226927901 | 4 | [East, playground](tirana-street-levels.md) | Two stacks of balconies, one enclosed bay, muted yellow finish |
| 1307361237 | 1 | [East, brick end](tirana-street-levels.md) | Three brick tiers above the shuttered row, blue shade on the return |
| 1172625943 | 6 | [Northwest, market](tirana-north-levels.md) | Pale wall, three rows and the pair of outdoor condensers |
| 1184338118 | 1 | [Irfan Tomini](tirana-south-levels.md) | Pink finish and light bands along the long elevation behind trees |
| 1290356267 | 2 | [Frang Bardhi](tirana-south-levels.md) | Salmon finish, enclosed balconies and darker recesses |
| 1300707929 | 3 | [Hiqmet Buzi](tirana-south-levels.md) | Dark spandrels, pale surrounds extending to grade, two awning rows |

Only the named side gets the custom arrangement. The base tint applies to the whole
building. The other sides keep the standard windows. Colours, aperture counts,
dimensions and depths are artistic approximations. No new tenancy, road position,
physical obstacle or floor count is inferred from these finishes. The six separate
corrections to height are in [additional visible storeys](tirana-extra-levels.md).

The distant shell keeps projected windows until the complete cell arrives. An
opaque backing on the near elevation masks the fallback while preserving the
shopfront below it. Hiqmet Buzi also includes its residential ground floor.
The trim uses a single unit-box template expanded directly into vertex buffers,
then the existing shared cell material. An isolated cell gains one draw if it
did not already have that material. No new texture files, lights or shaders.
Regional props respect the same exclusions in both games.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),
ODbL 1.0. Reference views by IrdiIs via [Panoramax](https://panoramax.xyz/),
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), February and
March 2026. These dated views do not establish the current state of any property.


## Todi Shkurti, Petro Nini Luarasi and Don Bosko

These are three previously height-reviewed buildings, not three new footprints.
The new geometry uses the exact same ordered footprint, levels, usage and
source guards. Storefronts, building collision, roads, sidewalk and gameplay
are unchanged.

| OSM way | Edge | Dated evidence and authored details |
| --- | ---: | --- |
| [1268839477 v1](https://www.openstreetmap.org/way/1268839477/history/1) | 1 | The [two March 2026 views](tirana-avenue-levels.md) support the red-and-cream front and three balcony tiers. Horizontal rails and glazed bays are modeled as separate parts. A nearby [Google Street View angle](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=41.32510,19.83344&heading=242&pitch=8) was checked for visual context; it is historical and is not an asset or a survey. |
| [1210708944 v1](https://www.openstreetmap.org/way/1210708944/history/1) | 3 | [The nearby beige block in the March 2026 pair](tirana-street-levels.md) shows three shuttered upper rows above a glazed base. The widths and the mix of partly closed shutters are estimated. |
| [1185063314 v2](https://www.openstreetmap.org/way/1185063314/history/2) | 4 | [The February 2026 pair](tirana-avenue-levels.md) shows the cream wall, red metalwork and white shade. The segmented rail suggests the rounded corner without adding a separate material or new floor. |

The two already-modeled faces of Ali Demi way 1280989534 retain the existing
outdoor-unit mounts and use a light case, dark front inset and a bracket on the
nearest tier. No roof, ground-floor AC or new tenancy is inferred.

### Material calibration

Grass keeps its original diffuse, normal and roughness textures, but uses a
muted olive base and warmer, less saturated dry patches in the existing
world-aligned shader. The urban asphalt pass reduces the green cast while
retaining the source-selected wear patterns, seams, repair contrast and
roughness. Concrete, paving and compacted paths keep their assigned tones.
Only fallback plaster tones change across ordinary host shells; specific
street evidence, explicit source colours/materials and dedicated housing
palettes still override them. No new texture downloads or material passes for
these color changes. Weather, lighting, collision and surface physics are
unchanged. This is authored visual calibration, not measured light or a claim
about every building's current colour.

### Battery-mode walk-up check

On Rruga Todi Shkurti the player can stand about 15 m from the reviewed front
while the centre of its 240 m cell is 156 m away, just outside the normal
150 m request radius. Following the mapped road another 12 m may cross that
radius but does not reach the ordinary 45 m rescan threshold. The previous
stream therefore kept showing the distant fallback at both points.

Battery mode now checks proximity to the archived, authored wall segments
every 4 m. At most one nearby cell gets bumped to the front of the existing
detail queue, only within an existing close-detail root. Limits for city
radius, work per frame, cache, shadow distance and mesh assembly are
unchanged. A change in priority does not rescan the district or restart a
still-needed generator. High mode uses its original scheduling criteria.

Todi Shkurti test route: (1216.89, 242.51) → (1226.94, 248.66). In a cold
390×844 Chromium/SwiftShader review using the original road renderer and 983
mapped surroundings, the earlier code left the exact authored trim absent;
the change produced one visible trim, with one pending detail job at peak
and no duplicate. The same route in high mode still produced the trim.
This is a streamed-scene review, not a full game session, S25 result or
mobile frame-rate measurement. Focused tests also cover leaving proximity
before a job completes, unchanged district selection, and nearby controls
at Petro Nini Luarasi and Don Bosko.

## Sokrat Miho and the Selitë approach

| OSM way | Edges | Street-level observations, authored in the existing trim batch |
| --- | --- | --- |
| [732730001 v2](https://www.openstreetmap.org/way/732730001/history/2) | 0, 3 | The [15 February 2026 Sokrat Miho pair](tirana-avenue-levels.md) shows an enclosed corner bay in brown frames, a white fascia and shade under the top slab. The separate exposed-brick block is not part of this finish. |
| [424832544 v5](https://www.openstreetmap.org/way/424832544/history/5) | 10, 11 | The [12 February 2026 Selitë pair](tirana-avenue-levels.md) shows the stepped white/brick-red balcony faces, horizontal railings, canvas and upper condensers near Gjergj Bubani and Robert Shvarc. |

Both pairs were visually checked against the archived rings and versioned OSM
outlines. The frame spacing, colors and depth are modeled approximations.
This does not establish their current condition, or any unseen elevation.
Ground-floor shops, levels, roofs, collision, roads and traffic are unchanged.
No images, branded signs, new material passes or third-party assets were added.
