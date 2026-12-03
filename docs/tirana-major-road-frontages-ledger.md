# Tirana major-road frontage review ledger

Re-run from the repository root on the stated baseline: `node webapp/scripts/audit-tirana-major-road-frontage.mjs`.

Scope: in-bounds named trunk, primary and secondary mapped segments, plus all segments of 40 designated project corridors when retained; exact normalized name matching, excluding private, bridge and tunnel segments. The shared playable world supplies fallback segments when no selected source row has a designated name. Segment counts are unique rounded endpoint pairs, not lengths. Repeated totals per street in the TSV apply to both sides and must not be summed twice.

Sides look eastbound or northbound as stated. POIs attach to nearest eligible corridor within half road width plus 22 m, preferring explicit mapped street names where available. Close junction ties stay unassigned. This is geometry-based triage, not evidence of actual entrances, occupancy, or appearance.

- Existing physical/label-only columns count source-backed IDs under the baseline layer classification, not every visible object. The separate registry-only count represents runtime rows not joined to a nearby named source record. Eligibility is not a visual check on either hardware profile.
- Draft counts are from exact PR #26296; plain fronts do not assert business identity. Unresolved is the count of named source positions assigned to a side without a baseline physical owner or a draft match. Unassigned source IDs and frontages are kept separately; they are not necessarily missing.
- Zero Street View rows verified in this run. Existing spot checks do not make adjacent frontages confirmed. A verified entrance needs a dated side view and an exact host; never copy map pixels or create a site from the ledger alone.
- [Big Market Garden official branch](https://bigmarket.al/markets/123) corroborates the branch; the official photo is interior-only. [Sophie locations](https://www.sophiecaffe.com/en/locations/) and [Mulliri locations](https://mullirivjeter.al/en/coffee-shops/) corroborate location context but not exact exterior features. None is a sufficient exterior override.

Validation: 242 unique side keys, additive totals match JSON, canonical segment denominator reconciled. These reports have no runtime or deployment effect.
