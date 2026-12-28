# QA 171 · Asfalti dhe modelet statike

## 06 dhe 10 · Asfalti i Tiranës dhe Racing

Përpunimi jashtë lojës përdor [FastNoise Lite për JavaScript 1.1.1](https://github.com/Auburn/FastNoiseLite/blob/7ccfbc16eb1c932568f177d63a9ba51d89bbe516/JavaScript/FastNoiseLite.js), revizioni `7ccfbc16eb1c932568f177d63a9ba51d89bbe516`, [MIT](https://github.com/Auburn/FastNoiseLite/blob/7ccfbc16eb1c932568f177d63a9ba51d89bbe516/LICENSE). Skedari JS krediton Jordan Peck, kontribuesit dhe portimin nga snowfoxsh. Për lojën ruhet vetëm rezultati i gjenerimit.

`bakeAsphaltMask.mjs` kontrollon SHA-256 të burimit para importimit. Dy fusha OpenSimplex2S me fBm përdorin farat 171 dhe 1171, frekuencat 3,7 dhe 13, me përkatësisht tri dhe dy oktava. Përzierja e katër mostrave të zhvendosura barazon vlerën dhe pjerrësinë në skajet e kundërta. Skripti verifikon bashkimin në të dy boshtet. Për ta riprodhuar nga rrënja e projektit, ruaj skedarin JS të lidhur më lart pa ndryshime. Me kopjen vendore, kontrolli funksionon edhe pa rrjet.

```sh
node webapp/scripts/tirana/bakeAsphaltMask.mjs "$TMPDIR/FastNoiseLite.mjs" --check
```

Pa `--check` rigjenerohet `asphaltMask.generated.ts`. Të dhënat RG8 lineare 64 × 64 zënë 8 192 bajte para mipmap-eve, me SHA-256 `dbce1d021a86fb404843e860b9b95cacda2ae3c20c7782c8dadf4005f44b5345`.

- `applyStreetWeathering` dhe `applyRaceAsphalt` përdorin të njëjtin projeksion të rrotulluar në koordinatat XZ të hartës. Periudha është 16 m. Një lexim me gradientë eksplicitë ndryshon tonin e agregatit, ashpërsinë dhe buzën e riparimit. Nuk ka përpunim pikselësh në JavaScript gjatë kuadrit.
- Me WebGL2, highp, të paktën 16 njësi teksturash dhe hartën e ashpërsisë të pranishme, materiali merr një teksturë shtesë. Ajo lirohet me materialin. Pajisjet e tjera ruajnë funksionin analitik. Nuk ka kërkesë të re HTTP apo vizatim shtesë.
- Në qytet, gradienti i brezit jep largësinë në metra nga bordura. Në 42 cm e fundit dhe te fugat e riparimeve, shtresa shtesë e lagështisë ndjek ashpërsinë që vendos `CinematicAtmosphere` sipas `wetStreetPresentation`. Në mot të thatë kjo shtresë ka peshë zero. `getShadowMask()` zbut efektin në hije. Harta e hijeve përfshin strehët që hedhin hije dhe objektet e tjera të skenës, pra është një përafrim i mbulimit nga shiu. Kur hijet janë joaktive, mbeten kufijtë gjeometrikë dhe përjashtimet `covered`.
- Në Racing, filmi `rrWater` mbetet ndërhyrja e fundit në ashpërsinë e pellgjeve. `raceWetContact.mjs` vazhdon të furnizojë sinjalin e gomave dhe maskën e ujit. Nuk ndryshojnë koordinatat e vijave, lartësitë, fërkimi apo fizika.

Në provën e izoluar OpenGL ES 3.2 Mesa, funksioni real `tiranaAsphaltWear` u vizatua në një dritare 192 × 192, me origjinë (−1326, −1005) në Don Bosko dhe 3,125 cm për piksel. Pas zhvendosjes 1 m në X, ndryshuan 0 nga 30 720 pikselët e përbashkët RGBA. Pas rikrijimit të teksturës dhe programit u përputhën 36 864 pikselët. Kjo mat qëndrueshmërinë e maskës në tokë. Në të njëjtin kontekst u kompiluan veçmas shader-at fragment të Three.js për asfaltin bazë, asfaltin me maskë dhe veshjen e karriges. Prova përdori një dritë drejtimore me hije. Ngarkimi i plotë i sektorëve dhe ndriçimi i skenës kërkojnë provë brenda lojës.

## 09 · Modelet statike

U lexuan [gltfpack](https://github.com/zeux/meshoptimizer/blob/b22872835dbabc56a6e4a366ea9917f62b7daf1a/gltf/README.md) dhe [API-ja JS](https://github.com/zeux/meshoptimizer/blob/b22872835dbabc56a6e4a366ea9917f62b7daf1a/js/README.md) në revizionin `b22872835dbabc56a6e4a366ea9917f62b7daf1a` (v1.1.1, [MIT, Arseny Kapoulkine](https://github.com/zeux/meshoptimizer/blob/b22872835dbabc56a6e4a366ea9917f62b7daf1a/LICENSE.md)). Provat përdorin paketën ekzistuese `meshoptimizer@1.1.1` dhe dekoderin e Three.js. Hash-et Git të kopjeve vendore të koduesit dhe thjeshtuesit përputhen me skedarët në atë revizion, përkatësisht `85b24c8bc0cb08955965ac66eeaf4ccc7203ccbf` dhe `ff40e74c25736a447c2c2d4f96127d5e30b00ff4`.

```sh
node webapp/scripts/tirana/measureStaticModels.mjs
node --test test/arenaChairNormals.node.mjs test/arenaFurniture.node.mjs
```

Ndërtesa e Don Boskos `completion-449517261.glb` ka gjashtë pjesë statike. Për arenat u eksportua përkohësisht karrigia `club` nga `buildArenaChair`, që përdoret në Checkers, Chess, Murlan, Texas dhe Ludo. Temat standarde thërrasin këtë funksion edhe kur ekziston një URL e vjetër për SheenChair. GLB-ja e karriges me normalet origjinale Float32 përdoret vetëm për krahasim.

Skripti `optimize-tirana-glb.mjs` mbishkruan hyrjen. Prova e thërret vetëm mbi kopje të përkohshme, me objektiv 50% të trekëndëshave dhe `LockBorder`. Prova tjetër kodon pa humbje me `EXT_meshopt_compression` v0. Krahasohen emrat, nyjet, transformimet, materialet dhe atributet. Pas dekodimit pa humbje kontrollohet barazia e çdo vlere dhe indeksi.

| Modeli | Varianti | Bajte GLB | Trekëndësha | Mediana në ms | Pikselë të ndryshuar, dy pamje |
|---|---|---:|---:|---:|---:|
| Don Bosko | Origjinali | 5 410 276 | 87 580 | 1 052,864 | 0 / 0 |
| Don Bosko | LOD 50% | 5 750 420 | 87 580 | 503,364 | 0 / 0 |
| Don Bosko | Pa humbje | 2 972 276 | 87 580 | 144,044 | 0 / 0 |
| Karrigia | Origjinali | 79 172 | 2 660 | 41,845 | 0 / 0 |
| Karrigia | LOD 50% | 49 828 | 1 330 | 8,702 | 509 / 8 |
| Karrigia | Pa humbje | 46 308 | 2 660 | 57,938 | 0 / 0 |

Koha përfshin `GLTFLoader.parseAsync` nga memoria në Node 24, nëntë matje pas dy ngrohjeve. Makina ishte e ngarkuar me procese paralele. Për shembull, mediana e ndërtesës origjinale në një ekzekutim tjetër ishte 544,146 ms. Këto matje nuk provojnë përshpejtim në telefon. Siluetat u rasterizuan në CPU me 720 × 1280 pikselë, me kamerën në këmbë 74° në largësi 62 dhe 175 m, dhe me kamerat e Checkers përballë dhe nga lart. Rezultati mat mbulimin e modelit të izoluar.

**Vendimi.** LOD-i i ndërtesës rriti madhësinë pa kursyer trekëndësha. LOD-i i karriges preku siluetën. Një provë paraprake me kopjen e SheenChair përgjysmoi edhe etiketën nga 128 në 64 trekëndësha. Këto dalje u hodhën poshtë. Kompresimi pa humbje i ndërtesës kurseu 45,1%, por konsumuesi i drejtpërdrejtë `NeighbourhoodLayer` përdor `new GLTFLoader()` pa dekoder. `CityAssetLoader` e instalon dekoderin, ndërsa `loadRacingKartAsset.ts` e instalon shprehimisht te `loadRacingTuri`. Disa rrugë ngarkimi në arena përdorin po ashtu ngarkues të thjeshtë. GLB-të ekzistuese mbetën të paprekura.

Në lojë, vetëm normalet e karriges paketohen si numra të plotë 16-bitësh të normalizuar, pas llogaritjes në Float32. Gabimi maksimal i çdo përbërësi është 0,5 / 32767. Ruhen UV-të, indekset, dimensionet, mbështetja në dysheme dhe dy vizatimet. Shkëlqimi i veshjes ndjek qepjet dhe bordurat e ngritura sipas tonit ekzistues të kulmeve. Tri stilet kursyen rreth 10,8% të bajteve të gjeometrisë së përbashkët për model.

| Stili | Para | Pas |
|---|---:|---:|
| club | 75 800 | 67 640 |
| studio | 50 688 | 45 216 |
| classic | 43 568 | 38 864 |

Kaluan të 11 testet e karrigeve dhe mobilieve. Kaluan gjithashtu të 26 testet Node për rrugët, përfshirë kontrollin e kryqëzimeve në 80 sektorë. Për ta përsëritur këtë grup nga rrënja e projektit përdoret komanda e mëposhtme.

```sh
node --test --test-concurrency=1 test/tiranaAsphaltWear.test.mjs test/tiranaDistrictStartup.test.cjs test/tiranaRuralRoadBudget.test.cjs
```

Kontrollet e materialeve në Vitest gjenden në `asphaltMask.navigation.test.ts`, `curbScanMaterial.navigation.test.ts` dhe `RoadExposure.navigation.test.ts`.

Në Vitest kaluan 17 kontrolle të ndryshme. `RoadExposure` kaloi 5 nga 5 në konfigurimin standard. Ngarkimi fillestar i `centralWorld.mjs` kaloi afatin e komunikimit me procesin e Vitest. Në riprovë, me një proces të vetëm dhe import të drejtpërdrejtë ESM të `world.mjs` dhe `centralWorld.mjs` pa zëvendësuar të dhënat, kaluan 9 nga 9 për bordurat dhe 3 nga 3 për maskën.
