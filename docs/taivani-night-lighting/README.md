# Taivani night lighting · conflict-reconciled candidate

**DRAFT / HOLD:** replacement candidate for #27092 on exact current main 3caf5ed2fa2fe332f9ce4b922b07aaee1f351187. No deployment. Preserve #27092 and its historic [visual comparisons and original test record](https://github.com/TonPlaygramBot/TonPlaygramWebApp/blob/69b4a971a35a026cd1dd6b6ca2caf97ba2aabb6c/docs/taivani-night-lighting/README.md); those images are not newly rendered on this candidate.

The former branch predates current Bank, Bashkia and Ministry facade material routes. Reapply the original Taivani-specific ribbon/cupola change at the existing current-main material routing boundaries, keeping those recent routes and the current geometry. The pending #27155 palette PR is not merged or copied; dry reconciliation preserves its numeric material admission because the two special light material keys are strings.

Only OSM 236569963: a thin pair of emissive ribbon edges and independent cupola material using the existing night value. No external photo textures, map, collision, gameplay or dynamic lighting changes. Original visual reference and attribution remain in the linked historic record. The ODbL source footprint is authored/estimated, not a survey.

## Independent current-source evidence

- Actual Three164 CPU construction from the current archive’s 48 Taivani perimeter edges: four existing geometry groups' position, normal, UV and index hashes unchanged. Exactly 236 additional finite ribbon triangles.
- Actual extracted ReferenceFacades material routing and night update: ribbon invisible at day and after invalid/reset time, visible gradually at .5, full 2.2 intensity at .9/1; cupola .42 max, separate from ordinary environment-window materials. Other facade styles retain ordinary numeric keys. Same actual material test on the exact pending palette draft source. Not a WebGL pixel test or device benchmark.
- Current exact-main sparse checkout, real locked webapp dependencies: Node `test/tiranaCentralArchitecture.test.mjs` 4/4 pass; real Vitest navigation suites CentralArchitecture, BoulevardFronts, CommercialExteriorGlass, MondialSoffitLighting 12/12 pass; `git diff --check` clean. Exact checkout candidate hashes match these proposed source bytes. Full application build, CI, actual Career and physical S25 release gates remain required.

Revert the one replacement commit to roll back. Do not close/delete the old draft until the replacement source and validation are reviewed.
