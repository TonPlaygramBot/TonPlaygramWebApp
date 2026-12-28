# Tirana 27 · Ngarkimi i makinave në Career

Baza e krahasimit është `fb431e2d`. Ky ndryshim prek vetëm mënyrën si Career kërkon skedarët e koleksionit dhe përgatit shoferët. Modelet GLB, materialet, trafiku, përplasjet dhe pamja e Turit mbeten të njëjta.

## Si punon

Përzgjedhja vazhdon të ndjekë deri në 12 mjete. Mjeti i lojtarit dhe makinat brenda 260 m kanë përparësi. Jashtë kësaj rrezeje loja mban një rezervë prej 16 m dhe shton distancën që të dy mjetet mund të përshkojnë në katër sekonda, deri në kufirin ekzistues prej 140 m shtesë. Kur të dyja palët janë të ndalura, mjafton një model shtesë aty pranë. Makinat në lëvizje e zgjerojnë rezervën edhe kur lojtari ecën në këmbë.

Shkarkimi paraprak fillon kur të kenë mbaruar kërkesat aktuale. Përdor një nga dy vendet e shkarkimit të koleksionit. Nëse dështon, loja e provon modelin përsëri kur makina hyn në rreze. Një vend bosh ose i zënë nga lojtari nuk kërkon më krijimin e një skeleti të fshehur shoferi. Shoferët e kolonave civile mbeten në vendet e tyre.

## Matja me gjendjen fillestare

Gjeneruam trafikun me `createState([{id:'local',name:'You'}],FREE_ROAM.id,'solo')` nga `tiranastreets-november/shared/engine.mjs`. Nga 15 makina dhe 2 408 mjete trafiku, 231 kishin model të koleksionit. Për secilën pikë nisëm një instancë të re të `CollectionVehicleVisuals` në versionin bazë dhe në kandidatin me `careerStreaming:true`. Përdorëm pozicionet e njëjta përpara hapit të parë të simulimit. Në këtë provë në Node, ngarkuesi regjistroi kërkesat deri në `whenIdle()` me dekodim të simuluar. Mblodhëm madhësitë reale të GLB-ve të ndryshme të makinave te `webapp/public`. Modeli i përbashkët i shoferit përjashtohet në të dyja anët.

| Pozicioni X, Z (m) | Makina brenda 260 m | Modele të kërkuara | Bajtet para | Bajtet pas | Skedarët e shtyrë |
| --- | ---: | ---: | ---: | ---: | --- |
| Nisja (−23,77 / 192,64) | 5 | 9 → 6 | 46 968 000 | 36 260 108 | Jaguar, BMW, Ford |
| Sheshi Skënderbej (0 / 0) | 9 | 9 → 8 | 57 575 744 | 41 234 476 | Fiat |
| Te 15-katëshi (−14 / −228) | 9 | 11 → 10 | 68 094 236 | 64 484 112 | BMW |

Duke kaluar 32 m/s si shpejtësi të mjetit me të njëjtat koordinata, të tre pozicionet kërkuan të njëjtat modele si më parë. Ky është një kontroll i rrezes, pa simuluar udhëtimin e plotë.

Këto vlera matin punën që i kërkohet ngarkuesit të koleksionit. Renderuesi bazë ngarkon edhe vetë Ford, Audi dhe Benz me një cache të përbashkët. Pa llogaritur Ford-in, diferenca në nisje është 7 231 300 bajte. Modelet mund të kërkohen më vonë kur trafiku ose lojtari lëvizin. Këto ngarkime janë opsionale dhe nisin pas gatishmërisë së qytetit.

## Ndërrimi i zonave

Prova e veçuar në Node përdori pikat e mësipërme. Pas dy sekondash në vend, koordinatat e vëzhguesit dhe të makinës së tij kaluan në vijë të drejtë nga nisja në shesh me 16 m/s, te hoteli me 32 m/s dhe përsëri në nisje me 22 m/s. Pozicionet e trafikut tjetër u mbajtën të pandryshuara. Pas çdo hapi të dhënat e simuluara u lanë të ngarkoheshin plotësisht. Kjo provë kontrollon përzgjedhjen dhe dorëzimin e modeleve, pa matje të rrjetit, fizikës ose FPS.

