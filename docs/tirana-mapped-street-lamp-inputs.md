# Tirana source-mapped street-lamp inputs

This review dataset is not mounted or displayed by either game. Its 1,363 public OSM `highway=street_lamp` nodes are exact source mappings projected into shared Tirana game coordinates, not a complete or current municipal survey. This derived geographic database is under ODbL 1.0, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), from the pinned urban archive acquired 2026-09-12. No third-party photo bytes are included.

Rows are sorted by numeric OSM node ID. Explicit LED/mount/metre-height descriptors are sparse (143 tagged 5 m/LED/pole, two additional electric lamps); null is unknown, not an observed pole style. Geographic tags do not establish head count, brightness or appearance. Any runtime use must check collision clearance, duplication, suitability and current condition; do not infer current installation or attach a décor class from `height` alone. The currently shipped renderer's inferred street spacing is a different source.

Regenerate from repository root:

```sh
python webapp/scripts/build-tirana-mapped-lamps.py assets-source/tirana-urban webapp/src/games/tirana-environment/mappedStreetLampInputs.json
```

Expected JSON SHA-256: `6a51e401a0810d5d25db5fde73eb1cbc5e02b6a0361e5932c077dda40df5855c`. The compiler checks every compressed part and requires the exact source hash and shared map datum.

## Visual reference notes (not placement data)

- [May 31, 2023 Dëshmorët e Kombit by BBB2021](https://commons.wikimedia.org/wiki/File:Tirana_Bulevardi_D%C3%ABshmor%C3%ABt_e_Kombit.jpg) shows a silver tapered shaft and a radial crown with eight arms and dark oval luminaires at the Lana crossing. The camera is not a surveyed lamp point; the closest archive lamp is over 80 m away, so the pictured lamp has not been georeferenced.
- [James Clark's eastern Lana river-path photo](https://www.nomadicnotes.com/notes-on-tirana/) (October 17, 2021 capture / January 2022 public article) shows lower dark twin tapered glazed lanterns with an ornate shaft. It is not representative of every Lana corridor; no nearby mapped archive match was established.
- [Myslym Shyri photograph](https://www.merrjep.al/njoftim/shes-dyqan-ne-rrugen-myslym-shyri-tirane/11745839) (May 2024 upload) shows a lower disc-shaped fixture with design details occluded. [Tirana Ecën, 2024, p.29](https://tirana.al/uploads/2024/4/20240417132657_2024-04-tirana-ecen-walking-tirana-policy_compressed.pdf#page=29) identifies Hoxha Tahsin, Bardhyl and Luigj Gurakuqi as already having LEDs; its frequent spacing and brightness figures are policy recommendations rather than mapped positions.
