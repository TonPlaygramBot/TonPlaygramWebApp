# Tirana 27 · Trafiku në bulevard

Krahasim me `cb95b5b4` në Career. Në të dy provat u hap `/games/tiranastreets?mode=ai&activity=street-career`. Nuk ndryshuan fizika, përplasjet, karakteri i Turit, kontrolli i kamerës apo profili i cilësisë.

| Kamera | Para | Pas |
| --- | --- | --- |
| Pranë Jaguarit | ![Jaguar para](close-before.png) | ![Jaguar pas](close-after.png) |
| Nisja | ![Bulevardi para](street-before.png) | ![Bulevardi pas](street-after.png) |

Pamjet vijnë nga kanavaca WebGL e skenës aktive, me ndërfaqen HTML jashtë kuadrit. U përdorën Chromium dhe SwiftShader në Linux, 390 × 844, DPR 1, cilësia Auto, kthjellët, ora 16:34. Prova lokale me React Router dhe esbuild përdori hyrjen BlackwaterNovember, asetet lokale dhe farat 654 për trafikun, 57 për atmosferën dhe 129821 për numrat rastësorë. Kuadri i parë ka kohë simulimi zero. Për krahasimin nga afër, vetëm gjatë provës kamera u vendos në (101.3, 1.18, 522.85) me vështrim nga (95.55, 0.93, 516.6). Pamja e nisjes përdor kamerën origjinale.

## Çfarë ndryshoi

- Katër modelet GLB shërbejnë për gjashtë role. Taksia dhe sedani ripërdorin Mercedesin. Dy role sportive ripërdorin Audin. Çdo mjet ruan transformimet, kthimin e rrotave, ngjyrën dhe targën e vet. Indekset statike shkurtohen në 16 bit vetëm kur vlerat e lejojnë.
- Ndarja e rrotave përdor tabela të tipizuara. Në provë u krahasuan indekset, atributet dhe transformimet për 16 modele, në qetësi dhe gjatë rrotullimit mbrapsht. Rezultatet përputheshin. Algoritmi i ndarjes përdoret edhe nga konsumuesit e tjerë të `rollingWheels.ts`.
- Në Career, xhamat e kabinës së Mercedesit dhe Jaguarit reflektojnë qiellin si qelq. Hapjet e padukshme të Mercedesit nuk hedhin hije të plota. U ruajtën të dy kalimet e xhamit. Heqja e njërit ndryshonte pamjen anësore. Materiali i përbashkët i xhamave dhe fenerëve të Audit mbetet i paprekur.
- Një grup i vetëm vizatimi mbulon deri në tetë makina pranë kamerës. Hija lokale ndjek qendrat e rrotave, zbutet kur ato ngrihen dhe shuhet nga 20 deri në 34 m. Rrugët e zakonshme përdorin konturet e UrbanRoadCells. Modeli vizual i trafikut të afërt të NPC-ve ngrihet nga 3 në 8 cm mbi bazë për asfaltin 9 cm. Korrigjimi shuhet midis 34 dhe 46 m. Nuk ndryshon montimin e drejtuesit, pezullimin e lojtarit, urat, tunelet apo furgonët. Makina e parkuar në pamjen nga afër ruan lartësinë fillestare.
- Timoni i brendshëm kërkohet vetëm një herë për modelin e instancuar. Kalimi i automjetit aktiv te renderuesi shmang kërkimet e përsëritura në listat e trafikut. Këmbësorët e afërt ripërdorin matricat e përditësuara të nyjeve vetëm kur zinxhiri i skeletit e lejon.

## Matjet

| Provë e izoluar | Para | Pas |
| --- | ---: | ---: |
| Bajt të gjeometrisë për 6 role | 55 010 418 | 37 359 628 |
| Numri i gjeometrive të veçanta | 221 | 177 |
| Trekëndësha për të njëjtat 6 role | 2 394 626 | 2 394 626 |
| Ndarja e rrotave për 16 modele të dekoduara, mediana | 1 207,87 ms | 462,60 ms |
| Përditësime të matricave për një këmbësor | 616 | 248 |
| Koha CPU për pozat e 8 këmbësorëve në një kuadër | 0,580 ms | 0,329 ms |

Node 24.22.3 në Linux. Për rrotat u bënë dy prova nxehjeje dhe dhjetë çifte me rend të alternuar. Për pozat u krahasua çdo matricë e skeletit për 360 kuadro. Mediana e CPU-së u mor nga 13 seri me 255 kuadro secila. Bajtet përfshijnë memorien e përbashkët të atributeve dhe indekseve vetëm një herë. Teksturat, shkarkimi dhe memoria totale GPU nuk përfshihen.

