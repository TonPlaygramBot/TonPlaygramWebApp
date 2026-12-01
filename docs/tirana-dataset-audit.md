# Tirana city data: offline change audit

This is a shared data review queue, not a renderer or map importer. Neither game, collisions, nor hand-authored features are modified; no record is approved for production.

## Run from the repository root

    node webapp/scripts/export-tirana-audit-baseline.mjs > /tmp/tirana-baseline.json
    node webapp/scripts/export-tirana-audit-baseline.mjs --config > /tmp/tirana-districts.json
    node webapp/scripts/export-tirana-audit-baseline.mjs --candidate updated-urban.json updated-east.json updated-central.json > /tmp/tirana-candidate.json
    node webapp/scripts/audit-tirana-datasets.mjs --baseline /tmp/tirana-baseline.json --candidate /tmp/tirana-candidate.json --config /tmp/tirana-districts.json > /tmp/tirana-review.json
    node --test test/tiranaDatasetAudit.node.mjs

Candidate adapter input is local, authorized, normalized source JSON, not raw OSM/PBF, GeoJSON, a permit register, or a remote URL. Run the existing neighbourhood/east/central build scripts on copies first, then serialize their respective NEIGHBOURHOOD, EAST and CITY_SOURCE data exports to JSON. Preserve dated source/tile receipts, stable source identifiers and the project origin. Copy the unchanged outputs if one region alone is refreshed; do not artificially advance collection dates.

A separately authorized feed can supply interchange directly: schema 1, ISO date/timestamp asOf, source description, origin [41.3275,19.8188], coverage zones and rows. Coverage specifies comparable layers and bounds [minX,minZ,maxX,maxZ] in game-world meters. Each row has layer, stable node/way/relation OSM ID, bounds (degenerate boxes permitted), geometryHash (SHA-256 of baseline-compatible geometry representation), string-valued tags, and status: mapped, unknown, approved, under-construction, or built. Built requires an evidence object with kind dated-observation, date and ref; structure and dates are validated, not whether the observation proves completion. Unmatched permits stay in manual review. Inputs are bounded at 128 MiB and 250,000 rows per snapshot. Use --summary to omit per-feature output.

Urban and east records are deduplicated by layer/ID; urban is the chosen representation where they overlap. Roads are aggregated to their OSM way. Recorded urban tile receipts plus the central tree/entrance box bound comparison; east-only and water coverage are not implied. Water fragments without stable IDs are omitted. Source shapes can contain prior simplifications.

## Review rules

- Added means newly mapped within comparable coverage, not necessarily newly constructed.
- Modified means the same stable layer/ID changed geometry, tags, bounds or status.
- Missing from a candidate or outside comparable coverage is unverified, not removed.
- Duplicate identity and changes affecting protected authoring are conflicts. Generated config protects the landmark and reference facade IDs. Add explicit protectedZones entries with bounds and a reason for handcrafted content with no OSM ID. No export or comparison modifies any feature.
- Overlapping 1.5 km review windows around OSM district points are not municipal boundaries. A cross-district row can count in more than one window; the total only counts it once. Rows outside named windows remain in outsideListedDistricts.

## Baseline and independent reference

On main 2ddafffca1961cfba0bf7f24273b474c94e4f000, September 2026 sources exported 96,718 layer/ID records, 36 declared coverage boxes and 62 review windows. Layer counts: 46,359 buildings, 29,682 road ways, 15,685 places, 3,268 trees, 1,457 polygon features, 165 entrances and 102 stable water records. 22,288 rows fall outside the named review windows. Replaying an identical later-dated fixture returned 96,718 unchanged; that is not evidence that Tirana saw no physical change. No newer authorized extract was included.

[ASIG Ortofoto Satelitore 2026](https://geoportal.asig.gov.al/geonetwork/srv/api/records/88e20038-8763-4bb1-9118-afa411fbdeb2) describes a view service covering 98% of Albania, captured 9 May to 5 October 2026. Check the capture date and visibility for the actual Tirana site. Overhead imagery cannot establish facade materials or tenant identity. Public access to view imagery does not grant redistribution or texture rights. No imagery is downloaded; do not scrape Google imagery or copy it into the game.

### 1 December corridor review

Four bounded OSM source windows (Petro Nini Luarasi, western Kavaja/Delijorgji,
Boulevard Center and Lana/Tabakëve) were compared with the archived September
OSM input using the same normalization. Across distinct OSM IDs there were 252
newly mapped records, 474 changed records, 126 unverified records and 10 protected
conflicts. Those are map edits, not a count of newly constructed buildings.
These counts are a queue for confirmation, not permission to import deletions
or edit a race route. The archive, raw receipts and file hashes are retained
separately; this commit does not ship new map geometries.

For appearance/status cross-checks, ASIG's [2026 official orthophoto
catalog](https://geoportal.asig.gov.al/geonetwork/srv/api/records/88e20038-8763-4bb1-9118-afa411fbdeb2)
lists capture dates and coverage. Viewing an image does not establish a right
to distribute it, nor does an overhead view document the façade.
