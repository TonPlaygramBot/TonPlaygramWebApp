# Tirana Streets sound-effects bank (v1)

The game serves all four files itself. There is no Freesound account or CDN dependency at runtime. These are freely redistributable substitutes for the original Freesound shortlist; they are not those original files.

| Bank | Asset / creator | Original license and source |
| --- | --- | --- |
| stone-steps.mp3 | Fantozzi: Stone L1/R1/L2/R2/L3/R3, cut by qubodup | [CC0 at OpenGameArt](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) |
| sand-steps.mp3 | Fantozzi: Sand L1/R1/L2/R2/L3/R3, cut by qubodup | [CC0 at OpenGameArt](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) |
| vehicle.mp3 (0, 1.2, 4.2 seconds) | looneybits: door_opening, door_closing, generic_car_startengine_1 | [CC0 doors](https://opengameart.org/content/cardoorsfx), [CC0 ignition](https://opengameart.org/content/car-engine-start-01) |
| vehicle.mp3 (2.4, 3.0, 3.6 seconds) | Kenney: impactMetal_heavy_001, 003 and 004; metal Foley, not actual collisions | [CC0 Impact Sounds](https://kenney.nl/assets/impact-sounds) |
| traffic.mp3 | rubberduck: sfx100v2_loop_highway; generic road ambience, not recorded in Tirana | [CC0 100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) |

Binary copies were obtained on 2026-12-03 from public pinned redistributions checked against the creators’ original CC0 listings: [Fantozzi recordings](https://github.com/petroulacl/fps-asset-kit/tree/73776377d8ada6bdebd55222c089b35c713bec33/sfx/footsteps/Fantozzi-footsteps/ogg) and [vehicle and traffic clips](https://github.com/kaomei/stickman-video-director/blob/c52c8d1d54d12b16d22260a1b70a33e23c822a3c/skills/directing-stickman-videos/assets/b-audio-library/INDEX.md). [CC0 1.0 legal code](https://creativecommons.org/publicdomain/zero/1.0/legalcode). No request to download a login-protected source is made by the game.

Processing: downsampled to 24 kHz mono for effects and stereo for traffic; adjusted peak headroom and spaced effects on padded sprite slots. The road ambience was high-passed at 65 Hz and compressed to raise the bed without clipping. The shipped MP3 files are 216,680 bytes total, fetched only after unlocking game audio. Wet pavement uses the stone recordings with a darker mix, not separate wet-step recordings.

SHA-256 (final payloads):

- sand-steps.mp3: `92512fe75a49e75dc73d76ce4ba0f7d9480275608079df337a9fc262b17ab153`
- stone-steps.mp3: `e70ac63fd92f5d3ebdf0edb6931d93f90be52c8e8ae18df4bb9ba3202281f793`
- traffic.mp3: `d0241ead5ce3619be60949b2bb234f44ae0c144b2969d99085004fa3ebaa8d94`
- vehicle.mp3: `f49a61f12afba28f856a26c65a05c9a4bc7d0187e2fb27897ff71e69ccc7493c`