| Kuadri WebGL | Para | Pas |
| --- | ---: | ---: |
| Nisja, thirrje në kalimin kryesor | 770 | 771 |
| Nisja, trekëndësha në kalimin kryesor | 2 097 567 | 2 097 577 |
| Nisja, gjeometri dhe tekstura te renderer.info | 554 dhe 133 | 555 dhe 134 |
| Jaguar nga afër, thirrje në kalimin kryesor | 636 | 637 |
| Jaguar nga afër, trekëndësha në kalimin kryesor | 2 475 017 | 2 475 027 |
| Thirrje me trekëndësha në hartën e hijeve, në secilën pamje | 147 | 146 |

Për secilën pamje kalimi kryesor shtoi një thirrje dhe 10 trekëndësha për kontaktet. Harta e hijeve hoqi një thirrje dhe 1 405 trekëndësha. Efekti kërkon një teksturë 32 × 32 dhe një gjeometri dinamike. Këta numra vlejnë për kuadrot e matura. Në pamjen e nisjes vetëm 702 nga 329 160 pikselët ndryshuan, brenda drejtkëndëshit të makinave.

Gjashtë nisje lokale të izoluara me procese dhe profile të reja Chromium, 360 × 800, rendi para / pas / pas / para / para / pas. U mat koha që nga navigimi deri kur loja raportoi `ready` dhe `input.active` me kontroll çdo 400 ms. Kjo mund të paraprijë kuadrin e parë të vizatuar. Nuk u fshi cache-i i sistemit operativ.

| Koha e aktivizimit të komandave | Prova 1 | Prova 2 | Prova 3 | Mediana |
| --- | ---: | ---: | ---: | ---: |
| Para | 35,52 s | 27,94 s | 28,47 s | 28,47 s |
| Pas | 35,87 s | 29,14 s | 29,24 s | 29,24 s |

Mediana u rrit me 0,76 s (2,7%). Ndryshimi është më i vogël se variacioni ndërmjet provave. Nuk u demonstrua hapje më e shpejtë. Këto prova me renderim në CPU nuk verifikojnë FPS, p95 apo kohën e nisjes në telefon fizik, Telegram ose WebView.

## Riprodhimi

Nga rrënja e projektit, me varësitë dhe asetet e instaluara, përdor Node 24 për komandat që importojnë TypeScript drejtpërdrejt.

```sh
node webapp/scripts/vehicle-wheels/measureCareerTemplates.mjs
N=webapp/src/games/tiranastreets-november
S=$N/street-career
node --test "$S/pedestrianMotion.test.mjs" test/tiranaStreetGreeting.test.mjs test/tirana27-royale-presence.test.mjs test/tirana27-royale-authored-gait.test.mjs test/tiranaVehicleCollection.test.mjs test/tiranaRollingWheels.test.mjs test/tiranaVehicleMaterials.test.mjs test/tiranaCareerVehicleAccess.test.mjs test/tirana27-revolucion-civilian-cars.test.mjs test/tiranaVehicleDamageFlight.test.mjs
node --test "$S/DrivingCameraMotion.test.mjs" "$S/spatialVehicleQueries.test.mjs" "$S/wetFooting.test.mjs" "$N/cityVehicleAudio.test.mjs"
npm --prefix webapp run test:navigation -- CareerRoadModels RoadContacts CareerGlazing WheelPartition FocusWheels VehicleGlazing CollectionVehicleVisuals CivilianVehicleAppearance RoadDriverSeat StaticCityView StaticCityCulling CivilianPoseBudget SharedHumans CivilianSkeletons
webapp/node_modules/.bin/tsc --noEmit -p webapp/tsconfig.street-career.json
```

Kaluan 100 teste Node dhe 108 Vitest. Përveç 69 testeve të navigimit, u ekzekutuan 39 teste të tjera me Vitest në mjedisin Node, nga skedarët vehicleTransfer, FirstPersonBody.groundMotion, FootPresentation, turiMotionFade, InactiveActorPool dhe CareerVan. Në provën e parë të kalimit në makinë objekti i testit nuk kishte metodën applyPrivateHead. Testi tani përdor prototipin real të StreetRenderer dhe verifikon edhe timonin kur zëvendësohet modeli.

Kaluan TypeScript për Career dhe ndërtimi i prodhimit me API-në Vite. Me `write:false` u ruajtën veçmas 339 skedarë, përfshirë 274 pjesë JavaScript. Kopjimi i dosjes public, publikimi dhe paketimi për telefon mbeten jashtë kësaj prove.

## Pamje të kontrolluara të materialeve

Majtas është versioni i mëparshëm, djathtas ai i ri. Pamjet shtesë përdorin modelet e lojës mbi një plan prove me ndriçimin e Career për të izoluar xhamat dhe hijet, përpara korrigjimit të lartësisë së trafikut. Në provën gjeometrike të dy modeleve devijimi më i madh i qendrave të hijeve nga qendrat e rrotave ishte 0,11 mm. Në një provë me rripa sintetikë të asfaltit mbi relievin real, interpolimi i relievit mund të fshehë disa pjesë të hijes me disa milimetra. Rrugët e pjerrëta duhen verifikuar më tej në lëvizje.

![Mercedes në planin e provës](benz.png)

![Jaguar në planin e provës](jaguar.png)
