# Karriera · Hapat dhe kalimet e këmbësorëve

## Rruga Ali Demi dhe Bulevardi Zhan d’Ark

Rutina e [provës 171](qa171-movement.md) mbulon dy kalime me semafor. Të dhënat vijnë nga harta e lojës, © [kontribuuesit e OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Fazat e semaforëve ndjekin orën e lojës.

| Vendi | Semafori | Kalimi | Trotuaret në hartën e lojës | Sektorë për variant |
| --- | --- | --- | --- | ---: |
| Rruga Ali Demi | [4551140781](https://www.openstreetmap.org/node/4551140781), v8 | [1267683533](https://www.openstreetmap.org/way/1267683533) | `1244152109:15`, `1267683529:0` | 6 |
| Bulevardi Zhan d’Ark | [6300933257](https://www.openstreetmap.org/node/6300933257), v7 | [1256318429](https://www.openstreetmap.org/way/1256318429) | `1244237896:0`, `1225090165:9` | 10 |

Gjeneruesi kontrollon lidhjen e katër segmenteve në nivelin e tokës, pozicionin e semaforit dhe pikën ku kalimi takon rrugën. Recast ndërton rrjetet me qeliza 5 cm dhe rreze 45 cm. Detour verifikon të dy drejtimet pas rileximit të sektorëve. Loja lexon vetëm pikat e kthesës, nyjat dhe versionet nga `pedestrianCrossingData.mjs` prej 1 077 bajtësh. Rrjetet dhe WASM mbeten jashtë lojës.

Në provën fillestare me pengesë te Rruga Ali Demi ngecën 9 nga 20 këmbësorë. Qoshet e rrumbullakosura të Recast lejonin një kthesë që kontrolli i përplasjes me drejtkëndëshin e pengesës e refuzonte. Tani gjeneruesi rezervon 35 cm shtesë në secilin skaj gjatësor. Pengesa e provës mbetet 1 m e gjatë dhe 1,12 m e gjerë. Asnjë pengesë e re nuk vendoset në qytet.

Në të kuqe këmbësori ndalon pranë skajit të karrexhatës dhe kthen kokën herë në njërën anë, herë në tjetrën. Pasi hyn në rrugë mund ta përfundojë kalimin. Kontrolli për mjetet në lëvizje ose të ndaluara dhe pritja 240 ms pas largimit të rrezikut mbeten aktive. Një segment i panjohur ose një version tjetër i semaforit ruan orientimin e zakonshëm.

Për secilin vend dhe variant provohen 10 nisje në secilin drejtim, me hapa 50 ose 400 ms. Kufiri i kohës është 80 s. Mbërritja numërohet brenda 55 cm nga fundi. Prova izolon katër segmentet për zgjedhjen e itinerarit. Kufiri i karrexhatës matet me `onCarriageway` në hartën e plotë. Mbërritën 40 nga 40 këmbësorë me kalim të lirë dhe 40 nga 40 me pengesë. Nuk pati ngecje ose hyrje në karrexhatë me të kuqe. Të 40 kalimet me pengesë përdorën devijimin.

| Vendi | Pengesë | Kërkime Detour | p50, ms | p95, ms |
| --- | --- | ---: | ---: | ---: |
| Rruga Ali Demi | Jo | 20 | 0,098 | 1,778 |
| Rruga Ali Demi | Po | 20 | 0,069 | 0,257 |
| Bulevardi Zhan d’Ark | Jo | 20 | 0,545 | 10,857 |
| Bulevardi Zhan d’Ark | Po | 20 | 0,260 | 3,446 |

Kohët matin vetëm `computePath` gjatë verifikimit me Node 24.22.3. Numri i vogël i mostrave, radha e kërkimeve dhe ngarkesa e makinës ndikojnë te vlerat.

## Kontakti me trotuarin

Në Karrierë, qytetarët e zakonshëm me ecje procedurale kontrollojnë lartësinë poshtë thembrës dhe pjesës së përparme të secilës këpucë. `raisedPavingAt` dhe `topAt` japin lartësinë e trekëndëshave të dukshëm. Katër matjet bëhen pas stabilizimit horizontal të kyçeve. Legeni ngrihet sipas këmbës më të ulët, gjuri përkulet me IK dhe shputa orientohet sipas pjerrësisë. Korrigjimi vertikal kufizohet në 2 m/s kur mbërrin ose largohet një sektor. Zhvendosja e menjëhershme, ndryshimi i pozës dhe hapat mbi 120 ms pastrojnë kontaktin e vjetër.

Ndikimi zbehet në katër metrat e fundit të rrezes 28 m, ose 12 m në kursim baterie. Korrigjimi prek vetëm paraqitjen. Turi, modelet me animacione të regjistruara dhe qytetarët me skelet të detajuar ruajnë sistemet e tyre. Provat përdorin skeletin e `citizen-2.glb`, trekëndësha të pjerrët, ndalesa, kthesa 90°, ndryshime të menjëhershme lartësie dhe pauza. Matjet vlejnë për kyçin e këmbës mbështetëse. Nuk matin çdo kulm të këpucës ose kohën e kuadrit në telefon.

Zhvendosja horizontale e kyçit mblidhet në kuadro radhazi me të njëjtën këmbë mbështetëse. Me saktësi 0,1 mm rezultatet në rrafsh dhe në pjerrësinë 9% ishin të njëjta. Gjatë ngarkimit ose largimit të trotuarit nën këmbët e palëvizshme, zhvendosja horizontale ishte nën 1 mm për secilën sekondë prove.

| Hz | Nisja, mm | Kthesa, mm | Ndalimi, mm |
| ---: | ---: | ---: | ---: |
| 30 | 26,7 | 8,1 | 3,8 |
| 60 | 29,1 | 7,4 | 3,8 |
| 120 | 30,3 | 11,2 | 3,8 |

## Riprodhimi me Node 24

```sh
export RECAST_PREFIX="$(mktemp -d)"
npm install --prefix "$RECAST_PREFIX" --ignore-scripts --no-audit --no-fund recast-navigation@0.44.0
node webapp/scripts/tirana/bakePedestrianCrossing.mjs --check
node --test --test-isolation=none \
  webapp/src/games/tiranastreets-november/shared/pedestrianCrossing.test.mjs \
  webapp/src/games/tiranastreets-november/street-career/pedestrianMotion.test.mjs \
  test/tiranaStreetGreeting.test.mjs test/tiranaCareerPedestrians.test.mjs test/tennisRacketPose.test.mjs
```
