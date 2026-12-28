# Tirana Racing Streets · Hapja e garës

Baza e krahasimit është `1c93013d`. Në `KartRenderer.load`, gara priste një model kabine që nuk shfaqej në pistë. Para ngarkimit të pilotëve nuk kishte kabinë në garazh. Pas ngarkimit, çdo kart kishte pilot dhe kushti për përdorimin e kabinës nuk plotësohej. Kamera mbështetet te koka e Turit ose te pika e shikimit e kartit për pilotin me helmetë.

## Prova e skedarit që mungon

Chromium me WebGL në SwiftShader, 390 × 844, profili `performance`, karti Apex. Në një server lokal ktheva 404 vetëm për `/assets/kart-royale/cockpits/kart.glb`. Përsërita provën me skedarin të disponueshëm.

| Gjendja e skedarit | Kërkesa para → pas | Pilotë të ngarkuar | Karte gati | Nisja |
| --- | --- | --- | --- | --- |
| 404 | 1 → 0 | 0 → 2 | 0 → 14 | Gabim ngarkimi → gati |
| 200 | 1 → 0 | 2 → 2 | 14 → 14 | Gati në të dy versionet |

Kursimi në ngarkimin e parë pa cache është një skedar GLB prej **551 652 bajtësh**, matur pa kompresim HTTP. Skedari burimor është ruajtur. Madhësia e paketës së instaluar dhe koha e hapjes në pajisje fizike nuk u matën.

## Riprodhimi

Nga rrënja e projektit me Node 24 dhe varësitë e instaluara

```sh
npm --prefix webapp run test:navigation -- RendererActionModes RacePresentation --minWorkers=1 --maxWorkers=1 --testTimeout=120000
node --test --test-concurrency=1 test/racingCityUpgrade.test.mjs test/racingRoadFeel.test.mjs test/racingWetContact.test.mjs
```

Prova e re përdor modelet e lojës nga disku, simulon 404 për kabinat dhe verifikon të gjitha kartet, pilotët dhe vendosjen e kamerës. JSDOM zëvendëson teksturat, vizatimin dhe qytetin. Për provën vizuale përdora veçmas renderuesin real të garës me asetet lokale jashtë menysë React. Nuk u testuan telefoni fizik, Telegram, multiplayer ose build-i i plotë i aplikacionit.

Kaluan 20 teste Node dhe 32 teste Vitest. Grupi me 25 teste të renderuesit kaloi edhe pas korrigjimit të konfigurimit të provës. Kontrolli TypeScript i dy skedarëve të ndryshuar raportoi të njëjtat gjashtë probleme TS7016 të deklarimit të moduleve si në bazë.

## Krahasimi në vijën e nisjes

Në `tirana-gjollesha-lana`, me Turi në Apex, ruajta dy kuadro WebGL me madhësi 390 × 844, gjatë numërimit mbrapsht. Përdora kamerën e pilotit dhe pastaj kamerën nga pas, me të njëjtin hap prej 1/30 s për paraqitjen. Pozicioni dhe orientimi i kamerës dolën të njëjtë në të dy versionet për secilën pamje. Matjet i përkasin vetëm këtyre dy kuadrove.

| Kamera | Para | Pas | Pikselë të ndryshëm nga 329 160 | Thirrje vizatimi para → pas | Trekëndësha para → pas |
| --- | --- | --- | ---: | ---: | ---: |
| Piloti | [PNG](before-driver.png) | [PNG](after-driver.png) | 0 | 1 061 → 1 061 | 1 352 514 → 1 352 514 |
| Nga pas | [PNG](before-chase.png) | [PNG](after-chase.png) | 31 | 691 → 691 | 1 234 983 → 1 234 983 |

Për krahasim përdora përputhjen e skedarëve dhe `compare -metric AE` të ImageMagick. Pamjet janë nga prova me skedarin e kabinës të disponueshëm. Prova 404 përfundon kur ngarkuesi raporton sukses ose gabim.

© OpenStreetMap contributors · [ODbL dhe atribuimi](https://www.openstreetmap.org/copyright)
