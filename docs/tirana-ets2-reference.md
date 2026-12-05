# Tirana scenic fidelity: ETS2 reference, original implementation

Scope: the entire playable city in Tirana Streets and Tirana Racing. This is not a copy of the SCS map. Keep our real-world Tirana coverage, native game modes, mobile controls and original artistic assets.

## What the official material actually confirms

- SCS's [West Balkans cities showcase](https://blog.scssoft.com/2023/08/west-balkans-through-big-cities.html) names Rruga Teodor Keko and describes the city’s mountainous backdrop, mixed architecture and Parku i Madh with its artificial lake. It does not establish that every Tirana street or every Parku i Madh road is playable in ETS2.
- Use the published scenes to benchmark visual continuity, street scale, scenery hierarchy, materials, driving viewpoint and readable transitions. Keep each visual observation separate from claims about a real building or its dimensions.
- Derive features from separately sourced [OpenStreetMap](https://www.openstreetmap.org/copyright), attributed terrain data or independently licensed measurements/photographs; commission or create original art where no suitable licensed asset exists. Keep source date, license, author, derivative status and coverage. Do not import ETS2 code, models, textures, map layouts, signs, audio, or use their footage as in-game textures.

## Acceptance across the whole map

1. **Geography and relief:** one shared projection and elevation datum. Compare the public Teodor Keko corridor, the lake edge and the eastern skyline at real locations, then cover the remaining playable city by map cell. Unverified structures remain labelled as estimates. Bridge decks, ramps, tunnels, banks and water surfaces are checked separately, not draped blindly over the ground.
2. **Driver view:** preserve the existing cameras and controls. Check the road surface and collision on inclines, declines and crossfall, with unchanged camera settings. Use fixed positions, driving direction and time of day for before/after; test steering, braking, checkpoint clearance and camera occlusion without changing multiplayer timing.
3. **Whole streets, not prop counts:** assess contiguous road surfaces and markings, blocks and storefronts, native vegetation, wayfinding, terrain and skyline together. Check day, night and wet conditions; compare material scale and density against public references without reproducing proprietary artwork.
4. **Mobile QA:** document which cells and corridors have been checked; record device, frame-time percentiles and cold start, with matching portrait tours in both actual games. Mark offline or partial tests as such. Never present an isolated render as complete ETS2 parity.

The first engineering gate is shared road, ground and collision agreement without changing cameras or controls; wall, light and building appearance releases are separate. Candidate elevation remains opt-in and not deployed until bridges, water and crossing semantics are settled.
