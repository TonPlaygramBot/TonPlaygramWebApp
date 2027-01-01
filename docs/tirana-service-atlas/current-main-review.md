# Current-main service atlas review, 2027-01-01

Exact base tested: 3caf5ed2fa2fe332f9ce4b922b07aaee1f351187.
Overlay: the two unchanged source/test blobs in draft 27097 (814a834da83f06aaf2109f812b358581c15233f2), no unrelated runtime changes.
The baseline shopDirectory and ShopAtlas test blobs are identical between this base and the draft's original base.

- Actual Vitest ShopAtlas.navigation and AtlasStreets: baseline 9 passed, 2 failed; candidate 11 passed.
- Snapshot comparison for each actual Career and Racing world: 3001 to 3010, nine additions, zero removed or changed existing records. See current-directory-diff.json.
- Actual Chromium 140 mobile touch emulation, 390x844 viewport, actual CityMapCore components; isolated localhost fixture, no production users or traffic.
- Career -> Racing: UKT Mine Peza, exact service ID and coordinates, search, custom favorite name, save, restore, destination callback and remove.
- Racing -> Career: Naty Mihal Grameno, same validations.
- Zero page/console warnings or errors, HTTP errors, or external requests in the final run. See current-cross-mode-qa.json.
- This verifies map UI and destination callback only, not pathfinding, full host gameplay, production deployment, physical Galaxy S25 Ultra performance or FPS.

## Reproduce

Use a disposable checkout of the exact base, overlay the draft's two source/test files, install the repository's pinned webapp dependencies. Copy service-current-fixture.jsx and service-directory-snapshot.ts to webapp/ temporarily (do not commit the copies). From webapp, bundle with esbuild:

```sh
mkdir -p /tmp/tpg-service-render
./node_modules/.bin/esbuild service-current-fixture.jsx --bundle --format=esm --loader:.js=jsx --outdir=/tmp/tpg-service-render --entry-names=main
cp ../docs/tirana-service-atlas/fixture.html /tmp/tpg-service-render/index.html
# Use Playwright and a locally installed Chromium; specify paths when not resolved by default.
SERVICE_RENDER_DIR=/tmp/tpg-service-render PLAYWRIGHT_MODULE=playwright CHROMIUM_BINARY=/path/to/headless_shell node ../docs/tirana-service-atlas/current-cross-mode.mjs
```

If the environment has a read-only font cache, configure Fontconfig with a writable temporary cache and installed fonts. The runner records four screenshots and its JSON report. For the snapshot use an esbuild Node bundle (platform=node, format=cjs) of service-directory-snapshot.ts against baseline and candidate independently and compare records by id. No service or paid provider was used.
