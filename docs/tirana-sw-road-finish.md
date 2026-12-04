# South-west Tirana: tagged road material handoff

This is the first SW scenery batch, not a survey or an ETS2 asset import. The assignment uses the canonical world projection and the segment midpoint (x < -1400 m, z >= 400 m). Inputs are the exact game's retained OpenStreetMap way IDs and surface tags, © OpenStreetMap contributors / ODbL-1.0. The project archive attribution remains authoritative; see [ODbL notices](../webapp/src/games/tirana-city-source/DATA-LICENSE.md) and [OpenStreetMap copyright](https://www.openstreetmap.org/copyright). No imagery, meshes, or textures were extracted from Google or ETS2.

The data selector requests the existing concrete-tone (12) or compacted mineral-tone (17) visual treatment only when the entire existing road row qualifies. These are stylized shader treatments on existing art, not new scans or exact material surveys. It excludes sidewalks, bikes, bridge/tunnel/layer, covered roads, fords, private or restricted approaches, unknown/gravel/paving-stone/asphalt tags, non-OSM records, and routes outside its assignment.

## Integration and evidence

Import `southWestRoadFinish` into shared corridor selection and use it only as a fallback after all existing special-site, named and positive palette assignments (for example final `return family || southWestRoadFinish(road, sidewalk)`). That renderer line is deliberately not changed here. No runtime change, camera/control/physics change, deploy, visual proof or mobile test in this draft.

At base 875a24c, both current world modules yielded exactly the same 1,902 unique eligible road-segment IDs from 596 OSM ways in 38 500m cells (29,956 m aggregate segment length): 997 tagged concrete, 905 compacted, with one overlapping already-styled segment excluded. Fejzi Hoxha, Çeta e Pezës and Haki Stërmilli have eligible segments, not blanket styling. Four tests checked tagged class, exclusions, zone boundaries, exact game-world parity and prior authored priority. Retain conservative treatment and validate joined seams in dry/wet WebGL before a release.
