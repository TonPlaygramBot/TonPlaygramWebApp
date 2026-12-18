# Five reviewed Tirana corners from the Codex city work

This is a narrow port of reviewed fronts from #26693 and #26700, plus the
close-front battery queue from #26696, onto main. The wider #26676 branch mixes
city assets with Career, Battle Royale, Racing and Revolucion changes and is
not included. These five original OSM footprints retain all XY coordinates
and untouched ground-level fronts. Paired February and March 2026 street views support
conservative visible storey counts and exact authored upper-facade edges.
Original facade geometry, not photographs, ships in the app.

| Location | OSM way/version | Authored edges | Street reference |
|---|---|---|---|
| Rruga Sokrat Miho | 732730001 v2 | 0, 3 | [Frame](https://panoramax.xyz/#pic=60deab8d-e639-4eae-8240-b06c9a71fa1b) |
| Gjergj Bubani / Robert Shvarc, Selitë | 424832544 v5 | 10, 11 | [Frame](https://panoramax.xyz/#pic=30e9399c-4a5b-4a54-a38f-225a4d000edf) |
| Todi Shkurti | 1268839477 v1 | 1 | [Frame](https://panoramax.xyz/#pic=810b8f77-0d60-4e18-a4a9-712f62f2b140) |
| Petro Nini Luarasi | 1210708944 v1 | 3 | [Frame](https://panoramax.xyz/#pic=49dc19ea-d5ae-43b9-922e-920424f31aa0) |
| Don Bosko | 1185063314 v2 | 4 | [Frame](https://panoramax.xyz/#pic=f7ffbfc3-fd5d-4f59-94bf-f4a031ada0b0) |

Exact archived outline, untagged height and expected use guard the observations.
A source material or paint tag takes priority and prevents authoring trim.
The five reviewed heights reach shared renderer and collision consumers via
their existing height resolver. Templates reuse the existing trim and window
batches. Battery quality may promote one preexisting detail cell near the
walker's current authored wall; it does not add a render radius or queue budget.
