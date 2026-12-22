# Golf Royale candidate

Golf Royale is a standalone mobile 3D game using bounded slices of the existing
Tirana world. The land and shore are real location references; tees, hazards,
greens and all three course layouts are fictional. The view at Farkë uses the
city map's existing clipped lake extent, not a claim of surveyed coverage.

- Geographic references: [Lake Farkë, municipality](https://tirana.al/pikat-e-interesit/rrethinat-e-tiranes/liqeni-i-farkes)
  and the [Artificial Lake, national tourism authority](https://www.akt.gov.al/en/tourist_areas/the-artificial-lake-of-Tirana/).
  OSM sources [27594253](https://www.openstreetmap.org/way/27594253) and
  [249196321](https://www.openstreetmap.org/way/249196321), shared
  TonPlayGram OSM and Copernicus/USGS-derived data. Runtime contains only small
  projected scenery windows. Rebuild with `node scripts/export-tirana-golf-context.mjs`
  from the repository root; no web requests or third-party asset downloads.
- Golf rules and local Career/AI: companion `golfCore.mjs` and `golfModes.mjs`
  draft modules. No accounts, payout, wagers, or cross-device scoring.
- Original Turi: use the existing approved `selectedPlayerUrl()` path and
  shared rig/loader. The existing clothed arena rig serves the rival and marshal, with authored golf-side posing, no
  new binary art or assets. Golf swing uses the existing bones with a
  two-hand procedural style; original skin/mesh is unchanged.
- Candidate Games-page patch is separately gated by `VITE_TIRANA_GOLF_PREVIEW=1`
  (off by default). It is not a public release. The Online slot is inactive
  unless a real, separately verified multiplayer view is supplied; it never
  substitutes AI or sends local Career data as match results.
- Local control: drag horizontally to adjust aim, drag down and release to
  shoot; use accessible club buttons, power slider, aim reset and shoot.
- Verify: `node --test webapp/src/games/tirana-golf/golfMapData.test.mjs webapp/src/config/golfPreviewRelease.test.mjs`.
  The browser evidence uses local software Chromium, emulated portrait with
  trusted touch input, and the exact authored components. This is not a
  Galaxy S25/Telegram, production-route, or live final-quality certificate.
