# Tirana 27 · Sheshi Skënderbej dhe Karriera

Pika e nisjes është `9138f78f`. Hyrja e lojës është `/games/tiranastreets?mode=ai&activity=street-career`. `isStrictCareerEntry` dhe përjashtimet për Story dhe Royale përcaktojnë `careerDetail`. Për ta provuar pa shtresën grafike, jepi `careerDetail` vlerën `false` te konstruktori i StreetCareerRuntime. Parametri origjinal për pamjen e Turit mbetet i paprekur. Dy provat e semaforëve dhe korrigjimi i parangarkimit kanë komite të veçanta.

## Qendra

Përdorëm arkivin e projektit [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0, marrë më 12 shtator 2026. [Regjistri i shqyrtimit](../../assets-source/tirana-urban/square-review.json) ruan origjinën 41.3275, 19.8188, rrezen 350 m, identifikuesit e nyjeve, koordinatat dhe referencat. Për çdo objekt `compareArea` dha `precision`. Diferenca mat largësinë e një nyjeje të projektuar nga kulmi përkatës i konturit në lojë. Tri pikat e para janë jokolineare. Hoteli shërbeu si kontroll i katërt. Këto matje kontrollojnë përputhjen e brendshme me hartën. Saktësia në terren, gjendja e sotme dhe dimensionet e hyrjeve kërkojnë verifikim të jashtëm.

| Objekti OSM | Referenca vizuale e arkivit | Diferenca | Punimi |
| --- | --- | ---: | --- |
| Banka e Shqipërisë 236566880 | 02.12.2017 | 3,73 mm | Lidhje me radhë të alternuara tullash, fuga, reliev dhe ashpërsi |
| Bashkia 175108137 | 21.09.2018 | 5,18 mm | Suva dhe thekse tulle në ngjyrat ekzistuese |
| Pallati i Kulturës 1249637844 | 17.04.2014 | 5,40 mm | Hijëzim në thellësi të portikut dhe reliev i gurit në materialin ekzistues |
| Tirana International 236566876 | 06.12.2015 | 5,37 mm | Xhama sipas kornizave, perde, ndriçim i shkallëzuar, yje, hyrje me doreza dhe korniza |

Hyrja është interpretim origjinal nga referenca e datuar, modeluar në Blender 4.3.2. Nuk u përdor Concept Studio OSM, fotogrametri ose fotografi si tekstura. Modeli i ri nuk ndryshon konturin, çatinë e uljes, fizikën, lartësitë ose dyert funksionale. Pika e sektorit 500 m është (-500, -500). Eksporti kalon një herë në Y lart. Kontrolli mbetet `runtimeReady:false`. Vetëm [GLB i ngjeshur](../../webapp/public/assets/tirana-streets/career-square/hotel-entrance.glb) shkon në lojë. Meshoptimizer 1.1.1 ruan 516 trekëndëshat dhe ul skedarin nga 31 572 në 22 604 B. Kjo është një shtesë opsionale prej 22 604 B përballë versionit bazë pa hyrjen.

`CareerEntrance` kërkon hyrjen përmes CityAssetLoader vetëm kur gjen fasadën përkatëse. Pragu i dukshmërisë është 72 m në profilin ekonomik dhe 120 m në atë normal. Parangarkimi fillon 32 m më herët. Largimi mbi prag plus 60 m liron rrjetat e materialet dhe anulon ngarkimin. Në gabim mbetet fasada origjinale. Riprovimi bëhet në rihyrje. Nuk ka rrjetë të dytë qyteti ose rrafsh shtesë terreni.

## Kontroll grafik i izoluar

Pamjet vijnë nga i njëjti funksion `internationalHotelExterior`, me opsionin e ri fikur dhe ndezur. Chromium, SwiftShader, ACES, diell dhe hemisferë fikse, kamera në 1,65 m. Janë pamje të modelit të izoluar pa rrugë, lojtar dhe HUD. Numrat tregojnë vetëm koston e objektit në këtë provë.

| Pamja | Pa shtesën | Me shtesën |
| --- | --- | --- |
| Hoteli 390 × 844 | ![Hoteli bazë](hotel-base.jpg) | ![Hoteli me xhamat e rinj](hotel-new.jpg) |
| Thirrje vizatimi dhe trekëndësha | 9 dhe 2 796 | 9 dhe 2 902 |
| Hyrja 360 × 800 | ![Hyrja bazë](lobby-base.jpg) | ![Hyrja me korniza](lobby-new.jpg) |
| Thirrje vizatimi dhe trekëndësha | 8 dhe 2 794 | 12 dhe 3 416 |

**Hyrja kur GLB-ja vonohet ose mungon.** Te varianti i ri gjashtë ndarjet e derës zëvendësojnë pjesën qendrore të brezit të xhamit. Kornizat e thjeshta në thellësinë 27 mm ndajnë të njëjtat materiale me fasadën. Pjesa e pasme e modelit të hollësishëm fillon në 56 mm dhe mbulon variantin e thjeshtë. Kjo e mban numrin e thirrjeve në 8 nga afër deri në ngarkimin e GLB-së. Përkundrejt PR #27054 shtohen 58 trekëndësha. Fotoja e mëposhtme u mor në provën e izoluar të hotelit para shfaqjes së modelit të afërt.

![Gjashtë ndarjet me modelin e afërt të fikur](lobby-wait.jpg)

![Tekstura S65 me të dhëna të kontrolluara](s65-texture.png)

Ekrani qendror i Mercedes S65 përdor materialin e kopjes së kabinës W221. `Object_23` fshihet gjatë përdorimit të `Object_19`. Shfaq rrugën e zgjedhur, kthesën, distancën, shpejtësinë, kohën, mesataren, stacionin ekzistues, volumin dhe gjendjen e radios. Përditësohet kur ndryshojnë të dhënat, maksimumi 10 herë në sekondë gjatë vizatimit. Komandat ekzistuese të hartës dhe radios mbeten aktive. Pamja më sipër përdor një itinerar prove dhe radion e fikur. Kontrolli i drejtimit të shikimit është bërë veçmas me modelin real të kabinës.

## Rrugët dhe lëvizja

Kontrolli `--career` lexon WORLD e Karrierës. Numëroi 923 qeliza të populluara 250 m, 34 084 regjistrime ndërtesash dhe 99 544 segmente rrugësh dhe shtigjesh. 28 634 regjistrime mbajnë etiketën burimore të lartësisë së panjohur. Kjo nuk përcakton sa ndërtesa shfaqen gabimisht njëkatëshe. Disa përdorin profile ose modele të rishikuara. Para ndryshimit të lartësisë duhet kontrolluar secili rast.

- Në të gjithë hartën janë zgjeruar materialet për asfaltin e përshtatshëm, skajet e vijave, fugat e pllakave dhe grilat në banesat e zakonshme. Riparimet janë interpretim artistik i lidhur me koordinatat e hartës. Filtri përjashton sipërfaqet e rishikuara, kalimet, urat, tunelet dhe kantieret. Profili i lehtë ruan kufizimet e hollësive. Nuk ka ndryshim fërkimi ose të lartësisë së rrugës.
- Te Lana përdoret dielli i skenës për majat e bimëve kur drita vjen nga pas. Efekti zbehet me retë dhe natën dhe përjashtohet në brezin ekonomik. Nuk ka dritë të re për bimë.
- [Kalimet dhe matjet e hapit](../qa173-movement.md) mbulojnë Ali Demin dhe Zhan d’Ark. Të 80 itineraret e përsëritshme përfunduan. Gjatë provës së pengesës në Ali Dem ngecjet ranë nga 9/20 në 0/20. Shputat e këmbësorëve proceduralë afër kamerës matin trotuarin në thembër dhe përpara. Pamja e Turit mbetet e njëjtë.
- Goditjet metalike përdorin copëzat e rezervuara. Shkëlqimi orientohet sipas shpejtësisë gjatë 38% të parë të jetës. Kur grupi është bosh ndalet dërgimi i të dhënave të tij në GPU.
- Parangarkimi i qytetit mund të merrte fund gjatë përgatitjes së skenës. Vetëm kalimi i parë nga shkarkimi paraprak aktiv në kërkesën kryesore rinovon një herë afatin normal. Testet me kohë të kontrolluar riprodhuan të dy gabimet në bazë dhe kaluan pas korrigjimit.

## Burimet teknike dhe riprodhimi

[Regjistri i referencave të projektit](../qa171.md) fikson versionet dhe licencat. Këtu ripërdoren teknikat e reflektimit të Wicked Engine, brezat e Terrain3D, faza e hapit nga ozz-animation, evolucioni i grimcave nga Effekseer dhe maska ekzistuese FastNoise Lite. Recast/Detour dhe Meshopt përdoren në përgatitje. Three.js dekodon Meshopt në lojë. Relievi i tullës gjenerohet në kod. Nuk u krye eksport i ri Material Maker ose provë e re me Jolt apo Voxel Tools. Nuk u shtua motor i dytë, bibliotekë ose shërbim në telefon.

Nga rrënja e repos, me Node 24, Blender 4.3.2 dhe varësitë ekzistuese, komanda e Blender-it rigjeneron skedarin e redaktueshëm dhe GLB-në burimore. Ruaj më parë redaktimet manuale. Kontrolli grafik përdor Chromium lokal dhe shkruan vetëm në direktorinë e zgjedhur.

```sh
node scripts/audit-tirana-city-cells.mjs --career > /tmp/career-cells.json
node webapp/scripts/tirana/prepareSquareDetail.mjs
blender -b --factory-startup -t 2 --python-exit-code 1 --python webapp/scripts/blender/export_career_square.py
node webapp/scripts/tirana/packSquareDetail.mjs
CHROMIUM_PATH=/usr/bin/chromium node webapp/scripts/tirana/reviewCareerModels.mjs /tmp/career-models
node --test test/tiranaSoloCityWarmup.test.mjs test/tiranaAssetStreaming.test.mjs test/tiranaCityStartup.test.mjs test/tiranaCoreCityParseRetry.test.mjs
npm --prefix webapp run test:navigation -- CareerEntrance InternationalHotelExterior OperaPorticoFinish OperaPalace CareerSurfaces curbScanMaterial asphaltMask CombatEffects LanaBanks S65Display
```

## Verifikimi pas integrimit

Gjendja e kontrolluar është `d2fdc99e` në `main`. Pema e skedarëve është e njëjtë me atë të `bd485101` në [PR #27054](https://github.com/TonPlaygramBot/TonPlaygramWebApp/pull/27054). Korrigjimet për anën e trupit dhe për llojin e pajisjes së marshimit janë vetëm deklarime tipesh.

| Prova | Rezultati |
| --- | --- |
| Nxjerrja e OSM me Python | 4 nga 4 |
| 12 skedarët Node për Blender, rajonin, gjurmët, sheshin, uljen, Piramidën dhe realizmin | 104 nga 104. Ulja në kullë në 56,21 m dhe në verandë në 11,80 m |
| Parangarkimi dhe përdorimi i të dhënave të qytetit | 21 nga 21. Dy rastet e reja dështuan në bazë |
| Kontrolli i identitetit dhe parangarkimit të personazhit | 12 nga 12 |
| Hyrja e hotelit, grimcat dhe bimësia e Lanës | 24 nga 24 |
| Pallati i Kulturës dhe hoteli | 3 te OperaPalace, 2 te InternationalHotelExterior dhe 2 te OperaPorticoFinish. Te portiku kontrolli i tabelave numerike tejkaloi afatin fillimisht. Kaloi pas krahasimit të drejtpërdrejtë |
| Mercedes S65 | 2 nga 2 për udhëtimin dhe kabinën, me modelin benz.glb. Pa transmetim radio |
| Shkarkimi, identiteti dhe dekodimi i Turit në Chromium lokal | 11 783 172 bajte, 3 rrjeta me skelet, 3 klipe. Kjo provë nuk përfshin qytetin |

Për të izoluar një gabim të personazhit në shfletues përdor komandën më poshtë. Ajo thërret ngarkuesin e vërtetë me afatin, madhësinë dhe SHA-256 e Career. Nuk ndryshon skedarët e lojës.

```sh
CHROMIUM_PATH=/usr/bin/chromium node webapp/scripts/tirana/reviewCareerModels.mjs --player-only
node --test test/tiranaCareerAppearanceGate.test.mjs test/tiranaCareerPlayerWarmup.test.mjs
```

`npm --prefix webapp run build` u ndal gjatë `vendor:external-assets` në hapin paraprak. Për metadatat e ArmChair_01 duheshin 3 917 bajte. Mbeteshin rreth 276 MiB hapësirë e lirë dhe skripti kërkonte rezervë 2 GiB. Nuk u ul rezerva e projektit.

## Skena e Career në Chromium

Këto janë pamje të kanavacës WebGL të faqes së lojës në versionin e PR #27054, përpara korrigjimit të dyerve gjatë ngarkimit. Hapëm lokalisht faqen `BlackwaterNovember.jsx` me React dhe BrowserRouter në rrugën e Career, me paketim esbuild për diagnostikim. Kamera dhe pozicioni i lojtarit u vendosën në pika të kontrolluara për çdo kuadër. Këndi vertikal ishte 74°, fara e motit 123, ora e simulimit 13:59, kthjellët. HUD-i i React është jashtë kanavacës. Gjatë provës nuk pati udhëtim të lirë, navigim në aplikacionin e plotë ose llogari reale.

| Hoteli nga sheshi | Pallati i Kulturës |
| --- | --- |
| ![Hotel dhe kulla pas tij](career-square.jpg) | ![Kolonat e portikut](career-opera.jpg) |
| Hyrja para korrigjimit | Pamja ajrore |
| ![Fasada gjatë ngarkimit](career-door-before.jpg) | ![Sheshi nga lart](career-air.jpg) |

Chromium me SwiftShader, 360 × 800 në emulim, profili ekonomik, kanavaca 324 × 720. Të dhënat janë lexime të veçanta të `renderer.info` për kuadrin e treguar, pas vizatimit të skenës.

| Pamja | Kamera x, y, z në m | Synimi x, y, z në m | Thirrje | Trekëndësha | Tekstura |
| --- | --- | --- | ---: | ---: | ---: |
| Hotel | -9, 1.66, -184 | -15, 24, -248 | 261 | 1 011 700 | 84 |
| Hyrje | -14, 1.68, -228 | -18, 3, -237 | 296 | 1 791 572 | 84 |
| Opera | 3, 1.7, -123 | 80, 7, -139 | 293 | 1 027 291 | 98 |
| Nga lart | -58, 160, 36 | -26, 1, -118 | 226 | 1 031 349 | 102 |

Pamja e afërt tregoi një brez të mbyllur poshtë xhamave. Gjatë atij kuadri grupi i GLB-së së hyrjes ende nuk figuronte në skenë. Testi i ri me rreze dështoi në bazë poshtë pragut të dritares. Pamja ajrore ka boshllëqe në sfond. Nuk është verifikuar vazhdimësia e sektorëve gjatë drejtimit.

Afatet e pritjes 10–60 sekonda u zgjatën vetëm në provën e skenës për të lejuar renderim në CPU. Në 390 × 844 baza raportoi AbortError dhe gabim të pamjes së personazhit. Kandidati arriti ndërfaqen e Career pas riprovimit, por nuk ruajti kuadër përpara afatit. Në 360 × 800 kalimi i dytë i orës arriti vetëm 16:04, me mjegull. Nuk kemi krahasim të plotë ditë/natë, shi, Android, Telegram, iOS, Galaxy S25 Ultra, FPS, p95, bajte të plota të rrjetit ose kohë të besueshme deri në komandën e parë.

## Korrigjimi i hyrjes pas provës në qytet

Përveç përmirësimit të fasadës, hyrja prej 22 604 bajtesh kërkon vendin e parë të lirë para objekteve të zakonshme në pritje. Nuk hapet kanal i katërt. Aktivizohet vetëm gjatë afrimit në Career. Testi mbajti tri shkarkime të zëna, vendosi në pritje edhe një objekt tjetër dhe konfirmoi që hyrja u kërkua përpara tij. U dekodua GLB-ja e projektit dhe u verifikua dukshmëria. Nuk është vërtetuar që radha e shkarkimeve ishte i vetmi shkak i vonesës gjatë fotografimit.

- Kaluan 6 testet e CareerEntrance, 2 të InternationalHotelExterior dhe riprovimi i 21 testeve të ngarkimit të qytetit.
- Kontrolli i plotë i TypeScript për Career kaloi pas korrigjimeve të tipeve. Pas ndryshimit të hyrjes kaloi edhe kontrolli i përqendruar i tri moduleve të prekura.
- Për të përsëritur provën grafike me modelin e afërt të fikur, ndiq komandën e mësipërme për reviewCareerModels.mjs. Skedari i gjashtë është lobby-wait.jpg. Për të provuar mungesën e skedarit ose daljen gjatë shkarkimit përdor CareerEntrance.navigation.test.ts.

Paketimi i drejtpërdrejtë me Vite 4.5.14 kaloi me burimet lokale të PR #27054 dhe korrigjimet e tipeve, para shtesës së dyerve gjatë pritjes. U përpunuan 4 356 module. Për riprodhim, nga webapp përdor `node --max-old-space-size=4096 --input-type=module -e "import {build} from 'vite';await build({build:{outDir:'/tmp/tirana-vite-review',copyPublicDir:false}})"` me një direktori dalëse të re dhe hapësirë për asetet publike. Projekti përdor shtojcën e vet për kopjimin e aseteve. Vite raportoi ndarje joefektive të disa importeve dinamike dhe paketa të mëdha, përfshirë NativeLandmarkLayer me 19 087 644 bajte para kompresimit HTTP. Kjo provë nuk ekzekutoi prodhimin e paketave të shkarkimit pas Vite.

Pas përfshirjes së `c1fc8c3d` nga main, u ruajt edhe [piloti i personazheve të ambienteve](https://github.com/TonPlaygramBot/TonPlaygramWebApp/pull/27053). Kaluan 30 kontrolle të personazheve, kushteve të shfaqjes dhe ngarkimit të qytetit, përfshirë 21 kontrollet e mësipërme. Pamjet e sheshit dhe paketimi Vite i paraprijnë këtij bashkimi.

## Riprovimi vizual i dyerve në Career

Skena aktive e Career, versioni `a36a9edf`, me korrigjimin e dyerve dhe të radhës. E njëjta faqe dhe të njëjtat kushte të kontrolluara në Chromium si më lart. Komanda e ngarkimit të modelit të hyrjes ktheu HTTP 200. Regjistrimi konfirmoi mënyrën solo, pronarin e fasadës dhe shfaqjen e grupit të detajuar në skenë. Pozicioni i kamerës dhe synimi përputhen me rreshtin Hyrje në tabelën e mësipërme. Pamjet para dhe pas janë nga dy ngarkime në faza të ndryshme të përgatitjes së qytetit. Nuk mund t'i atribuohet çdo ndryshim në tokë ose numrin e objekteve vetëm fasadës.

| Para, pa modelin e afërt | Pas, duke pritur modelin |
| --- | --- |
| ![Para korrigjimit](career-door-before.jpg) | ![Konturi i dyerve gjatë shkarkimit](career-door-after.jpg) |
| Modeli i ngarkuar, ora 13:59 | Modeli i ngarkuar, ora 19:00 |
| ![Xhamat dhe dorezat](career-door-day.jpg) | ![Ndriçimi në hyrje](career-door-night.jpg) |
| Sheshi ditën në PR #27054 | Sheshi në mbrëmje pas korrigjimit |
| ![Hotel nga sheshi](career-square.jpg) | ![Hotel pas shiut](career-square-night.jpg) |

Në riprovim, fara 123 dhe 45 sekonda simulimi japin orën 13:59. Me 950 sekonda simulimi ora bëhet 19:00, me shiun të ndalur dhe lagështinë e mbetur 0,741. Vlera e natës e regjistruar në skenë kaloi nga 0 në 1. Nuk u provua një udhëtim gjatë reshjeve.

| Kuadri | Thirrje | Trekëndësha | Tekstura |
| --- | ---: | ---: | ---: |
| Hyrje gjatë shkarkimit | 297 | 1 792 864 | 82 |
| Hyrje me GLB, ditë | 319 | 1 784 470 | 125 |
| Hyrje me GLB, mbrëmje | 319 | 1 784 470 | 125 |
| Nga sheshi, mbrëmje | 275 | 1 061 614 | 114 |

Mbetet për t’u kontrolluar brezi i gjelbër midis shtrimit dhe hyrjes me një referencë të verifikuar në terren. Kostoja e kuadrit me afërsisht 1,8 milionë trekëndësha në profilin ekonomik kërkon matje në telefon. Pamjet nuk provojnë 30 ose 60 FPS.
