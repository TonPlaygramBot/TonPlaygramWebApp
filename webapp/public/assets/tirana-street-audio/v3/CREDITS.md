# Tirana 27 contact variations

This optional bank contains nine original resyntheses of [CC0 material already in the v2 bank](../v2/CREDITS.md).

* Cloth derives from Kenney's [RPG Audio](https://kenney.nl/assets/rpg-audio), cloth3.ogg.
* Metal and glass derive from rubberduck's [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2), sfx100v2_metal_hit_02.ogg and sfx100v2_glass_01.ogg.

Run `python webapp/scripts/build-tirana-contact-foley.py` to rebuild. Scikit-learn fits a non-negative matrix factorization model locally for each texture. The script varies activation curves and the strength of individual components, reconstructs the waveform with iterative phase estimation, and writes one mono MP3 with three 360 ms slots per family. Each contains 310 ms of sound plus a gap. No training data from players, runtime ML library or external service is involved.

The browser requests this small file only on the first eligible nearby contact after audio unlock, unless the browser requests data saving. The base mix plays during the first fetch and on failure. Later contacts vary the second layer within the existing voice budget.
