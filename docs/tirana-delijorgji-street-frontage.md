# Rruga e Kavajës: Delijorgji street-facing façade

This pass changes the north-facing, street-side edge of [OSM way 659792494](https://www.openstreetmap.org/way/659792494) only. The previous model used a pale shell, regular balcony bays and continuous bands on this short face. The revised shared frontage uses a red-brick surface, a row of shaded single windows with pale shutters, and a separate row of balcony openings with pale lips, narrow dark metal railings and five sloped cloth awnings. Dimensions and the repetition at height are authored estimates. The other walls, neighbouring buildings, mapped height, footprint, road surfaces and collisions are unchanged. The original projected Elinikon opening is kept: no tenant, outdoor seating, hedge, entrance, curb or lane is added or moved.

## Evidence

- [Google Maps Street View, Omnipotent Tech panorama](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=41.32310%2C19.79465&heading=161&pitch=8): frontal exterior shows the brick wall and the two different vertical stacks above Elinikon. The attribution card shows June 2024 while the footer shows December 2023; the date is therefore not used as evidence of 2026 tenant or awning condition.
- [Panoramax, IrdiIs, 2026-02-24](https://panoramax.xyz/#pic=b5dfbfcb-3752-4330-84e9-d3d23651bada), CC BY-SA 4.0: confirms the brick-faced corner and the streetscape nearby, not the full upper face or individual shop openings. Trees, steps and hedge breaks are not mapped by this change.
- Placement and height are from the checked-in city data, © OpenStreetMap contributors, ODbL 1.0. No positions, dimensions, photographic pixels, logos or textures were taken from Street View or Panoramax. The one 64 × 64 repeating brick texture is generated locally.
- No claim that the whole Delijorgji complex, Kavaja corridor or present-day Tirana has been surveyed.

## Checks

Run `node webapp/scripts/verify-delijorgji-frontage.mjs` at the repository root. It checks both city world snapshots, correct host and edge, reversed winding, a misplaced edge and a neighbouring building rejection, preserved Elinikon mount, texture size, in-edge geometry and disposal. A portrait Chromium software-WebGL comparison uses the shared streamed building geometry (`MappedBuildingCells`) at the same camera, and the focused checks also cover the separate `ReferenceFacades` inspector. The brick has its own material; the trim joins the existing nearby merged trim batches. This is not a full game or physical phone performance test.
