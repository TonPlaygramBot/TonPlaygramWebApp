# Tirana 27 · Trafiku, shoferët dhe jeta nëpër dyqane

Rruga e provës është `/games/tiranastreets?mode=ai&activity=street-career`. Ky ndryshim synon lojën lokale Career. Krahasimet janë nga e njëjta hartë pa profil të ruajtur. Vlerat e shortit të trafikut lejojnë përsëritjen e provës te `createState`. Ato nuk janë numra versionesh apo data.

![Career në Myslym Shyri, furgoni i mallrave dhe trafiku pas tij](myslym-shyri.webp)

Pamje nga loja në 390 × 844 me kamerën e provës. Shtylla e përparme e furgonit mbulon pjesërisht fytyrën e shoferit.

## Rezultati i provës së fundit

| Shorti | Mjete civile në lëvizje ose në pritje | Mercedes | Furgonë pasagjerësh | Furgonë mallrash | Mjete civile brenda 70 m nga nisja |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pa short | 1 882 | 1 350 | 0 | 0 | 0 |
| 2026 | 1 894 | 282 | 59 | 57 | 2 |
| 2027 | 1 894 | 274 | 57 | 66 | 2 |
| 42 | 1 894 | 291 | 57 | 54 | 2 |

- Këto janë mjete të simulimit në gjithë hartën. Parkimi, policia, shërbimet, autobusët dhe motorët janë jashtë numërimit. Furgonët zënë kryesisht vende të sedanëve. Shtohen deri në 12 mjete pas vendosjes së trafikut ekzistues. Në tri nisjet, në Rrugën Myslym Shyri dolën një furgon dhe një makinë pranë lojtarit. Testi me shortin 2026 kontrollon që të dyja lëvizin edhe kur protestat janë aktive.
- Për shortin 2026 regjistri dha 1 894 numra të ndryshëm fiktivë në format shqiptar. U zgjodhën 50 ngjyra të ndryshme për materialet e përshtatshme. 346 prej mjeteve e ruajtën bojën e modelit origjinal. Testi kontrollon numrat e caktuar, pa supozuar që çdo targë lexohet në largësi.
- Në secilën nisje me short u vendosën 64 këmbësorë të rinj pranë bizneseve të hartës. Kontrolli fillestar i pozicioneve nuk gjeti mbivendosje mjet–mjet, mjet–ndërtesë, mjet–këmbësor, këmbësor–ndërtesë ose këmbësor–këmbësor. Në një dyqan të hapur mund të shfaqet edhe një klient tjetër nëse mobiliet dhe pozicioni i lojtarit lënë vend të lirë. Klienti përdor modelet e përbashkëta të shitësve. Garazhet dhe akomodimi përjashtohen.
- Kur lojtari merr një mjet civil të ndaluar, shoferi kontrollon nëse mund të dalë. Ai mund të ikë, të rezistojë me grusht ose, më rrallë, të reagojë me armë në një rrugë të qetë. Goditja e shoferit përmes kabinës përdor pozicionin e ndenjëses. Një goditje vdekjeprurëse e largon mjetin nga trafiku dhe e lë të ndaluar në rrugë. Nuk ka animacion të veçantë të trupit të pajetë në ndenjëse. Dalja paraqitet me një hap nga pragu, pa animacion të plotë të ngritjes nga sedilja.
- Te çanta mund të caktohen 17 armë të katalogut Battle Royale për tri vendet e pajisjeve. Hyrja në rrugën e një proteste aktive, me kufi 40 m, ose pjesëmarrja në protestë ndalon përdorimin e tyre. Goditja ndërpritet edhe nëse gishti mbetet mbi buton. Pas largimit rikthehet zgjedhja e mëparshme kur ishte në dorë. Pajisjet e Revolucion mbeten të përdorshme. Reagimi i armatosur i shoferëve kërkon që të dy të jenë në zonë të qetë, me distancë mbi 55 m. Policët në Career ruajnë pajisjet e tyre ekzistuese.

## Furgonët dhe xhami

Dy karroceri të ndërtuara në Three.js me pjesë të përbashkëta dhe materiale të lojës. Nuk shkarkohen skedarë të rinj për to. Këto janë prova WebGL të izoluara me ndriçim prove.

