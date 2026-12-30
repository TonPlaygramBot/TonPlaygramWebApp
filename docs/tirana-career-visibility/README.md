# Tirana 27 · Drita dhe vizatimi në Career

Baza e provës është `c9aa0067`. Rruga lokale është `/games/tiranastreets?mode=ai&activity=street-career`. Matjet më poshtë janë për shtresa të veçanta. Ato nuk duhen mbledhur ose kthyer në FPS të lojës.

## Ndriçimi i kafeneve

| Sophie para | Sophie pas |
|---|---|
| ![Pamja e mëparshme nga hyrja](sophie-before.png) | ![Banaku, raftet dhe tapiceria pas ndryshimit](sophie-after.png) |

Pamje WebGL të `BusinessInterior`, me kamerë të njëjtë në 844 × 390. [Referencat e ambienteve](../tirana-career-cafe-performance.md) përshkruajnë detajet e konfirmuara dhe interpretimet artistike. Mobilimi, dyert, personazhet dhe ngjyrat e zgjedhura për lokalet mbeten të njëjta.

Në hyrje krijohet një teksturë lineare RGBA8 prej 128 × 128 pikselësh me katër zona për dritën mbi sipërfaqet horizontale, raftet anësore, banakun dhe qepjet e sediljeve. Përllogaritja varet nga pozicioni i llambave dhe niveli i natës. Përafrimi përdor dritën ekzistuese të dhomës për reflektimet në lëvizje. Tekstura zë 64 KiB, nuk shkarkohet dhe lirohet kur lojtari del.

U krahasuan Harli, Sophie, Mulliri dhe Mon Chéri nga hyrja, në portret, anash tavolinave, në mbrëmje, nga afër banakut dhe drejt daljes. Në 24 çiftet e pamjeve me Chromium dhe SwiftShader u regjistruan 425 thirrje vizatimi në secilin version. Hijet e kontaktit rritën totalin nga 483 804 në 484 212 trekëndësha (+0,084%). Afërsia me banakun dhe arritja e daljes u ruajtën.

## Rrugët, hijet dhe personazhet

| Shtresa | Prova | Rezultati |
|---|---|---|
| Ndërtesat qendrore | Tetë grupe reale të `CityRenderer.buildBlocks` në Node me trajektore të kontrolluar prej 180 kamerash, 390 × 844, FOV 74°. | Me hijet High, mesatarisht 43 356 → 7 891 trekëndësha për pamje. Balanced 43 356 → 7 537. |
| Asfalti dhe shtigjet | `UrbanRoadCells` dhe `CityRelief` në sektorin 0:0 me materialet pa ngarkimin e teksturave. Dy drejtime në 390 × 844, një pamje në 360 × 800 dhe një në 844 × 390. | 113 365 → 47 111 trekëndësha dhe 90 → 84 thirrje vizatimi gjithsej. Zero pikselë RGBA të ndryshëm. |
| Tetë këmbësorë | Modelet GLB në `SharedHumans`. 44 hapa simulimi me 1/90 s secili. Katër pamje horizontale dhe një vertikale në WebGL. | Në pamjet e plota, ngarkimet e matricave të kockave ranë nga 68 në 8 për kuadër, ose nga 435 200 në 51 200 bajt. Në portret 11 → 2. Të pesë çiftet e pamjeve dolën identike. |

Për muret ruajmë bashkimin e fushës së kamerës dhe të dritës së diellit. Ndërtesat pas shpinës së lojtarit vazhdojnë të hedhin hije. Kur nuk njihet burimi i hijes përdoret i gjithë grupi. Në shtresën e rrugëve, vetëm normalet e sheshta (0, 1, 0) përdorin bajte të normalizuara. Pozicionet dhe normalet e shpateve mbajnë saktësinë e mëparshme. Përzgjedhja kërkon memorie shtesë për kufijtë dhe indekset. Indekset e plota rikthehen pas vizatimit dhe selektori lirohet me sektorin.

Çdo këmbësor ruan pozën individuale. Vetëm pjesët e një modeli me kocka dhe matrica të njëjta ndajnë teksturën e skeletit. Rruga e duarve bosh anashkalon kërkimin e objekteve për t'u mbajtur. Testet përfshijnë kalimin te një objekt në dorë, spërkatjen dhe kthimin te duart bosh.

Në mostrën me 455 grupe rrugësh, normalet ranë nga 12 018 132 në 3 004 533 bajt për kopje. Filtrimi shtoi 5 056 978 bajt në vargje të tipizuara dhe rreth 2,2 MB në memorien JS gjatë provës në Node. Në trajektoren me 80 pozicione në 390 × 844, selektori kërkoi mesatarisht rreth 40 kB përditësime indeksesh për kuadër. Këto kosto varen nga sektorët aktivë dhe lëvizja e kamerës.

