# Tirana 27 dhe Tirana Racing Streets · ngarkimi dhe puna për kuadër

Baza e krahasimit është `df2adc7e`. Këto janë matje lokale në CPU të përbashkët me Node 24 dhe Three.js r164. Kohët e pjesëve të veçanta nuk parashikojnë kohën e hapjes së lojës ose FPS në telefon.

## Përgatitja e rrugëve

Të dy renderuesit përdorin një plan pune të ripërdorshëm për vijat e ndërprera. Shkruajnë drejtpërdrejt në një gjeometri përfundimtare. Në Racing, kërkimi i semaforëve përdor indeksin hapësinor ekzistues dhe të njëjtin kontroll brenda 7 metrash.

| Skena | Segmente | Para, ms | Pas, ms |
| --- | ---: | ---: | ---: |
| Career | 5 139 | 100,55 | 44,10 |
| Racing | 4 262 | 118,74 | 34,47 |
| Qyteti me materialin standard | 5 139 | 93,17 | 37,20 |

Mediana e pesë provave të alternuara pas nxehjes për përgatitjen e vijave nga 99 544 segmente rrugore, përfshirë kontrollet e kalimeve. Krahasimi i pozicioneve, normaleve, koordinatave UV dhe indekseve dha të njëjtat të dhëna bajt për bajt në të tria rastet.

## Dukshmëria në Career

Krahasova 4 grupe të kanalit të lumit me 238 692 trekëndësha gjithsej. Testi përfshiu 180 pozicione për secilin skenar me kamerë në format 390 × 844 dhe fushëpamje 74°. Dukshmëria, numri i indekseve dhe rendi i tyre u përputhën në të 720 provat. Përzgjedhja zbatohet edhe për grupet statike të dritareve që kalojnë të njëjtat kontrolle.

| Kamera | Kontrolle të kufijve për kuadër, para → pas | Koha e përzgjedhjes dhe rikthimit, ms |
| --- | ---: | ---: |
| E ndalur | 2 489 → 0 | 0,328 → 0,001 |
| Ecje | 2 489 → 736 | 0,338 → 0,119 |
| Makinë | 2 489 → 709,5 | 0,468 → 0,161 |
| Kthesë | 2 489 → 821,9 | 1,094 → 0,814 |

Mediana e mesatareve për tri kalime pas nxehjes. Lëvizjet e kamerës janë të simuluara. Mjafton një ndryshim në matricën e projektimit, pamjen ose referencën e lartësisë që përzgjedhja të rillogaritet.

## Përditësimet drejt GPU-së në Racing

Përdora `WebGLAttributes` të Three.js me memorie pritëse të emuluar. Krahasova komponentët aktivë të matricave dhe ngjyrave. Tabela mat bajtët e dërguar për çdo përditësim pas alokimit të parë.

| Shembull | Para | Pas |
| --- | ---: | ---: |
| Hije për një kart | 6 400 | 400 |
| Drita e frenimit | 2 048 | 128 |
| Dy segmente të gjurmëve | 32 768 | 128 |
| Tetë fragmente në përplasje | 14 592 | 608 |
| Katërmbëdhjetë shkëndija | 25 536 | 1 064 |

Kur gjurma kalon fundin e buferit rrethor, dy intervale mbulojnë të dy skajet. Testi me gjashtë segmente dha 128 + 256 bajtë. Nëse nuk vizatohet për disa kuadro, shkrimet ruhen deri në konfirmimin e ngarkimit. Alokimi fillestar dhe përditësimi kur preken të 512 segmentet mbeten të plotë.

## Asfalti

Pista dhe qyteti përdorin të njëjtat tri fotografi 1 024 × 1 024 për ngjyrën, normalen dhe ashpërsinë. Shikohen veçmas me filtrimin e secilit material. Nëse ngarkimi i një kanali dështon, Racing riprovon vetëm atë kanal nga dosja origjinale. Loja mund të vizatojë me mostra 1 × 1 gjatë pritjes. Teksturat e plota i zëvendësojnë kur janë gati, pa ndryshuar përmasat e një teksture të alokuar më parë. Burimi lirohet pasi del konsumuesi i fundit.

## Pamje të renderuara

Chromium me SwiftShader, ekran i emuluar 390 × 844, raport pikselësh 1. Pamjet vijnë nga kanavaca WebGL pa menutë. Matjet e kohës së nisjes nga këto prova nuk janë të krahasueshme. Proceset ndanë CPU-në me testet dhe kompilimin dhe leximi i kuadrit nga SwiftShader zgjati dhjetëra sekonda.