| Pasagjerë | Mallra |
| --- | --- |
| ![Xhamat anësorë dhe sediljet](passenger-van.webp) | ![Panelet, çatia e lartë dhe dyert e pasme](cargo-van.webp) |

Tri goditje shumë pranë njëra-tjetrës zgjerojnë dëmin lokal. Çarjet projektohen mbi xhamin e mjetit dhe ndjekin kthesën e tij. Efekti është vizual dhe ka kufi për çdo material.

![Goditjet në xhamin e furgonit](van-window.webp)

## Verifikimi në Career

Kaluan 122 teste Node dhe 115 teste Vitest të ndryshme në grupet e synuara. Te dy prova të hyrjes në sallën e Bllokut, pika e vjetër e testit kishte mbetur te hyrja e mëparshme. Pas përdorimit të pikës që jep `clubDestination`, të dyja kaluan. Kaloi edhe kontrolli TypeScript i Career.

Për provën e rrugës u përdor komponenti real `BlackwaterNovember.jsx` me BrowserRouter në Chromium dhe SwiftShader, 390 × 844. Në paketimin lokal të provës u fiksua shorti 2026. U prit ngarkimi i modelit dhe u vendos kamera pranë `traffic-2405` në Myslym Shyri. Në kuadrin e matur ishin aktivë furgoni i mallrave, targa `AA 126 HF` dhe shoferi. Renderuesi numëroi 687 thirrje vizatimi, 1 924 291 trekëndësha, 484 gjeometri dhe 126 tekstura. Ky është një kuadër me kamerë të kontrolluar. Nuk mat hapjen normale, FPS në telefon ose sjelljen gjatë një ndjekjeje. Dalja e shoferit, reagimet dhe ndërrimi i pajisjeve u testuan me simulimin dhe kontrollet, pa verifikim vizual të një sekuence të plotë.

## Si të përsëriten testet e reja

Nga rrënja e projektit, me Node 24 dhe varësitë e webapp të instaluara.

```sh
N=webapp/src/games/tiranastreets-november
node --test --test-isolation=none test/tirana27-shop-walkers.test.mjs "$N/street-career/driverEncounter.test.mjs" "$N/street-career/streetKitOnly.test.mjs"
node --test --test-isolation=none test/tirana27-career-fleet.test.mjs test/tirana27-fleet-checkpoint.test.mjs test/tiranaCivilianAppearance.test.mjs
npm --prefix webapp run test:navigation -- ShopCustomer BusinessInterior BusinessAttendant VehicleGlazing StreetImpactVisuals CivilianVehicleAppearance RoadDriverSeat FocusWheels CareerVan --no-file-parallelism
npm --prefix webapp run test:navigation -- SharedHumans CollectionVehicleVisuals StreetCareerTouch CarriedWeaponHud CareerDistricts streetVehicles --no-file-parallelism
```

## Faza e parë · Matjet para shtimit të furgonëve dhe këmbësorëve

Matjet dhe pamjet në vijim dokumentojnë fazën e parë të degës, commit `02156a82`. Komanda e numërimit me kodin e sotëm do të japë tabelën e re në krye. Nuk ka matje në pajisje fizike. Në provën e kontrolluar 360 × 800 hapja u vonua dhe kërkon rishikim para publikimit.

Përdor rrugën `/games/tiranastreets?mode=ai&activity=street-career`. Në çdo hapje të re të Career zgjidhet një numër fillestar. Ai dhe identifikuesi i mjetit vendosin modelin një herë, para kontrollit të vendit të lirë. As afrimi i kamerës, as ndryshimi i misionit brenda seancës nuk e rihidhin shortin. Një makinë e ruajtur në pikën e vazhdimit rimerr edhe variantin e saj. Ruajtjet e vjetra pa variant mbajnë modelin fillestar.

## Çfarë do të hasësh në rrugë

