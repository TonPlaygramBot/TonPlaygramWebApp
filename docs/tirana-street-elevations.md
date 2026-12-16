# Street elevations shared by Tirana 27 and Racing Streets

The new near detail follows eleven previously checked outlines. The second column is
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