Për të kontrolluar hijet në WebGL, përdorëm dy kopje të pavarura të tetë grupeve të mureve, një material standard, një sipërfaqe që merr hije dhe relievin e lojës. Të pesë çiftet në portret dhe horizontalisht dolën identike. Për këtë krahasim kopjet duhen mbajtur të ndara sepse rikthimi i indekseve në JavaScript pas vizatimit nuk rivendos të dhënat në GPU. Kur lojtari kthehet, kostoja e përditësimit të indekseve varet nga pjesa e rrugës që hyn ose del nga pamja.

## Kuadri i parë në bulevard

Rruga e aplikacionit u hap lokalisht me komponentin `BlackwaterNovember` të paketuar me esbuild. Për krahasim fiksuam trafikun, orën 16:34, motin e kthjellët dhe pikën e nisjes (88,063 m, 495,496 m). Matëm vizatimet WebGL të kuadrit të parë të botës në 390 × 844, përpara lëvizjes së lojtarit. Pamjet paraqesin kanavacën 3D pa ndërfaqen HTML. Krahasimi përdori bazën `c9aa0067` për të dyja pamjet, përpara integrimit të veçantë të mimikave të titrave në `c55637a4`. Pas paketimit të provës e zhvendosëm deklarimin e `DynamicDrawUsage` përpara pritjes së parë gjatë përgatitjes së rrugëve.

| Çfarë vizatoi WebGL | Para | Pas |
|---|---:|---:|
| Trekëndësha në kamerën e lojtarit | 2 136 150 | 2 097 567 |
| Trekëndësha në hartën e hijeve | 792 775 | 754 192 |
| Gjithsej | 2 928 925 | 2 851 759 |
| Thirrje të kamerës së lojtarit | 770 | 770 |
| Gjeometri të regjistruara nga Three.js | 554 | 554 |
| Tekstura të regjistruara nga Three.js | 133 | 133 |

[Kuadri i bulevardit](bulevardi.png) rezultoi identik në dy ekzekutimet. Krahasimi i të 329 160 pikselëve RGBA gjeti 0 ndryshime. Të dy PNG-të kanë SHA-256 `63402f3456136b1af38a2c3e2e3a17ed5b3e38fafc4699cc44f1aebede569969`, ndaj ruajtëm vetëm një kopje në projekt.

Në këtë pamje u kursyen 77 166 trekëndësha në dy kalimet së bashku (2,63%). Ky numër përfshin qytetin dhe automjetet. Në kamerën e lojtarit, pjesët e emërtuara Mercedes-Benz dhe Jaguar I-Pace përbëjnë ende 880 568 trekëndësha. Këto modele janë kandidatë për matjen tjetër të detajit në distancë.

Procesi lokal i provës përdori renderim me CPU. Kontrollet u aktivizuan pas 151,9 s për bazën dhe 227,1 s për variantin e ri. Gjatë provës kishte ngarkesë të ndryshme nga procese paralele për build dhe Chromium. Prova e parë e bazës tejkaloi afatin dhe u përsërit. Këto vlera nuk mjaftojnë për të vlerësuar shpejtësinë e nisjes në pajisje ose për t'ia atribuar diferencën kodit. Nevojitet përsëritje pa procese paralele në të njëjtin telefon.

## Riprodhimi

Nga rrënja e projektit, me Node 24 dhe varësitë e webapp të instaluara, ekzekuto këto kontrolle.

```sh
npm --prefix webapp run test:navigation -- StaticCityView StaticCityCulling CareerSurfaces StreamedStreetView
npm --prefix webapp run test:navigation -- SharedHumans CivilianSkeletons CivilianPoseBudget
npm --prefix webapp run test:navigation -- BusinessInterior CafeFittings TradeRooms ShopFinish CafeLight LocalShop CivicDialogueRuntime
node --test test/tiranaRuralRoadBudget.test.cjs test/tiranaDistrictStartup.test.cjs
node --test test/tiranaAutoNeutralLifecycle.test.mjs test/tiranaNeutralDetailPair.node.mjs test/tiranaNeutralDetailPersistence.node.mjs test/tiranaNeutralDetailPreference.node.mjs test/tiranaNeutralDetailReentry.node.mjs
webapp/node_modules/.bin/tsc --noEmit -p webapp/tsconfig.street-career.json
```

Për kontrollin në pajisje hape Career në pikën e nisjes pranë (88, 495), shiko përpara dhe prapa në 390 × 844, kalo në 844 × 390 dhe kthehu në portret. Me hijet aktive ndiq një fasadë që mbetet prapa kamerës, afrohu te vitrina dhe ndrysho profilin e cilësisë. Hyr te Sophie, kontrollo ndriçimin e banakut, këmbët e karrigeve, kalimin ndërmjet tavolinave dhe daljen. Përsërite në mbrëmje.

Provat e imazhit përdorën Chromium me SwiftShader në kompjuter. Hapi i simulimit të këmbësorëve prej 1/90 s nuk mat shpejtësinë e renderimit. Mbeten për t'u matur FPS, p95 dhe konsumi në Android dhe iOS.