- Career përdor faqen React `BlackwaterNovember` në `/games/tiranastreets?mode=ai&activity=street-career`, profilin `battery`, pozicionin fillestar (-23,77 m, 1,70 m, 192,64 m), drejtimin e fiksuar të shikimit dhe të njëjtën orë. Të dyja pamjet 351 × 759 janë identike si skedarë JPEG. Të dyja kanë 416 thirrje vizatimi, 589 579 trekëndësha dhe tri tekstura asfalti me gjerësi 1 024 pikselë. Numëruesi i versionit të materialit kaloi nga 5 në 2. Kjo mat tri sinjalizime më pak të materialit gjatë ngarkimit. Numri i kompilimeve të drejtuesit grafik nuk u mat.
- Racing përdor `KartRenderer` të lojës në një provë lokale të izoluar. U thirr `startLocal` në `tirana-gjollesha-lana` me Apex, Turi, kamerën nga pas dhe cilësinë `performance`. U regjistrua kuadri i nisjes me orën e simulimit të kontrolluar.

| Skena | Para | Pas |
| --- | --- | --- |
| Career | ![Career para](career-before.jpg) | ![Career pas](career-after.jpg) |
| Racing | ![Racing para](racing-before.png) | ![Racing pas](racing-after.png) |

Harta © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

### Çfarë ndryshoi në nisjen e garës

Në të njëjtin kuadër, `PerformanceResourceTiming.encodedBodySize` për teksturat e asfaltit dha 6 kërkesa me 4 318 150 bajtë para dhe 3 me 2 159 075 bajtë pas. Kursimi prej 2,16 MB vlen për asfaltin në këtë nisje lokale pa cache. Asetet rezervë mbeten në paketën e aplikacionit. Në pamjen fillestare hartat e rrugëve anësore ende nuk ishin lidhur në versionin bazë. Në versionin e ri të tria ishin gati me filtrim anizotropik 8/4/2.

Pozicioni i kartit, kamera dhe drejtimi i saj përputhen. Të dy kuadrot kanë 691 thirrje vizatimi dhe 1 212 325 trekëndësha. Krahasimi i PNG-ve gjeti 50 pikselë të ndryshëm nga 329 160, të gjithë në x 218–389 dhe y 302–332, me ndryshim maksimal 4 nga 255 për kanal. Piloti, karti dhe pjesa e afërt e asfaltit përputhen.

Krahasimet vizuale janë për nisjen e skenave me tekstura aktive dhe një lidhje për çdo shtresë. Kontrolli shtesë për rrugët pa tekstura dhe disa konsumues brenda të njëjtës shtresë u verifikua me teste automatike. Nuk ka provë të një gare të plotë në telefon ose të navigimit nga Home.

## Përsëritja e testeve

Nga rrënja e projektit me varësitë e instaluara

```sh
node --test --test-concurrency=1 test/tiranaDistrictStartup.test.cjs test/tiranaVisibilityBudget.test.cjs test/tiranaRuralRoadBudget.test.cjs test/racingRoadsidePresentation.test.mjs test/tiranaCurbRelief.node.mjs test/tiranaBoundedMaterials.test.mjs test/tiranaUrbanDaylight.test.mjs test/racingRoadFeel.test.mjs test/racingWetContact.test.mjs test/racingItemEffects.test.mjs
npm --prefix webapp run test:navigation -- EnvironmentMaterials RendererActionModes RacePresentation CareerSurfaces curbScanMaterial StreetGround RaceInstanceUpload RaceWheelContactFx RocketContact RaceIdleEffects StaticCityView roadDashGeometry --minWorkers=1 --maxWorkers=1 --testTimeout=120000
```

Kontrolli TypeScript për skedarët e prekur dha të njëjtat gjashtë diagnostikime TS7016 si në bazë. Mungojnë deklaratat e gjashtë moduleve JavaScript. Prova e materialeve në bazë gjithashtu përdorte një teksturë prove pa `repeat.setScalar`. I shtova këtë metodë modelit të testit dhe verifikova përsëritjen fillestare.

Rezultati përfundimtar ishte 48/48 teste Node dhe 86/86 teste Vitest në 12 skedarë. Paketimi i izoluar me Vite 4.5.14 transformoi 3 470 module për dy hyrjet React. Përdora konfigurimin ekzistues me hyrjet `BlackwaterNovember.jsx` dhe `KartRoyale.jsx`, ruajtjen e eksporteve dhe një dosje dalëse të përkohshme. Hoqa vetëm në provë shtojcat e kopjimit të dosjes publike dhe të faqes Social, e cila kërkon hyrjen e saj HTML. Vite raportoi pjesë mbi 500 kB dhe import statik e dinamik të `VenueFixtures.ts`. Nuk u paketua i gjithë aplikacioni për shpërndarje.

Nuk u matën FPS të qëndrueshme, p95, koha deri në komandën e parë ose memoria e GPU-së në pajisje fizike. Për krahasim në telefon duhen tri kalime në secilin version, me të njëjtën kamerë, mot dhe profil, një provë të ftohtë më vete dhe matje pas nxehjes në Android WebView, Telegram dhe iOS.
