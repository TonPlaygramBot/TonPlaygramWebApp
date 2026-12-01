# Tirana: reusable GLB kit audit

Run from the repository root:

```sh
node webapp/scripts/audit-tirana-glb.mjs > /tmp/tirana-city-glb.json
node --test webapp/scripts/audit-tirana-glb.test.mjs
```

An alternate asset root can be supplied as the first argument. The report covers
selected façade, trees, street fixtures, mobility, environment and neighborhood
directories. It counts authored GLB and glTF triangles and materials, not runtime instances,
draw calls, texture memory or FPS. Each row includes a content hash and external
resource URIs. Keep imports licensed and versioned; a shrinking asset is not proof
of a visually acceptable replacement. Missing or externally referenced assets
should be investigated before preloading a new kit.

Default triage thresholds (2 MB, 22,000 triangles) are tuning signals, not hard
limits for large landmarks. Run with `--strict` for a kit that is ready to enforce
them; existing city assets may legitimately be above either threshold.

- Replace recurring close-up façades, shopfronts and furniture with shared GLB
  modules by district, not a separate high-detail building file per address.
- Keep building footprints, terrain, world-space origin and authored landmarks
  unchanged when swapping visuals. Preserve the original city mesh if a GLB
  fails to load or is outside the street-level relevance window.
- Keep authored object placement and model provenance separate. A mapped address
  does not certify façade materials, color or building completion.
- Verify before/after at the same camera and time of day in both renderers. Check
  the first intersection, sharp turns and repeated scene unloads. Measure actual
  mobile frame time, draw calls and cold load in addition to this offline report.
