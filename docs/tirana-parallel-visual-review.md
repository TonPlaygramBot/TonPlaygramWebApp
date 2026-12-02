# Parallel street review queue
Run on the exact TonPlayGram source before creating render changes:
```sh
node scripts/tirana-route-batches.mjs --summary --batches=24
node scripts/tirana-route-batches.mjs --batches=24 --lane=1 --expect-plan="$PLAN_ID" > /tmp/tirana-review-lane-01.json
node --test test/tiranaRouteBatches.test.mjs test/tiranaStreetCoverage.test.mjs
```
Set `PLAN_ID` to the `planId` from the summary. Dispatch one numbered lane per
active reviewer and do not assign a second reviewer the same `assignmentId`.
Retain that ID in handoff notes; hand lanes off only once their reviewer finishes
or returns the assignment. Queue the remaining lanes rather than presenting them as
active. Do not combine lane files from different `planId` values; regenerate from
the same revision and lane count, or reconcile a changed plan explicitly before
redispatching. These IDs isolate work in a frozen snapshot, not a live job lock.

The offline pass only assigns work. It uses the two actual game-world road inputs,
canonicalizes direction, groups street labels (including aliases on identical
geometry), and retains source IDs and both-world or one-world membership. Unnamed
roads stay in the workload, grouped by map cell. Multiple disconnected segments
may share a name, so do not infer a contiguous route from the name.

Reviewers manually open Google Street View, check both sides and note the capture
month and evidence. Use independent OSM, permitted authoritative mapping, or
original licensed references for exact spatial edits. No automated Google
panorama retrieval, image copying or tracing. Do not infer absent architecture or
businesses from an obscured view. Reviewers work in separate branches by corridor.
After implementing an approved edit, inspect both game renderers and record
side-by-side runtime evidence. The generated queue intentionally never sets a
verified label or changes a game asset.

## Dated visual evidence, by side

Each lane export has one top-level `evidenceSchema`. Keep observations in a separate
ledger associated with the lane's `assignmentId`, keyed by `segmentId` and
`side` (relative to the exported direction from `a` to `b`). Supply one
state for each of: trees, façades, traffic lights, railings, shutters,
verandas/awnings, signs (street, traffic or business) and other visible details.
Record the dated panorama's ID and capture date (YYYY-MM, or YYYY-MM-DD when
known). For scenes requiring more than one panorama, start with the best
representative panorama per side and list additional dated references in notes;
never treat a spot observation as evidence across a whole segment.

```json
{
  "segmentId": "<exported segment ID>",
  "side": "left",
  "source": {"captureDate": "2026-07", "panoramaId": "<panorama ID>"},
  "checks": {
    "trees": "observed-match", "facades": "difference",
    "trafficLights": "not-visible", "railings": "observed-match",
    "shutters": "not-visible", "verandas": "not-visible",
    "signs": "not-visible", "other": "no-reliable-coverage"
  },
  "note": "Describe how the façade differs and identify the frontage."
}
```

- `observed-match`: visible in dated imagery and agrees with the observed game view.
- `difference`: a visible mismatch; describe it and identify the affected part.
- `not-visible`: a dated panorama exists, but the detail cannot be seen. Do not infer absence.
- `no-reliable-coverage`: the detail has no trustworthy reference. If all
  categories have this state and no applicable panorama exists, omit `source`
  or set it to null. Describe stale/excluded references in the note as useful.

`summarizeTiranaLaneEvidence(dispatch, records)` rejects duplicate/out-of-lane
entries and tallies recorded/unrecorded sides plus category observations by
state. These are observations, not current-source certification, completed
coverage, runtime passes or fixes; the queue's runtime and coverage totals are
unchanged. Keep dated imagery observations separate from game-renderer test
evidence and independent positional/geometry proof.
