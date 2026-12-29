# Tirana and Racing: restore mapped service search

Base: `b37ff84ce2f559f81d45d87279e29bb88eb44bdb`.

Two real source-data categories were missing from the city directory allowlist:
`office_water_utility` and `language_school`. The storefronts already exist in
the shared source catalog; the map silently omitted them from the Services
filter/search. This change recognizes the existing categories, including the
local search terms UKT / ujësjellës and kurs / gjuhë. It does not relocate,
redraw, rename, or add a fabricated building, or change navigation, gameplay,
saved data, map extent or collisions.

Examples from the checked-in OSM-derived catalog:
- [UKT, Mine Peza](https://www.openstreetmap.org/node/10960664798).
- [Naty, Mihal Grameno](https://www.openstreetmap.org/node/6808361633).

Nine existing mapped entries (seven utility branches, two language schools)
become searchable in both worlds. Six utility branches have stored street
names; one has no street name, and none is invented. European Course Center
keeps Rruga e Durrësit from the existing authored catalog. The comparison
checked all 3,001 previous directory records: 3,010 after the change, nine
new IDs, zero removed, zero modified. Geographic data: OpenStreetMap
contributors, ODbL 1.0, see the existing
[city data license](../../webapp/src/games/tirana-city-source/DATA-LICENSE.md).
The current opening status of those businesses is not independently surveyed.
No new imagery, trade marks, or external assets are imported.

## Local visual evidence

Actual Career and Racing `CityMapCore` components rendered in a disposable
390 × 844 Chromium viewport using the checked-in maps and UI, with a synthetic
player position near Mine Peza and external requests blocked. These are
matched screenshots of the local map component, not a production login,
full gameplay, or physical phone test. The harness provides only the
component's parent and basic page background; map geometry, controls, search
and selections are existing application code.

| Career: UKT before | Career: UKT after |
|---|---|
| ![](career-ukt-before.webp) | ![](career-ukt-after.webp) |

| Racing: Naty before | Racing: Naty after |
|---|---|
| ![](racing-naty-before.webp) | ![](racing-naty-after.webp) |

Selecting each result opened the appropriate existing detail card and centered
the map in both worlds. Screens below include the correct existing street and
map anchor:

| Career: Naty selected | Racing: UKT selected |
|---|---|
| ![](career-naty-selected.webp) | ![](racing-ukt-selected.webp) |

## Verification and release gates

- On unmodified base, both ShopAtlas tests failed because the two observed
  storefronts were omitted. New candidate: 11/11 focused ShopAtlas and
  AtlasStreets tests passed, including both worlds, pin spacing, duplicate
  identity, existing saved-location behavior, bus filter, and the two new
  categories. Baseline UI: no matches for both queries in both maps.
  Candidate UI: one correct result per query, selected details on all four
  attempts; no browser page errors.
- Relevant wider housing tests retain two pre-existing failures unrelated to
  this change: two new eligible baked entrance rows for OSM 1210631491 and
  1241934700, and a western frontage row for 1241934700. Do not weaken the
  tests; validate the authored placement separately.
- Written Vite 4.5.14 build of the two actual map-component fixture entries (210 modules)
  passed: JavaScript 11,164,447 → 11,164,594 bytes (+147); CSS unchanged.
  The isolated bundle is large because it includes both maps; this is not the
  complete app build.
- No claim of a complete production build, whole-city gameplay, device FPS,
  or physical S25 validation. CI and remaining release gates are pending.
- Rollback: revert the single scoped commit; no database or map migration
  is involved.