Në 30, 60 dhe 120 Hz, përkatësisht 1 213, 2 425 dhe 4 849 hapa për secilin version, makina e lojtarit mbeti e pranishme gjatë gjithë lëvizjes. Në të dyja versionet dhe në secilën frekuencë pati dy raste kur një makinë tjetër e përzgjedhur mungoi për një hap. Nuk u shfaqën makina jashtë përzgjedhjes. Thirrjet te ngarkuesi, përfshirë shoferin, ranë nga 10 në 7 në hapje dhe arritën gjithsej 14 në secilin version gjatë rrugëtimit.

## Pamjet nga Career

| Baza `fb431e2d` | Dega e provës `4fd08e69` |
| --- | --- |
| ![GTI para](before.jpg) | ![GTI pas](after.jpg) |

Në Chromium me SwiftShader në Linux hapëm lokalisht `BlackwaterNovember.jsx` me React dhe BrowserRouter në `/games/tiranastreets?mode=ai&activity=street-career`. Përdorëm esbuild dhe skedarët publikë të projektit. Ekrani i emuluar ishte 360 × 800, DPR 1, profili Battery dhe kanavaca 324 × 720. Pamjet tregojnë vetëm kanavacën e lojës.

Kontrolluam një kuadër në dritën e ditës me orën e skenës 45, farën 123 dhe kamerën në sytë e lojtarit, 1,70 m mbi nivelin lokal, FOV 70,36°. Drejtuam shikimin nga GTI. Në një provë paraprake zhvendosja e kamerës jashtë personazhit në modalitetin e vetës së parë krijoi pamje të gabuar. E përjashtuam atë provë dhe i rimatëm të dy versionet nga pozicioni i syve.

Prova fiksoi gjendjen e flotës në përditësimin e parë, zgjati afatet e ngarkimit në CPU dhe priti përfundimin e punës së ngarkuesit. Përpara kapjes la tetë hapa me kohë simulimi zero për vendosjen e makinave dhe të shoferëve. Nuk pati gabime të flotës. Të njëjtat pesë makina u vendosën në skenë. Nga nëntë modele të ngarkuara në bazë mbetën gjashtë, përfshirë Land Rover të përgatitur paraprakisht.

Të dy skedarët JPEG janë identikë bajt për bajt. Në secilin kuadër, nga 461 thirrje vizatimi dhe 933 725 trekëndësha, koleksionit i përkisnin 51 thirrje dhe 348 310 trekëndësha. Three.js raportoi 133 tekstura. [Të dhënat e dy kuadrove](frames.json) përfshijnë identifikuesit e modeleve dhe matjet e papërpunuara. Koha e vizatimit të vetëm në CPU u rrit nga 171,45 në 184,35 sekonda në dy procese konkurruese. Kjo kapje e kontrolluar me kompilim fillestar nuk mat FPS, p95, memorien e GPU-së ose kohën deri te kontrolli i parë. Nevojitet ende provë në telefon dhe WebView me rrjet të ngadaltë për shfaqjen e mjeteve gjatë afrimit.

## Riprodhimi

Nga rrënja e projektit me Node 24 dhe varësitë e instaluara, ekzekutohen këto prova.

```sh
npm --prefix webapp run test:navigation -- CollectionVehicleVisuals CityStartup --maxWorkers=1 --minWorkers=1 --testTimeout=30000
node --test --test-concurrency=1 test/tiranaAssetStreaming.test.mjs test/tiranaMobileQuality.test.cjs
(cd webapp && node node_modules/typescript/bin/tsc --noEmit -p tsconfig.street-career.json)
```

Kaluan 12 prova Vitest, 11 prova Node dhe kontrolli TypeScript i Career. Testet e reja përdorin klasën e nëntorit. Testet Node përfshijnë edhe regresionin e klasës së mëparshme dhe cache-it të përbashkët. Për të rikthyer sjelljen e mëparshme në Career, vendos `careerStreaming:false` në konstruktorin e flotës në `cityBaseRenderer.ts`.
