# Taivani · Ndriçimi i fasadës natën

**Status:** vetëm kandidat për rishikim; jo main, jo LIVE.

**Referenca vizuale:** [Taiwan park at Tirana, Afiller329](https://commons.wikimedia.org/wiki/File:Taiwan_park_at_Tirana.jpg), 26 shtator 2026, 19:02, CC0. Fotoja tregon dy vija të kuqe të ndriçuara në skajet e brezit të lakuar dhe kupolën blu. Fotoja nuk përfshihet në aplikacion, nuk përdoret si teksturë. Forma e saktë e fasadës, instalimi elektrik dhe përmasat nuk janë matur. Ruhet interpretimi ekzistues i objektit OSM 236569963.

Vetëm brezat e lakuar të Taivanit marrin dy fasha të holla emetuese. Kupola ka material të izoluar nga dritaret e zakonshme. Drita ndizet/zbutet sipas orës ekzistuese të qytetit; ditën fasha nuk vizatohet. Pa drita dinamike, tekstura, rrjet ose gjeometri të re për ndërtesat e tjera. Nuk ndryshon harta, lartësia, kolizioni apo mekanikat e lojës.

## Verifikimi vizual lokal

Të njëjtat koordinata dhe kamera, të njëjtat drita dhe materialet e tjera, WebGL2 / Chromium SwiftShader. Pamje e izoluar e shtresës reale `ReferenceFacades`:

| Para | Pas |
| --- | --- |
| ![Para](before.png) | ![Pas](after.png) |

Pamje nga `CityRenderer` real, me `careerDetail=true` dhe scenery-only, në orën e simuluar 22:00. Jo ndeshje Career, jo telefon fizik dhe jo build i plotë. Nëntë kërkesa lokale për asete ndihmëse dhanë 404 në të dyja provat (materiale suvaje/bari/dërrasa dhe dekor i kullës së sahatit); asetet e jashtme u bllokuan në këtë provë. Nuk pretendohet se qyteti i plotë ka ngarkuar.

| Para | Pas |
| --- | --- |
| ![Para në renderer-in e qytetit](city-before.png) | ![Pas në renderer-in e qytetit](city-after.png) |

## Matje

- Shtresa e izoluar, ditë: 6 draw calls / 4,257 trekëndësha në të dyja versionet. Dy kënde, 844×520, pikselët identikë ditën.
- Shtresa e izoluar, natë: 6 → 7 draw calls; 4,257 → 4,493 trekëndësha (+236).
- Renderer-i i qytetit, natë, cilësia battery: 204 → 205 draw calls; 328,638 → 328,874 trekëndësha (+236); gabim GL 0. Kutia e objektit mbetet e pandryshuar; në skenën e krahasuar ndryshimet janë brenda zonës së këtij objekti.
- Këto janë numërime renderimi, jo FPS të matur në Galaxy S25 Ultra.

## Teste

```
node --test test/tiranaCentralArchitecture.test.mjs
npm --prefix webapp run test:navigation -- CentralArchitecture BoulevardFronts CommercialExteriorGlass MondialSoffitLighting
```

4/4 Node dhe 12/12 Vitest kaluan. Kontrolli i gjerë i dosjes `tirana-city-source`: 70/74 kaluan. Katër dështimet e njëjta u riprodhuan në main `839305d7` pa ndryshimet: ShopAtlas (2 rezultate të pambuluara), HousingWest (96 kundrejt 95 hyrjeve), HousingEntrances (224 kundrejt 222 hyrjeve). Këto nuk u ndryshuan ose anashkaluan. Lint-i i fokusuar nuk nisi (eslint mungonte në checkout-in e pjesshëm). CI GitHub dhe build-i i plotë mbeten të paverifikuara. Mbetet të provohet rruga normale Career, teksturat e plota dhe pajisja fizike.

Mos bëni merge/deploy derisa të kalojnë të gjitha portat e publikimit. Rikthimi: riktheni commit-in e këtij PR-je; nuk ka migrim të dhënash ose asetesh.
