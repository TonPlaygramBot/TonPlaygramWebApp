# Tirana 27 · Kuadri i parë i Career

Baza e provës është `5b71dbc4de1a8fd26d324a64c6043882eee76271`. Hyrja e provës është `/games/tiranastreets?mode=ai&activity=street-career`.

## Çfarë ruhet në pamje

- Për horizontin, Career zgjedh blloqe të indekseve sipas drejtimit të kamerës. Shader-i e vendos horizontin në skajin e largët, prandaj testi përdor vetëm katër anët e fushës së shikimit. Brezi i poshtëm i zhvendosur nga shader-i mbetet i plotë. Rendi i vizatimit ruhet në të dyja cilësitë. Indekset transferohen përsëri vetëm kur ndryshon përzgjedhja.
- Për kangjellat, kufijtë përfshijnë relievin. Për çdo vizatim ruhen pjesët brenda pamjes ose brenda vëllimit të hijes së diellit. Lista për të gjithë segmentin rikthehet në fund të vizatimit edhe pas një gabimi. Në mungesë të të dhënave për hijet ruhen të gjitha pjesët që hedhin hije.
- Te pemët e afërta, trungjet dhe kurorat që janë jashtë pamjes renditen të fundit. Kamera kontrollohet sërish në çastin e vizatimit, edhe pas kthimit të shpejtë midis dy përditësimeve. Hija vazhdon të përdorë të gjithë grupin.

Këto ndryshime aktivizohen nga `careerDetail` dhe `StaticCityView`. Nuk ka ndryshim te distancat e detajeve, rezolucioni, modelet, fizika apo kontrollet.

## Prova e kuadrit të parë

Chromium 156 me SwiftShader në Linux, portret me prekje të emuluar, raport pikselësh 1, grafika automatike dhe pamja e parë në këmbë. U paketua lokalisht hyrja reale `BlackwaterNovember.jsx` me esbuild dhe BrowserRouter, pa pjesën tjetër të aplikacionit. U fiksuan trafiku, moti dhe burimi i numrave të rastësishëm gjatë matjes. Numërimi i trekëndëshave përdor diferencën e `renderBufferDirect` për secilën kamerë. Thirrjet e vizatimit lexohen nga `renderer.info.render` për pamjen kryesore. Pamjet janë PNG nga kanavaca WebGL.

| Ekrani | Kamera para → pas | Hije para → pas | Thirrje të kamerës | Pikselë të ndryshëm |
|---|---:|---:|---:|---:|
| 390 × 844 | 2 097 577 → 2 011 309 | 752 787 → 720 207 | 771 → 766 | 0 |
| 360 × 800 | 2 041 174 → 1 954 810 | 752 727 → 720 147 | 755 → 750 | 0 |

Në 390 × 844 kursimi i kamerës ndahet në 34 656 trekëndësha të kodrave, 32 580 të kangjellave dhe 19 032 të pemëve. Kangjellat ishin jashtë të dyja pamjeve dhe jashtë hijes së diellit. Teksturat e raportuara nga Three.js ishin 134 në të dyja versionet. Krahasimi kontrollon kuadrin e parë, jo të gjithë qytetin gjatë lëvizjes.

## Koha deri në aktivizimin e kontrolleve

Koha është në sekonda nga nisja e navigimit deri te `simulation.resume()` me hyrjen aktive. Çdo hapje përdor një proces të ri shfletuesi. Në provën e parë kishte edhe punë paralele në host dhe versioni i ndryshuar përdorte ende një listë të përkohshme për pemët. Provat e tjera u kryen njëra pas tjetrës me listën e ripërdorshme në versionin përfundimtar.

| Prova | Para | Pas |
|---|---:|---:|
| 390 me procese paralele | 49,951 | 73,555 |
| 360 A | 54,096 | 50,675 |
| 390 B | 75,764 | 57,228 |
| 390 C | 58,350 | 62,535 |

Mediana e tri hapjeve të njëpasnjëshme me dy gjerësitë e ekranit ishte 58,35 s në bazë dhe 57,23 s pas ndryshimit. Një nga këto tri hapje ishte më e ngadaltë. Ngarkesa e makinës së përbashkët dhe radha e ngarkimit të aseteve ndryshojnë. Vetë përzgjedhja e gjeometrisë ndodh gjatë vizatimit. Këto prova mbështesin uljen e punës së vizatimit. Nuk provojnë përshpejtim të nisjes ose rritje FPS në telefon. Nuk u matën GPU fizike, koha p95 në lojë, Telegram WebView apo iOS.

Në një provë të veçantë me pemët e sheshit dhe Lanës, përpara mbërritjes së modeleve GLB, u kontrolluan katër drejtime te (0, 0) dhe dy te (0, 560). Për gjashtë pamjet së bashku, trekëndëshat e pemëve për kamerën ranë nga 705 222 në 534 102, ndërsa për hijet mbetën 219 120. Të gjithë bajtet RGBA të lexuar nga WebGL përputheshin.

## Kontrollet nga rrënja e projektit

```bash
node --test --test-concurrency=1 test/tiranaRegionalHorizon.test.mjs test/tiranaCityTerrain.test.mjs test/tiranaCityInfrastructure.test.mjs test/tiranaCareerTrees.test.mjs test/tiranaCareerFrameBudget.test.cjs test/tiranaMatureTreeRuntime.test.mjs test/tiranaRoadsideGuardRails.test.cjs test/tiranaSharedFoliage.test.cjs test/tiranaTreeLodHysteresis.test.cjs test/tiranaCityAssetStreaming.test.cjs
(cd webapp && node node_modules/vitest/vitest.mjs run --config vitest.navigation.config.mjs --maxWorkers 1 --minWorkers 1 --testTimeout 150000 --hookTimeout 150000 RegionalHorizon RailView StaticCityView StaticCityCulling StreamedStreetView RoadContacts reviewedBridgePaving pedestrianCoat)
webapp/node_modules/.bin/tsc --noEmit -p webapp/tsconfig.street-career.json
```

Kaluan 55 teste Node, 29 teste Vitest dhe kontrolli i tipeve. U plotësuan varësitë e mjediseve të izoluara të provës për kangjellat dhe pemët. Testi i kurorave kontrollon secilin nga katër ekzemplarët në tre grupe sepse dy silueta të largëta tashmë ndajnë gjeometrinë.

Paketimi i prodhimit me API-në e Vite dhe `build.write=false` përfundoi me 339 dalje, prej tyre 274 paketa kodi. U kontrollua krijimi i paketës së Career pa kopjuar dosjen publike. Nuk u ekzekutua zinxhiri i plotë i publikimit.
