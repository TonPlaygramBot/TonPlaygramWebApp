# Tirana 27 · Dyqanet dhe lëvizja në këmbë

Krahasimi nis nga `4a733b93`. Të dhënat e vendeve vijnë nga regjistri ekzistues i lojës, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Janë ruajtur emrat, hyrjet dhe shenjat e personalizuara. Mobilimi është një interpretim sipas aktivitetit të biznesit. Planimetritë dhe mallrat e dyqaneve reale nuk janë verifikuar nga fotografitë e tyre.

## Nga e njëjta kamerë

Këto janë pamje të regjistruara në Chromium me WebGL në softuer. Për krahasim u thirrën drejtpërdrejt komponentët e lojës me të njëjtën kamerë dhe ndriçim. Fasadat përdorin `StreetLifeLayer` në 840 × 600, me kufi të largët 13 m për të izoluar hyrjen. Ambientet përdorin skenën e vizitës në 390 × 844 dhe pozicionin (0.08, 1.56, 2.1). Këto pamje matin komponentët veçmas nga ngarkesa e qytetit të plotë.

| Vendi | Para | Pas |
| --- | --- | --- |
| Bar Foster · mesditë | ![Tabela e parë](foster-base.webp) | ![Tabela e vizatuar në afërsi](foster-new.webp) |
| Optika Tirana · ora 19 | ![Optika më parë](optika-base.webp) | ![Optika me shkrimin e ri](optika-new.webp) |
| Le Blanche · banaku | ![Banaku më parë](le-blanche-base.webp) | ![Raftet dhe paketimet](le-blanche-new.webp) |
| Spar Express · kasa | ![Marketi më parë](spar-base.webp) | ![Marketi me rafte të mbushura](spar-new.webp) |

## Çfarë ndryshoi

- Në Career, deri në katër tabela të afërta marrin shkrim me rezolucion më të lartë. Një teksturë 512 × 384 përgatitet vetëm kur kërkohet, afërsisht 1 MiB RGBA8 me mipmaps. Nga larg ose në profilin ekonomik mbetet shkrimi bazë. Mungesa e logos ruan tabelën ekzistuese. Një përditësim i pandryshuar nuk kërkon ridërgimin në GPU të matricave, ngjyrave apo koordinatave UV të dyqaneve.
- Materialet dhe mobiliet e ambienteve ngarkohen me vizitën. 3 137 nga 3 177 ambiente kandidate ndryshuan në auditin e gjeometrisë. 221 përputhjet ekzistuese me vitrinat e identifikuara mbeten aktive. Auditi nuk vërteton që çdo derë arrihet nga rruga.
- Animacioni përdor zhvendosjen e lejuar nga përplasjet. Kalimet në ecje, vrap e ndalim dhe reagimi i trungut varen nga koha e kaluar. Animacionet e përbashkëta prekin edhe skenat që përdorin të njëjtat klipe. Pamja, përmasat dhe skeleti i Turit mbeten të pandryshuara.
- Në Career solo, me kufi mbi 60 FPS dhe pas katër kuadrove të shpejta, kamera dhe trupi ndjekin të njëjtin segment të fundit të konfirmuar nga fizika. Vonesa e paraqitjes është deri në një hap fizik (16,7 ms). Nuk parashikohet pozicion përtej pikës së arritur. Shkëputjet, ndërveprimet dhe kalimi në mjet ndërpresin interpolimin. Simulimi vazhdon në 60 Hz. Kufiri standard mbetet 60 FPS.
- Lexuesi i përbashkët i modelit GLB kontrollon 12 bajtët e parë dhe kopjon të dhënat në buferin përfundimtar. Ruhet kufiri 24 MiB. Nuk mbahet më një listë me gjithë pjesët e shkarkimit gjatë krijimit të një kopjeje të dytë.

## Matjet

