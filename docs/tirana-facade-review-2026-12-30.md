# Tirana Construction · review of newly eligible apartment fronts

**Review: 30 December 2026.** This is an offline catalogue consistency and evidence change, not new measured façade artwork. The previous visual catalogues remain byte-for-byte unchanged. The map and rendering worlds, heights, collision, navigation and assets are preserved.

A previous level correction makes two apartment footprints newly eligible for the generic entrance survey, and one for the western finishing survey. The surveys find free bays by geometry, but that does not establish the position of a real entrance or the actual use of security grilles, shades, shutters or planters.

| Area / existing OSM footprint | Source evidence | Pending proposed decoration |
| --- | --- | --- |
| Medar Shtylla ([way 1210631491 v4](https://www.openstreetmap.org/way/1210631491/history/4)) | OSM API confirmed version 4, apartments, seven levels; game height 22.4 m (3.2 m per level estimate). Limited Panoramax search around the public street returned zero images on the review date. | One entrance and one grille on edge 4; 1.736 m from mapped road edge. No verified entrance view. |
| Frederik Shiroka, near Muhamet Gjollesha ([way 1241934700 v2](https://www.openstreetmap.org/way/1241934700/history/2)) | OSM API confirmed v2 and apartments. Existing photographic height reference, [IrdiIs, 24 Feb 2026](https://panoramax.xyz/#pic=6c53c16e-7662-4bf6-b7e5-b56f81cfe555), was rechecked using [public catalogue metadata](https://api.panoramax.xyz/api/search?ids=6c53c16e-7662-4bf6-b7e5-b56f81cfe555) and the original street image. It shows the boulevard and upper rows; neither it nor nearby views from 15/24 Feb resolve the exact proposed entrance. The existing four-level estimate is preserved. | One entrance and two grilles on edge 1; 3.623 m from mapped road edge. Western finishes on edges 1, 2, 4 and 7 are also not corroborated. |

OSM data © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Panoramax photographs are by IrdiIs under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Reviewed as visual reference only; no new image or texture is included. This audit does not infer a construction date or a measured height from the photographs, and does not claim a complete image search.

## Safeguard and verification

The complete raw surveys still return all candidates. The offline review queue records exactly the three pending rows with the evidence and reason. The baked catalogue comparisons still test every non-held row; pending entries must match exact candidate signatures (including the edge and columns). A changed, absent or duplicate pending row raises an error rather than being silently excluded. A new unrelated candidate is not hidden. Both offline generators write only non-held rows; their existing generated files remain byte-for-byte identical.

On the exact baseline `e8c8af8`, 4 of 6 focused tests passed; both equality checks failed because the three new rows were not yet in the baked tables. With explicit review holds and stronger checks:
- Entrance: all 225 derived candidates accounted for, 223 existing baked rows and 2 held.
- West: all 96 derived candidates accounted for, 95 existing baked rows and 1 held. The generated TypeScript is identical to the existing file (3,452 characters).
- Actual Three.js housing construction verifies the two retained models still have windows and their existing rooftop tanks, no new fabricated entrances, grilles or west finishing, and unchanged five material batches. Existing overlap, triangle, and racing-exclusion tests remain.
- 17 Vitest tests and 5 Node tests passed, including full existing upper-floor and civic/hotel geometry checks. No runtime source imports the new review queue. No visual change is proposed, so there is no invented before/after frame or performance claim. Full city gameplay, production build, CI and physical S25 remain outside this offline test.

Next: obtain clear public street-facing views of the specific proposed edges and review the visible ground floor and upper-window details before adding any new façade artwork. Rollback: revert this focused offline change; the baked catalogues do not change.