- Ford Focus, Jaguar I‑Pace, Audi A8 dhe Mercedes S 65 ndajnë trafikun e zakonshëm dhe punën e taksive. Katër vendet e para të parkimit të zakonshëm kanë katër modele të ndryshme në nisje të pastër. Kjo është një përzierje artistike. Nuk janë statistika të regjistrimit të automjeteve të Tiranës.
- Koleksioni i posaçëm mbetet në qarkullim, bashkë me Golf-in e lojtarit. Nuk ndryshohen biçikletat, autobusët, automjetet e shërbimit apo shorti në modalitetet e tjera. Ambulanca dhe zjarrfikësja ende përdorin zëvendësuesin e vjetër në disa situata.
- Zgjidhja përdor GLB-të e projektit. Jaguar shton një model opsional prej 3 621 176 bajtësh te radha pas hapjes. Të gjitha kopjet e tij në trafikun e zakonshëm ndajnë modelin. Nëse mungon një model opsional, përdoret një trup i ngarkuar kur ka një të tillë. Përmasat e simulimit dhe zëri i motorit i përkasin variantit të zgjedhur. Gjatë kësaj pritjeje silueta mund të ndryshojë.
- Ndryshon vetëm boja e karrocerive që kanë material të veçantë të përshtatshëm. Ruhen teksturat origjinale të ndërthurura me pjesë të tjera, përfshirë Mercedes-in. Te Focus xhami i errët lejon të duket kabina. Shoferët e afërt të trafikut të zakonshëm ulen te pika e sediljes. Pozat e gjymtyrëve llogariten një herë te kopja e skeletit të shoferit.
- Numrat në targa janë fiktivë. Dy shiritat blu, shqiponja e stilizuar dhe shenja AL vizatohen kur mjeti afrohet. Targat përpara dhe pas përdorin të njëjtën teksturë. Bugatti mban vetëm targën e pasme sipas vendosjes ekzistuese.

## Matja në simulim

Në një nisje pa profil, për makinën civile numërohet vetëm një hyrje në `state.traffic` pa shërbim apo funksion policor, me model të identifikuar nga `roadVehicleFor`. Këto janë automjete të shpërndara në hartë. Numrat nuk tregojnë sa modele janë në kuadër apo sa ngarkohen njëkohësisht.

| Zgjedhja | Automjete civile | Mercedes | Përqindja | Mercedes në 20 makinat më afër |
| --- | ---: | ---: | ---: | ---: |
| Pa short | 1 882 | 1 350 | 71,73% | 17 |
| 2026 | 1 882 | 280 | 14,88% | 4 |
| 2027 | 1 882 | 272 | 14,45% | 7 |
| 42 | 1 882 | 290 | 15,41% | 7 |

Me 2026 u numëruan 731 Ford, 431 Jaguar, 308 Audi, 280 Mercedes dhe 132 mjete të markave të tjera. Nga 417 taksi, 83 ishin Mercedes. Më parë ishin të 417. Regjistri ktheu 1 882 targa të ndryshme. Në 1 538 mjete me bojë të ndryshueshme u zgjodhën 41 kode ngjyrash. Në të katër nisjet kontrolli fillestar me 2 449 mjete dhe 1 734 njerëz nuk gjeti mbivendosje mjet–mjet, mjet–ndërtesë, mjet–këmbësor, këmbësor–ndërtesë ose këmbësor–këmbësor. Ky kontroll nuk mat aksidentet gjatë lëvizjes.

## Kontrolli i renderimit

Këto janë prova WebGL të izoluara të modeleve origjinale, me kamerë prove, ndriçim të njëjtë dhe qiell sintetik. U përdorën ngarkuesi, përgatitja e shablloneve të automjeteve nga `cityBaseRenderer.ts`, materiali, skeleti i qytetarit, vendi i shoferit dhe targat e lojës. Fotot përfaqësojnë disa makina të mostrës 2026 në ndriçim prove. Nuk matin shpejtësinë e qytetit.

| Jaguar I‑Pace | Audi A8 |
| --- | --- |
| ![Jaguar me shofer dhe targë](jaguar.webp) | ![Audi me targë](audi.webp) |
| Ford Focus nga përpara | Ford Focus nga pas |
| ![Focus jeshil](focus-green.webp) | ![Focus i kuq](focus-red.webp) |

![Targa fiktive në një Jaguar](plate.webp)

Te Focus, të dy disqet në të majtë ishin nga brenda. Te 456 pikat afër qendrës së secilit disku u mat mesatarisht −87 mm nga ana e jashtme kundrejt +87 mm për rrotat e djathta. Korrigjimi përdor qendrën e rrotës pas montimit dhe nuk ndryshon gjeometrinë, drejtimin apo shpejtësinë e rrotullimit. Te skeleti i këmbësorit, këmbët poshtë kyçit ishin lidhur me rrënjën. Te kopja e shoferit ato lidhen me kërcinjtë përpara pozimit të gjunjëve dhe krahëve.

