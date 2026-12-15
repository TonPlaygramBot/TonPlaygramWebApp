# Tirana street-by-street visual review

This offline checklist is for the **entire playable shared map** of Tirana Streets and Tirana Racing, not a claim that the game includes every road inside the municipality. It indexes the repository's existing city data and does not fetch or transform Street View imagery. For out-of-map streets, track those separately as expansion candidates grounded in independently licensed geography.

```sh
node scripts/tirana-street-coverage.mjs --summary --spans
node scripts/tirana-street-coverage.mjs --spans > /tmp/tirana-street-inventory.json
node scripts/tirana-street-coverage.mjs --ledger=/path/to/reviews.json --summary
node --test test/tiranaStreetCoverage.test.mjs
```

Each 500 m grid cell groups segments by midpoint (a segment crossing a cell boundary is still counted once). The same endpoint pair in either direction at the same grade is counted once; source record IDs and street labels stay attached. Parallel carriageways, bridges, tunnels and unnamed roads remain separately traceable. The complete segment list has IDs and coordinates only from our existing map. IDs change when the physical geometry or grade changes, so obsolete approvals fail instead of silently transferring to a changed road. Left/right follows the coordinate direction **a → b** of the canonical segment record, not direction of traffic. Never copy the left-side approval to the right.

As an archived-world baseline the script found 99,544 source rows, 99,513 unique geometric segments, 1,529 distinct street labels and 246 occupied grid cells. These are map entities, not that many individual roads and not a visual completion count. Cell totals allow batching without omitting minor unnamed routes. Spot checks are not inserted as completed side records.

## Review spans

Use `--spans` to batch adjacent same-name segments between endpoints or same-grade intersections. Unnamed edges join only when they share the same source way identity. Each span lists all member IDs and their traversal orientation: when `forward` is false, swap displayed left/right relative to the member's canonical orientation. Exact endpoint matches only; short mapped seams are intentionally not guessed. A span is a work unit, not an approval, and each segment still requires its own two-side evidence. The archive produces 46,430 spans, 16,536 of which group multiple segments.

## One record, one side

`id` comes from the local inventory. `side` is `left` or `right`. `view` is `current`, `historical`, `obscured`, or `unavailable`. Capture month is mandatory unless no view exists. A current record also requires `checkedMonth` (YYYY-MM), with a short `freshnessReason` noting why the dated panorama is appropriate; newer source information outranks historical coverage. A passing runtime record additionally requires `runtime: "passed"`, `games: { streets: true, racing: true }`, and true flags in `checks` for `carriageway`, `sidewalk`, `facades`, and `streetFurniture`. Visually inspect curbs, lane alignment, openings, street-side height/width transitions and real asymmetries in both games in portrait. Preserve gameplay road topology and independently sourced geometry. Compare from the same angle and include day/night as appropriate.

Google Street View is a human-viewed reference only. Do not export tiles, trace coordinates from it, generate textures from screenshots or replicate imagery in the game. Independent map records and original/licensed assets supply the work itself.

## First spot-checks for follow-through

- Bulevardi Dëshmorët e Kombit by the Pyramid: a Street View panorama showed brick-pattern road surfacing, the street-level glazing on one frontage, curb planters and mature pines. The interface presented conflicting date labels, so it is not recorded as a current bilateral pass. Verify extent and both sides independently before changing the surface.
- Sheshi Karl Topia / Zogu i Zi: the June 2026 panorama informed the island/fountain review in #26221. It is not a verification of all approaches or of both games on a phone.
- Todi Shkurti: historical footage is useful for house/yard forms but not as-built proof. #26222 covers only source-tagged road-surface patches; it leaves the rest of the corridor open.
- Petro Nini Luarasi: a review photo helps confirm the lowered bakery doorway, not the neighboring facade locations or the whole street.

- Astir, Rruga Faik Ballanca: July 2026 Google Street View shows a modern commercial frontage and paved pedestrian strip with small trees beside older low-rise buildings and an unpaved/gravel edge. Keep the distinct sides; do not mirror façades, surface, height, or use a single uniform guessed profile. This is one visual reference, not a bilateral runtime pass or confirmation for all of Astir.

Keep the broader corridor notes in `docs/tirana-street-view-coverage.md`; use the segment inventory for complete coverage.

## Offline street review

Run `node scripts/tirana-street-index.mjs > /tmp/Rruget.html` from the project root and open that file in a browser. Search a name or tap the line for an unnamed segment. The coordinate is an approximate midpoint projected from the game origin. Street View and Panoramax open only on request and can return a view on an adjacent street. Confirm the location, direction and capture date before recording evidence in the ledger. The index runs outside the game bundle.
