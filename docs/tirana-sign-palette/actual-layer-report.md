# Expanded local QA — 2027-01-01

Base: 3caf5ed2fa2fe332f9ce4b922b07aaee1f351187. Candidate runtime: 8f90a4ff085555018a5270e79b1b990406d5c12f. The follow-up only renames the new regression to JavaScript (and explicitly asserts its fixture exists) to avoid introducing a TypeScript missing-JS-declaration diagnostic.

- Exact pinned webapp dependencies, Node 24.24.0, Vitest 3.2.4: five suites, 19/19 tests passed, including existing mapped ETC first-frame, business light, retail clock, environment, and new palette regression.
- Real headless Chromium 140 WebGL2/SwiftShader: actual `StreetLifeLayer`, `MatureTreeLayer`, and `CinematicAtmosphere`, tracked original fixture assets, all nine `STREET_VIEWS` at normal/battery settings. Zero invalid matrix components, capacity overflow, JS errors, HTTP errors or GL errors, same instance counts in all 18 cases. Both layers dispose to zero child groups. This is a local layer fixture, **not the complete Career host or physical Galaxy S25 test**.
- Actual mapped Rruga e Kavajes sign camera, noon and 22:00: same 28 draws and 563,761 triangles in both versions. All 345,600 daytime pixels identical. 4,041 night pixels changed, confined to the sign (x324–395, y204–275); sample center RGB [82,24,11] → [83,32,22]. The artwork remains white-multiplied and intensity stays 0.92. No extra draw or triangle in this test.
- Full typecheck on the identical sparse source selection returned 1,554 diagnostic lines on base and follow-up candidate, byte-identical logs (1,750 total output lines). The candidate does not introduce a diagnostic; this is **not a pass**.
- Existing geometry CLI gates fail identically on base and candidate: street verifier has an outdated canvas stub returning no measureText result; landmark verifier reports 467 material meshes against its existing <400 cap, 542,686 triangles. Do not raise the cap or pretend these are successful. No full production build, CI success, full host or S25 proof.

[Actual same-camera comparison](actual-layer-comparison.jpg) · [machine-readable results](actual-layer-qa.json) · [fixture scripts and logs](actual-layer-reproduction.zip)

To roll back, revert only the original palette source change and this follow-up regression/evidence commit. Keep the PR a draft until the full release gates pass.