## Si të numërohet trafiku

Nga rrënja e projektit, me Node 24, përdor të njëjtën hartë dhe të njëjtën hyrje si loja. Ky kontroll nis pa profil të ruajtur.

```sh
node --input-type=module <<'JS'
import {createState,FREE_ROAM} from './webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {roadVehicleFor} from './webapp/src/games/tiranastreets-november/shared/vehicleCollection.mjs';
import {civilianPaint,CivilianPlateRegistry} from './webapp/src/games/tiranastreets-november/shared/civilianAppearance.mjs';
for(const seed of [undefined,2026,2027,42]){
  const state=createState([{id:'local',name:'You'}],FREE_ROAM.id,'solo',false,'normal',seed);
  const cars=state.traffic.filter(c=>!c.service&&!c.forceVehicle&&roadVehicleFor(c));
  const registry=new CivilianPlateRegistry();
  const brands=Object.groupBy(cars,c=>roadVehicleFor(c).id);
  const palette=cars.map(c=>civilianPaint(roadVehicleFor(c).id,c.id)?.color).filter(Boolean);
  console.log(seed,cars.length,brands.benz.length,new Set(cars.map(c=>registry.plateFor(c.id))).size,new Set(palette).size);
}
JS
```


| Focus me disqet e kthyera nga brenda | I njëjti Focus pas korrigjimit |
| --- | --- |
| ![Discuri orientate spre interior](focus-rims-before.webp) | ![Discuri orientate spre exterior](focus-green.webp) |

Në provën e veçantë në rrugën e lojës me Chromium 390 × 844, fiksova shortin 2026 dhe kamerën pranë `traffic-1195`. Pas ngarkimit, në kuadrin e parë u verifikuan modeli `city-ev`, numri `AB 136 AR` dhe gjendja e dukshme e mjetit dhe shoferit në skenë. U regjistruan 737 thirrje vizatimi dhe 3 043 665 trekëndësha për këtë kënd. Leximi i figurës WebGL e tejkaloi afatin. Lexueshmëria e targës në këtë kuadër mbetet e pakonfirmuar. Pritja e qëllimshme për modelet e bën këtë provë të papërshtatshme për matjen e kohës së hapjes.

## Tirana 27 · Hapja e Career

Baza e krahasimit është `93f99ec9`. Prova nis në `/games/tiranastreets?mode=ai&activity=street-career`, në këmbë.

## Çfarë ndryshoi

- Modeli i përgatitur në zgjedhjen e personazhit mund të presë deri në 240 sekonda për hyrjen e parë në lojë. Pas përdorimit rikthehet afati i zakonshëm prej 120 sekondash. Kufijtë mbeten dy modele dhe 24 MiB gjithsej. Leximet e përsëritura brenda të njëjtës fazë nuk ia shtyjnë afatin.
- Për tetë modelet vendore të këmbësorëve në Career, kufiri i pritjes është 10 sekonda pa progres dhe maksimumi 45 sekonda për transferim. Për automjetet, afati 60 sekonda i ngarkuesit të përbashkët nis kur lirohet radha. Pas skadimit, një kërkesë e re pranë kamerës mund të provojë përsëri vetëm një herë, pas të paktën dy sekondash. Anulimi gjatë daljes dhe skedarët e pavlefshëm nuk shkaktojnë riprovë automatike.
- Kamera dhe përplasjet llogarisin kufijtë e çdo objekti me një kalim mbi konturin. Për çdo hyrje kontrollohen në rend largësie dyert e mundshme. Testi i plotë i poligonit me oborre bëhet vetëm për fqinjët që mund të mbulojnë pikën. Kërkimi në çati ndalet për një kandidat sapo një brinjë e përjashton.
- Kërkimi i stacioneve ruan rendin e hartës dhe kontrollin e vendit të lirë për autobusin. Për orientimin e fasadave kërkimi për rrugën më të afërt zgjerohet kur zona fillestare nuk mjafton. Hyrjet e shënuara dhe pikat e konfirmuara vazhdojnë të kenë përparësi.

## Matje të veçuara

Node 24.22.3 në një kompjuter të përbashkët. Variantet u ekzekutuan në të njëjtin proces mbi të njëjtat të dhëna. Vlerat janë mediana në ms për çdo punë të plotë. Ngarkesa e kompjuterit ndryshonte. Rreshtat matin punë të ndryshme dhe nuk duhen mbledhur.

