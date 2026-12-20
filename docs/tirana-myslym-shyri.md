# Myslym Shyri cycle track and canopy

Tirana 27 and Tirana Racing use the same street detail and mature tree layers. The previous cycle pass relied on independently traced paths and painted lanes. Myslym Shyri has a track specified on the right of four streets in the source data. A separately traced cycle centreline was absent there.

## Source and limits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. The local [Geofabrik Albania extract](https://download.geofabrik.de/europe/albania.html) has replication time 2026-12-12 21:21:21 UTC and SHA-256 `93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf`.

| OSM way | Version | Matched road segments | Approximate centreline length |
| --- | ---: | ---: | ---: |
| [457933456](https://www.openstreetmap.org/way/457933456/history) | 14 | 9 | 189 m |
| [173691260](https://www.openstreetmap.org/way/173691260/history) | 33 | 17 | 508 m |
| [458689204](https://www.openstreetmap.org/way/458689204/history) | 17 | 6 | 298 m |
| [674375241](https://www.openstreetmap.org/way/674375241/history) | 14 | 4 | 60 m |

All four ways carry `cycleway:right=track` and `oneway=yes`. Node order runs east. [457933451](https://www.openstreetmap.org/way/457933451/history) v28 continues east with `share_busway` and gets no dedicated track. The approximately 1,054 m total is the road length before clipping for crossings and other obstacles.

The geometry uses exact, directed matches to the 6.2 m game road, from node 4539917009 to 4539916527. The track width of 1.38 m and 4.1 m right offset fit the existing game apron. Side, one-way road and extent are mapped. Offset, width, one-way bicycle operation, asphalt finish, green colour and stencil style are rendering assumptions. No changes are made to the road graph. A mismatched segment or an existing cycle owner for the same way suppresses the projection. The independent cycle registry stays separate.

The canopy check used [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) on 15 December 2026. Fourteen tiles at zoom 18 were reviewed along the corridor. Capture dates were unavailable. The imagery supports a dense tree canopy interrupted by junctions. It cannot establish precise trunks, tree counts, species or today's appearance. The 107 verge placements are estimates within canopy areas, spaced by at least 8.8 m, with room for the cycle strip. The model has 59 on the northern side and 48 on the southern side. No aerial photographs or textures are included in the game.

## Checks

The street compiler reserves projected cycle widths alongside its other path masks. Eleven estimated lamp bases and two estimated hydrants intersected the new strip and were omitted. The existing mapped lamp, rack and tree inventories are unchanged. The shared cycle mesh builder clips crossings, side streets, structures, transit stops and race ribbons. The shared canopy system owns the added trunks and their existing distance tiers.

In the full-world geometry test without a racing exclusion, the new track generated 455 tiles and 950 triangles. Another 91 tiles were skipped. The existing edges remain in place. The apron has insufficient spare clearance for a second row of raised edging. The smallest centre-to-centre distance between two added trunks is 8.99 m. Every added trunk centre clears the track edge by at least 1.68 m. The canopy placement check reserves a 4 m radius around the original direction sign positions and 3 m around the original street name, junction and urban sign positions.

- Run `node --test --test-isolation=none test/tiranaMyslymTrack.test.mjs test/tiranaStreetFixtureClearance.test.mjs test/tiranaDistrictCycleways.integration.test.mjs` for direction, clearance, rendered geometry and ownership.
- Run `npm run test:navigation --prefix webapp -- CentralCycleways.navigation` for streaming and disposal.
- For an east-facing comparison, position the camera at local metres `[-797, 2.35, 349.8]`, look at `[-775, 1, 345.6]` and set vertical FOV to 54°. Heights are relative to terrain at the target.

During the street-level inspection four direction boards, three street
names and four other traffic signs had supports over the new strip.
The shared scene now offsets those mounts towards the outer verge before
race exclusions and indexing. Two-post boards reserve both feet. This
keeps the street name, direction and source anchor unchanged. Fourteen
estimated tree locations were adjusted for the space around signs.

## Tirana 27 street-reference material pass

The [13 February 2026 street-level view](https://panoramax.xyz/#pic=08e37b49-11a0-4f6b-a63b-35c75979ef85) shows a dark neutral cycle surface, not the green artwork assumption. The [adjacent view](https://panoramax.xyz/#pic=5ecea06e-b8c6-4fd7-89ad-25d9bc3a25f4) supports this location but is partly obscured. This visual-only opt-in changes the asphalt finish just on the existing `173691260:3` and `:4` projection (node pairs `1854612499→11106084034→6882923945`), not the rest of the way. Original marking layout, UVs, cutouts, width, geometry and draw grouping remain unchanged; shared/default and Racing routes keep the original finish. No source pixels are redistributed.
