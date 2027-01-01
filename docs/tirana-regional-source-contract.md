# Regional source preservation in later Tirana changes

PR [#25776](https://github.com/TonPlaygramBot/TonPlaygramWebApp/pull/25776) preserved the existing map and Dajti renderer byte-for-byte while separating the original implementations from their regional wrappers. The original files at its pre-PR base `6311bb0884ca2db9a262db13e6401a158e3c8fdd` were:

| Original path | Preserved path after extraction | Git blob |
| --- | --- | --- |
| `webapp/src/games/tirana-expansion/WorldEnhancements.ts` | `webapp/src/games/tirana-expansion/BaseWorldEnhancements.ts` | `209b115fcd9e7d7c9016dc28b650d547389563a1` |
| `webapp/src/games/tiranastreets/map/CityMap.tsx` | `webapp/src/games/tiranastreets/map/CityMapCore.tsx` | `8aba7d1b3a21f20d268fe3b7fc7e3844a69800b5` |

Both renamed files have those exact blob identities in the immutable merged commit `1c8520c618f4c2922ffc669e869315d2aa143b01`. The original source-preservation promise is retained. However, comparing every future working tree to those September blobs rejects even the unchanged current main.

In particular, merged PR [#26011](https://github.com/TonPlaygramBot/TonPlaygramWebApp/pull/26011) (commit `ab1b0bd4a7f70372ad99439d3a46a094a2e378a3`) deliberately narrowed the live explorer to the urban extent and retired regional Dajti/Surrel gameplay. The corresponding current `tiranaDajtiAtlas.test.mjs` expects the urban `WORLD.bounds` and no cable destinations, while still exercising the isolated atlas utility and non-routable reference invariants. Later city map work added viewport indexing, places and route guidance; the regional layer gained a disabled mode and safe handling of missing terrain. Restoring the old files would revert these product changes.

## Fail-closed scope checks

- A sparse, read-only checkout of the exact September merge proves its original blob identities, including the actual checked-out bytes.
- The current baseline is explicitly pinned to the version reviewed in main at `3caf5ed2fa2fe332f9ce4b922b07aaee1f351187`, with blobs `2fdf7fed95a2d45631ad7eec0676a05b7fb61b25` (base enhancements) and `7473bce00b467e2436de06aafa37a230daa23753` (city map core). This is a source-scope reference, not certification that every feature or the live deployment has passed QA.
- For pull requests the base checkout uses the explicit event **base SHA**, not the moving branch, and the tested candidate must be the event synthetic merge with that base as first parent. Both candidate and base must be byte-identical to the pinned reviewed protected blobs. A wrong/missing SHA, object, checkout, file, or unrelated source drift fails the guard.
- Manual dispatch and the existing legacy push trigger always use that fixed reviewed commit as base. They cannot choose a new baseline or compare the candidate against itself.
- A deliberate future change to either protected file requires a separately reviewed source-contract change with explicit new hashes, provenance, semantic regression tests and the existing release gates. Do not automatically update pins, remove the historic check or silently permit an edited file. This is a scope-regression guard, not branch protection; PR code can change its own workflow. Require actual review and branch rules separately.
- Shared `tirana-*/**` and the November street-game path now trigger the existing workflow along with every old path. Path-filtered workflows do not prove the branch requires a check, and skipped checks should not be treated as successful.

The source-contracts job also installs the already-declared root test dependencies from the existing root lockfile (lifecycle scripts disabled). Several root tests import `socket.io`, `socket.io-client` and `esbuild` as bare ESM specifiers, which a webapp-only install cannot reliably resolve from `test/`. No dependency, lockfile or package script is changed.

All build, typecheck, asset export, actual browser, Blender and aggregate jobs remain unchanged. All discovered Node regression files are still required; earlier failure means the aggregate job also fails. CI success, actual-game rendering, mobile performance and physical Galaxy S25 validation remain distinct release gates. This change has no game runtime modification and does not perform a deployment.