| Punë | Mostra | Para | Pas |
|---|---:|---:|---:|
| Zgjedhja e 32 hyrjeve në 34 084 ndërtesa, pa përdorur rezultatin e ruajtur | 7 | 5 630,73 | 300,30 |
| Orientimi i 28 fasadave dhe 560 vendeve në 99 544 segmente | 5 | 3 414,32 | 2 272,99 |
| Kufijtë për kamerën, 1 377 konture qendrore, kohë CPU | 11 | 8,11 | 1,56 |
| Kufijtë për përplasjet në të njëjtat konture, kohë CPU | 11 | 16,86 | 1,85 |
| Kërkim në 1 135 segmente me 44 stacione qendrore | 9 | 21,58 | 5,46 |
| Po ato segmente me 367 pika periferike prove | 9 | 49,25 | 1,55 |

Rezultatet e dy varianteve u krahasuan drejtpërdrejt, përfshirë pozicionet, orientimet dhe lartësitë. U krahasuan gjithashtu 7 112 mostra të terrenit. Matja e autobusëve përdori të gjitha kandidaturat me hapësirë të lirë. Hyrjet u matën me një objekt të ri `{buildings:WORLD.buildings}` për çdo kalim që të mos përdorej rezultati nga `WeakMap`. Matja e fasadave përdori `frontage` për objektet tregtare të veçanta dhe `CITY_PLACES.sites`, me `CITY_SOURCE.entrances` për këto të fundit.

## Prova në lojë

Hapa komponentin e rrugës `BlackwaterNovember.jsx` me BrowserRouter, në dy paketime të veçanta me esbuild dhe asetet lokale të lojës. Chromium 156, SwiftShader, DPR 1, cilësia automatike. Matjet u morën në konstruktorin e Career dhe menjëherë pas thirrjes së renderuesit. Kjo matje nuk përfshin hyrjen në llogari apo menutë e aplikacionit dhe nuk përcakton kur GPU-ja ka përfunduar punën.

Në provën e ecjes me përmasa 390 × 844 moti i lojës ishte rastësor. Herën e parë ra shi dhe të dytën ishte thatë. Sinjali i gatishmërisë erdhi në 75,40 dhe 51,69 sekonda, ndërsa thirrja e parë e vizatimit përfundoi në 124,86 dhe 92,24 sekonda. Këto dy kohë nuk izolojnë ndikimin e kodit. Kapja e pamjeve nga WebGL shtoi vonesa të mëdha pas thirrjes së parë. Nuk ka matje të besueshme të FPS në këtë provë.

Komanda W u dha pas kuadrit 1 dhe u lëshua pas kuadrit 8. Koordinatat dhe koha e simulimit përputheshin në kuadrot 1, 3, 8 dhe 18. Në kuadrin 8 personazhi kishte përshkuar 2,176 m. Qyteti dhe modeli i Turit u shkarkuan një herë në secilën provë. Në të dyja pati anulime të shkarkimeve dytësore në kushte ngarkese të lartë. Prova me kohëmatës të kontrolluar verifikon riprovën dhe kufirin e saj. Nuk konfirmon rikuperimin e çdo modeli në telefon.

### E njëjta orë dhe i njëjti mot në 360 × 800

Krahasimi i ngarkimit u bë përpara ndryshimit të përzierjes së trafikut. Ora e lojës ishte 11:41, mot i kthjellët, vlera fillestare e mjedisit 4. Një provë për variant në kompjuter të përbashkët me SwiftShader.

| Matja | Para | Pas |
| --- | ---: | ---: |
| Hyrja në runtime | 23,26 s | 36,04 s |
| Krijimi i simulimit | 3,07 s | 2,76 s |
| Krijimi i renderuesit | 24,29 s | 46,59 s |
| Gatishmëria nga nisja | 54,58 s | 98,69 s |
| Kthimi i thirrjes së parë të renderimit | 92,72 s | 172,90 s |
| Thirrje vizatimi | 388 | 387 |
| Trekëndësha | 780 354 | 776 108 |
| Tekstura | 93 | 93 |

