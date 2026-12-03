# Tirana: city-wide discrepancy queue (read-only)
Run from the repository root:
`node scripts/audit-tirana-city-cells.mjs > /tmp/tirana-city-audit.json`.
No game files, network access, or imagery are needed for the baseline. Cells are stable 250-by-250 game metre bins. Cell membership counts an object once at its envelope centre, or a road once at its segment midpoint (not physical coverage). Major-road counts include only explicitly classified raw segment records. The 923 populated cells describe the common game map, not the whole municipality or visually verified streets. The 28,699 documented one-storey placeholders indicate uncertain heights, not a count of errors or missing structures.

## Batch comparison
Optional input file: local JSON with `name`, `sourceUrl` (HTTPS provenance), independently confirmed `license`, `captureDate` (ISO date), the exact `worldOrigin` from the shared map, and `features:[{id, p:[[x,z],...], gameId?}]`. Reproject WGS84 into the game coordinates using the exact repo transform (see tirana-expansion/geography.mjs); no uncontrolled coordinate swaps. Preserve each source, acquisition date, polygon ID and license in a provenance record. Do not use Google-derived geometry or data. This script only detects possibly missing envelopes for review. Bounding boxes may overlap even when footprints do not; a nearby building does not prove a match. A point outside the renderer's box is separated; the rectangle does not independently certify built-world coverage. Never merge a function's output into production without polygon-level and visual review.

Potential inputs: refreshed OpenStreetMap, Microsoft Global ML Building Footprints (CDLA-Permissive 2.0; potentially older imagery by feature), and ASIG's updated cadastre where reuse rights and downloadable data are confirmed. Confirm when orthophoto pixels were captured for each inspected location, not just the release date. Do not count descendant vector datasets as independent corroboration. Use licensed/on-site street photos to establish geometry or build original textures; manually use Street View and Satellite as visual QA only. Don't save their pixels or batch-index their features.

## Verification gates
1. See if the existing renderer actually has the object (could have been hidden, culled or replaced by another layer).
2. Use an authorized mapped contour and dated independent aerial evidence. Classify missing, changed contour, possible duplicate, roof-only corroboration, or site uncertain.
3. Assign verified heights/storeys/frontage only if supported by independent evidence. Roof-only candidates can be retained as low-confidence exterior-volume proposals, not as certified façades.
4. Each 250 m cell has one owner. Visual QA by road side covers façades, business entrances, signs, foliage, furniture and crossings, with separate missing / not-visible / stale-coverage states. Record render checks for both games with no modifications to street paths, race checkpoints or collision until tested.
5. Publish only verified batches; report totals by status and class separately, never call assigned cells verified.

## Reproduced baseline at b346b19 / bf63481
923 populated cells; 34,028 building records; 28,699 documented height placeholders; 99,544 raw road segments (12,003 major-class). Six focused tests pass. This is baseline inventory, not a fresh census. In a separate controlled replay of 82 already documented roofs, withholding those records brought up 73 isolated candidates and 9 overlap reviews; with all 82 in the map none were reported as missing. Genuine external comparison and real visual checks remain pending.

## Evidence-ranked updates across the game map
For a newer snapshot use the entire in-game extent (not the administrative municipality), and preserve each source's coverage and capture date. A source can optionally supply numeric `heightMetres` or integer `buildingLevels` for the same documented building ID. Never transform source storeys into measured metres. Do not copy heights across neighboring building IDs or assume a one-storey placeholder is correct.

- **Footprint candidates:** no nearby game envelope enters review; an overlapping envelope without a stable ID remains ambiguous. Multiple game records sharing the same ID remain ambiguous rather than silently selecting one.
- **Existing outlines:** sample both boundaries for a documented same-ID match, including interior edge sample points, and compare area. Within 1 m sample deviation and 12% area delta is labeled compatible for screening, not proof of geometric or visual truth. Distinct, displaced and invalid geometry enter outline review.
- **Heights:** assess only compatible, unique linked footprints. Distinguish numeric source heights requiring review, source storeys, agreement and no independent height evidence. The queue never writes geometry or treats a source tag as surveyed.
- Sort cell packets by missing candidates first, then outline reviews and source-backed height reviews, then major-road exposure. Once confirmed in licensed data and on the ground, apply each reviewed batch to both games, preserve circulation/clearance, and record what is still uncertain. Facades and local street objects are verified separately in images or field observations and are never inferred from an outline.
