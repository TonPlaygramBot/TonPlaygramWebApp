# Tirana 27 · Banka e Shqipërisë dhe Rruga e Kavajës

## Çfarë mbështetet te pamjet e 2026-s

Tri pamje të IrdiIs në [Panoramax](https://panoramax.openstreetmap.fr/), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), janë shkrepur më **13 shkurt 2026**. Orët më poshtë janë UTC. Këto janë prova për atë ditë. Nuk dimë cilat detaje kanë ndryshuar prej atëherë. Google Street View nuk u hap në mjedisin e testit. Fotografitë u përdorën vetëm për krahasim vizual. Të gjitha sipërfaqet e reja ndërtohen në Three.js.

| Vendndodhja dhe burimi | Çfarë dallohet | Ndërhyrja në Career |
|---|---|---|
| [09:46:15 · Ana veriore e bankës](https://panoramax.openstreetmap.fr/derivates/b2/aa/b7/ea/3dd2-4bf8-87e6-d7e6c2546aaa/sd.jpg) · [të dhënat](https://api.panoramax.xyz/api/collections/4b8132da-baa2-4db6-b7fe-c7d2b6e4af56/items/b2aab7ea-3dd2-4bf8-87e6-d7e6c2546aaa) | Dritare të larta dyshe sipër, hapje të errëta me rrjeta poshtë dhe një rresht më i shkurtër | Në vend të dritareve të njëtrajtshme ka tri lartësi, ndarje të xhamave, rrjeta dhe parvaze me thellësi. Distancat ndjekin modelin e lojës. |
| [09:46:49 · Kalimi pranë kryqëzimit](https://panoramax.openstreetmap.fr/derivates/ce/71/06/68/bb9d-46b1-9313-006a216bb5ab/sd.jpg) · [të dhënat](https://api.panoramax.xyz/api/collections/4b8132da-baa2-4db6-b7fe-c7d2b6e4af56/items/ce710668-bb9d-46b1-9313-006a216bb5ab) | Kalimi i këmbësorëve me vija të bardha mbi të kuqe në sfond, shenjat më të shkurtra për biçikleta në plan të parë | Dy pjesët e kalimit të këmbësorëve vendosen sipas rrugës, shtegut dhe nyjeve në hartë. Vijat gjatësore të makinave ndalen para kalimit. Ishulli, korsia e biçikletave dhe semaforët mbeten në vend. |
| [09:45:49 · Afrimi nga veriu](https://panoramax.openstreetmap.fr/derivates/65/7d/b1/f1/82e7-4c65-b5f0-6300913a0c63/sd.jpg) · [të dhënat](https://api.panoramax.xyz/api/collections/4b8132da-baa2-4db6-b7fe-c7d2b6e4af56/items/657db1f1-82e7-4c65-b5f0-6300913a0c63) | Pemë gjetherënëse e përherë të gjelbra, rrethim i ulët | Pozicionet e trungjeve dhe kufijtë e brezit të gjelbër nuk maten me siguri nga këto pamje. Nuk u zhvendosën pemë ose bordura. |

Harta © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [banka](https://www.openstreetmap.org/way/236566880), [kalimi verior](https://www.openstreetmap.org/node/14323223990) dhe [jugor](https://www.openstreetmap.org/node/4546765758). Qendrat e bojës janë te ndërprerjet ekzistuese në lojë, nën 1,7 m nga nyjet e arkivit. Gjerësia dhe ritmi i vijave janë vlerësime vizuale.

## Hyrja nga sheshi · vetëm referencë historike

Fotoja e [Liridon, 2 dhjetor 2017](https://commons.wikimedia.org/wiki/File:Banka_e_Shqip%C3%ABris%C3%AB_2017_01.jpg), CC BY-SA 4.0, është në arkivin e projektit. Pamja ballore e vitit 2026 mbetet për t'u verifikuar. Katër mbështetëset prej guri, streha, rrjeta dhe mbishkrimi i harkuar janë interpretim i asaj fotografie. Thellësia prej 1,86 m është zgjedhje grafike. Hyrja mbetet e mbyllur. Konturi për përplasjet dhe çatia mbeten siç ishin.

## Kontrolli në lojë

Për krahasimin lokal u hap komponenti i lojës `BlackwaterNovember.jsx` në rrugën `/games/tiranastreets?mode=ai&activity=street-career`. Prova në Chromium me SwiftShader përdori profilin ekonomik, orën 12 dhe një kamerë prove të fiksuar në lartësinë 1,62 m. U ndal përditësimi i skenës ndërmjet pamjeve. Pamjet vijnë drejtpërdrejt nga kanavaca WebGL pa ndërfaqen e aplikacionit. Secili çift izolon ndryshimin përkatës në të njëjtën skenë. Për bankën u alternua modeli i mëparshëm me të riun. Për rrugën u alternuan grupet e shenjave dhe skajet e vijave. Nuk janë matje në telefon fizik.

Për ta ripërsëritur, afrohu në të njëjtën zonë që të ngarkohen objektet lokale. Koordinatat janë X, Z të lojës, pastaj drejtimi dhe pjerrësia në radianë me rendin YXZ. Pozicioni ballor është (−122,683 · −71,037 · 2,36218 · 0,141), ai verior (−175 · −81 · −3,09 · 0,135) dhe këndi (−206 · −81 · −2,545 · 0,132). Për kalimin shiko drejt jugut nga (−228,79 · −86,92 · π · −0,25) dhe (−228,68 · −71,97 · π · −0,27).

| Pozicioni · ekrani CSS | Para | Pas | Thirrje vizatimi | Trekëndësha |
|---|---|---|---:|---:|
| Banka nga veriu · 390 × 844 | ![Para](ready-north-before.png) | ![Pas](ready-north-after.png) | 737 → 738 | 1 636 345 → 1 636 503 |
| Këndi veriperëndimor · 390 × 844 | ![Para](ready-corner-before.png) | ![Pas](ready-corner-after.png) | 669 → 670 | 925 857 → 926 015 |
| Rruga e Kavajës nga veriu · 360 × 800 | ![Para](paint-north-before.png) | ![Pas](paint-north-after.png) | 555 → 557 | 1 113 760 → 1 113 792 |
| Gjysma jugore e kalimit · 360 × 800 | ![Para](paint-south-before.png) | ![Pas](paint-south-after.png) | 542 → 544 | 1 091 915 → 1 091 947 |
| Hyrja nga sheshi · ilustrim historik · 390 × 844 | ![Para](square-bank-before.png) | ![Pas](square-bank-after.png) | 471 → 473 | 1 122 295 → 1 127 285 |

Në profilin ekonomik kanavaca ishte 351 × 759 për bankën dhe 324 × 720 për kalimin. Numrat janë nga një kuadër për secilën pamje dhe matin vetëm punën e dërguar për vizatim. Në dy pamjet veriore të bankës dhe në të dyja pamjet e kalimit u prit ngarkimi i rrugëve dhe i trotuareve pranë kamerës. Pjesë të tjera të qytetit vazhdonin ngarkimin. Nuk u mat koha e xhiros, FPS ose p95 në një telefon.

Në të dyja pamjet e fasadës veriore, në plan të parë ka një çarje trekëndore te pllakat. Krahasimi RGB i çiftit nga veriu gjeti ndryshime vetëm brenda x = 16–347 dhe y = 281–480. I gjithë trotuari në pjesën e poshtme të kuadrit ishte identik në të dy versionet. Çarja, bordurat me ngjyra dhe lidhja e saktë e vitrinave përballë me ndërtesat mbeten për verifikim në terren. Asnjë fotografi e rrugës nuk është pjesë e aseteve.

## Provat e përsëritshme

Nga rrënja e projektit me Node 24 dhe varësitë e projektit të instaluara, komandat e provës për qendrën janë këto

```sh
npm --prefix webapp run test:navigation -- BankPortico OperaPorticoFinish KavajeBankCrossing --maxWorkers=1 --minWorkers=1
node --test --test-concurrency=1 test/tirana{CitySource,NativeLandmarks,NodeZebras,MappedBoulevardZebras,CrossingPriority,ReviewedFootprints}.test.mjs
webapp/node_modules/.bin/tsc --noEmit -p webapp/tsconfig.street-career.json
```

Në dy ekzekutime të Vitest kaluan 4 teste për fasadat dhe 6 për rrugën. U kontrolluan thellësia me 13 rreze, rikthimi te modeli bazë kur konturi ndryshon, lirimi i materialeve, vijat e rrugës, ngarkimi në kthim dhe kufizimi në Career. Në Node kaluan 61 teste për burimet, konturet, objektet dhe kalimet. Kontrolli TypeScript kaloi.

Për dyqanet dhe ngarkesën e CPU-së kaluan 98 teste në Vitest dhe 79 në Node. Komandat përdorin zgjerimin e kllapave në Bash.

```sh
npm --prefix webapp run test:navigation -- StaticCityView StaticCityCulling TradeRooms LocalShop CareerCastRoot CareerMarchView BusinessInterior BusinessVisit BusinessAttendant BusinessDoorRuntime roadDashGeometry --maxWorkers=1 --minWorkers=1 --testTimeout=120000
node --test --test-concurrency=2 test/tirana{CareerStorefrontAudit,CentralRelief,Controls,GameplayFrameStats,PausedRenderBudget,BusinessExpansion,BusinessFrontages,CityBusinessExpansion,MappedBusinessFascia,VerifiedStorefrontBoards}.test.mjs test/tirana{MobileQuality,RenderBudget,VisibilityBudget,CareerFrameBudget}.test.cjs
```