Në provën me mot të kontrolluar hapja rezultoi më e ngadaltë. Ka ndryshime të mëdha në kohën e ngarkimit edhe përpara nisjes së simulimit. Përfitimet e veçuara të CPU-së nuk vërtetojnë një hapje më të shpejtë në pajisjen e lojtarit. Koha e leximit të figurës nga GPU nuk përfshihet në kthimin e thirrjes së parë.

| Para | Pas |
| --- | --- |
| ![Qartë para](clear-before.webp) | ![Qartë pas](clear-after.webp) |
| ![Ecja para](walk-before.webp) | ![Ecja pas](walk-after.webp) |


## Kontrolli i integrimit

Kaluan 119 teste Node dhe 22 teste Vitest, si dhe kontrolli i TypeScript për Career. Testet përfshijnë gjashtë autobusët në simulimin e qytetit, hyrjet e lokaleve, rikthimin nga tavolinat, përplasjet me mjetet, shkallët dhe rikthimin e një modeli pas skadimit. Katër testet e reja të memories së përkohshme dështuan fillimisht në kodin e vjetër.

Në fazën e përzierjes së modeleve, përpara rregullimeve të fundit të pamjes, Vite përpunoi aplikacionin me konfigurimin e projektit në memorie me `write:false` dhe prodhoi 324 rezultate, përfshirë 264 pjesë JavaScript. Ky kontroll nuk ekzekutoi gjenerimin paraprak, kopjimin e dosjes publike apo paketimin për publikim. Asnjë provë në Android, Telegram ose iOS fizik. Hapi i radhës është matja në telefon e ngarkimit të `WorldEnhancements`, ndërtimit të fasadave dhe kostos së kuadrit të parë.
## Si të përsëriten kontrollet

Në të dy versionet, nga rrënja e projektit, për të matur hyrjet pa përfshirë importin e hartës mund të përdoret kjo provë me Node 24. Në krahasimin e mësipërm alternova implementimet në të njëjtin proces dhe krahasova rezultatet me `deepStrictEqual`.

```sh
node --input-type=module <<'JS'
import {WORLD} from './webapp/src/games/tiranastreets-november/shared/world.mjs';
import {buildingAccessSites} from './webapp/src/games/tiranastreets-november/shared/buildingAccess.mjs';
const times=[];
for(let i=0;i<9;i++){
  const t=performance.now();
  const sites=buildingAccessSites({buildings:WORLD.buildings});
  const ms=performance.now()-t;
  if(i>1)times.push(ms);
  console.log(sites.length,ms);
}
console.log('median ms',times.sort((a,b)=>a-b)[3]);
JS
```

```sh
node --test --test-concurrency=1 test/tiranaCareerPlayerWarmup.test.mjs test/tiranaAssetStreaming.test.mjs test/tiranaSoloCityWarmup.test.mjs test/tiranaCoreCityParseRetry.test.mjs test/tiranaCityStartup.test.mjs test/tiranaCareerAppearanceGate.test.mjs test/tiranaAutoNeutralLifecycle.test.mjs test/tiranaNeutralDetailPreference.node.mjs test/tirana27-footprint-bounds.test.mjs test/tirana27-frontage-selection.test.mjs test/tirana27-transit-starts.test.mjs
node --test --test-isolation=none test/tirana27-access-selection.test.mjs test/tiranaStreetTransit.test.mjs test/tiranaOuterTransit.test.mjs test/tiranaInstitutionGuardIndex.test.mjs test/tiranaCitySource.test.mjs "webapp/src/games/tiranastreets-november/street-career/spatialVehicleQueries.test.mjs" "webapp/src/games/tiranastreets-november/street-career/royaleRoofStairs.test.mjs" "webapp/src/games/tiranastreets-november/street-career/city/venues.test.mjs"
node --test --test-isolation=none test/tirana27-fleet-checkpoint.test.mjs test/tirana27-career-fleet.test.mjs test/tiranaVehicleReview.test.mjs test/tiranaDriverCockpitFraming.test.mjs test/tiranaCivilianAppearance.test.mjs webapp/src/games/tiranastreets-november/shared/citySpawn.test.mjs webapp/src/games/tiranastreets-november/street-career/streetKitOnly.test.mjs
npm --prefix webapp run test:navigation -- RoadDriverSeat FocusWheels CivilianVehicleAppearance SharedHumans CollectionVehicleVisuals --no-file-parallelism
webapp/node_modules/.bin/tsc -p webapp/tsconfig.street-career.json
```