| Prova | Para | Pas |
| --- | ---: | ---: |
| Mesatarja e trekëndëshave të mobilieve për ambient | 10 749 | 13 438 |
| Maksimumi i trekëndëshave të mobilieve | 20 446 | 21 514 |
| Maksimumi i grupeve statike për ambient | 10 | 10 |
| Thirrje vizatimi, Foster / Optika / Masati / Spar, vitrinat | 16 / 14 / 14 / 13 | 16 / 14 / 14 / 13 |
| Thirrje vizatimi, Le Blanche / Spar, brenda | 19 / 17 | 19 / 17 |
| Përditësimi i dytë pa ndryshime i 96 instancave, matricë + ngjyrë + UV, bajtë të kërkuar nga kodi | 8 832 | 0 |
| Kuadro të përsëritura gjatë 2 s lëvizjeje me shpejtësi konstante në 90 Hz të simuluara | 60 / 180 | 0 / 180 |
| Diferenca maksimale e fazës në fund të 3 s ecje, vrap dhe sprint, ndërmjet 30, 60, 90 dhe 120 Hz | 3,625% e ciklit | 0,0874% e ciklit |

Pozicionet e majave të këmbëve në klipin Hija ndryshuan deri në 2,29 mm kundrejt provës në 30 Hz në pikat e kampionimit të tri sekondave. Kjo mat qëndrueshmërinë ndërmjet frekuencave. Nuk mat rrëshqitjen absolute të këmbës mbi tokë. Përditësimi i kursyer i buferëve mat intervalet e kërkuara në Three.js. Krahasimi në pajisje fizike për CPU, GPU, kohën deri në kontrollin e parë, FPS dhe p95 mbetet i hapur.

## Kërkimi para zbatimit

- [NVIDIA RTX Remix](https://www.nvidia.com/en-us/geforce/rtx-remix/) kombinon rritjen e rezolucionit të teksturave me përgatitjen e hartave të materialeve. [Real-ESRGAN](https://arxiv.org/abs/2107.10833) trajton restaurimin e detajeve të degraduara. Për tabelat ku teksti dhe logoja ekzistojnë, rivizatimi nga burimi ruan drejtshkrimin dhe konturet.
- [Intel Labs, Enhancing Photorealism Enhancement](https://isl-org.github.io/PhotorealismEnhancement/) studion përmirësimin e kuadrove me të dhëna nga renderimi. Në telefon detajet e kësaj prove qëndrojnë të lidhura me gjeometrinë dhe materialet. Kjo shmang një përpunim shtesë të çdo kuadri.
- [Ubisoft La Forge, Learned Motion Matching](https://www.ubisoft.com/en-us/studio/laforge/news/6xXL85Q3bF2vEj76xmnmIu/learned-motion-matching) shpjegon përzgjedhjen dhe vazhdimësinë e lëvizjes. Këtu u kalibruan klipet ekzistuese, fazat dhe përzierja e pozave.

Këto projekte u studiuan si referenca. Asnjë model AI nuk u trajnua ose shtua në aplikacion.

## Riprodhimi

Hap `/games/tiranastreets?mode=ai&activity=street-career`. Provo në këmbë në të treja kamerat, ndrysho kufirin nga 60 në 90 FPS dhe kontrollo kthimin pas pauzës. Afrohu te tabela e Bar Foster (node/4406511693) në mesditë ose te Optika Tirana (node/4192480800) në mbrëmje. Vizito Le Blanche (node/3508550545) dhe Spar Express (node/4549925244). Kontrollo banakun, rrugën e lirë drejt daljes dhe rikthimin në rrugë.

```sh
node --test test/tiranaCareerAppearanceGate.test.mjs test/tiranaCareerPlayerWarmup.test.mjs test/tiranaCareerFrameBudget.test.cjs test/tiranaControls.test.mjs test/tiranaLanaRuntimeReset.test.mjs test/tiranaGroundMotionEntry.test.mjs test/tiranaTuriGroundCadence.test.mjs
npm --prefix webapp run test:navigation -- BusinessInterior TradeRooms ShopFinish LocalShop CloseShopSigns retailBatches businessSignLighting retailStreet genericFasciaText --maxWorkers=1 --minWorkers=1 --testTimeout=120000
cd webapp
./node_modules/.bin/vite-node scripts/tirana/auditCareerRooms.ts --rows
./node_modules/.bin/vitest run --environment node --maxWorkers=1 --minWorkers=1 --testTimeout=95000 FootPresentation StreetRendererProjection FirstPersonBody.groundMotion turiMomentum turiMotionFade
```
