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
| Thirrje vizatimi dhe trekëndësha | 9 dhe 2 796 | 9 dhe 2 844 |
| Hyrja 360 × 800 | ![Hyrja bazë](lobby-base.jpg) | ![Hyrja me korniza](lobby-new.jpg) |
| Thirrje vizatimi dhe trekëndësha | 8 dhe 2 794 | 12 dhe 3 358 |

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
