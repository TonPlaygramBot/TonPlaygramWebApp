# Tirana 27 · Hapja e Career

Krahasimi nis nga `f2ef89e503`. Përdor të njëjtin personazh, profil grafik dhe hartë në të dy versionet.

## Çfarë kontrolluam

- Panelet e fasadave shkruhen drejtpërdrejt në vargjet përfundimtare sipas ngjyrës dhe ndërtesës. Ruhet rendi i elementeve, përfshirë xhamat. Në 87 grupe, 475 rrjeta dhe 538 018 trekëndësha u përputhën koordinatat, normalet, UV-të dhe indekset. Në krahasimin binar ±0 u trajtuan si zero. Numri i rrjetave nuk është matje e thirrjeve të GPU-së.
- Indeksi hapësinor i detajeve rrugore ripërdor listën e qelizës për kërkime brenda saj. Rezultati lexohet pa ndryshime. Për kërkimet në disa qeliza ruhen rendi dhe heqja e dublikimeve. Tetë ndërtimet prodhuan të njëjtat 428 629 detaje, me të njëjtin SHA-256.
- Rrjeti i trafikut përdor çelësa numerikë për nyjet brenda kufijve dhe ruan trajtimin e koordinatave të rrumbullakosura në −0,00. U krahasuan të gjitha lidhjet, shkallët, pikat e nisjes dhe kërkimet për 54 682 nyje, 99 544 rrugë dhe 57 106 segmente grafi.
- Shfletuesit me `Uint8Array.fromBase64` shmangin kopjimin me cikël në JavaScript. Rruga ekzistuese mbetet për WebView më të vjetra. Shtresa e lagjeve dha të njëjtat 4 866 317 bajte të kompresuara dhe të njëjtat të dhëna pas dekompresimit.
- Vetëm kur Career kërkon modelin standard të Turit, skedari opsional i fytyrës mund të ngarkohet paralelisht me trupin. Zbatimi pret verifikimin e modelit. Dështimi ose anulimi nuk ndryshon pamjen bazë. Kufiri ekzistues prej 2,5 sekondash për instalimin nis kur trupi është gati.

## Matjet e pjesëve të veçanta

Host i përbashkët Linux x86-64, Node 24.22.3 dhe Chromium 156. Për CPU-në e Node u përdor `process.threadCpuUsage()` me hartën e ngarkuar. Verifikimi i rezultatit bëhet jashtë intervalit. Milisekondat janë mediana. Këto vlera nuk mblidhen për të parashikuar kohën e hapjes.

| Punë | Para | Pas | Mostra |
|---|---:|---:|---|
| Ndërtimi i ReferenceFacades me opsionet e Career | 8 630 | 3 352 | 4 para, 3 pas, procese të ndara me DOM të simuluar |
| Ndërtimi i grafit të trafikut | 1 014 | 442 | 3 çifte me rend të alternuar |
| Detajet e rrugëve pas ngrohjes | 6 032 | 4 307 | 3 çifte, njëra provë pas ndryshimit ishte 1,2% më e ngadaltë |
| Vetëm dekodimi Base64 i lagjeve | 152,5 | 23,6 | 5 çifte në Chromium, koha me performance.now() |

## Hyrja në lojë

U përdor komponenti real `BlackwaterNovember.jsx` me BrowserRouter në `/games/tiranastreets?mode=ai&activity=street-career`, në një paketë lokale esbuild me konfigurim prodhimi për React. Hyrja nis drejtpërdrejt te faqja e lojës dhe përjashton menunë kryesore, hyrjen në llogari dhe rrjetin e prodhimit. Çdo provë hap një Chromium të ri me SwiftShader, 390 × 844, prekjen aktive, DPR 1 dhe cilësinë auto. U përdorën vetëm skedarët lokalë. Trafiku dhe atmosfera kanë vlera fillestare të fiksuara në paketën e provës.

Koha matet nga nisja e navigimit te `StreetCareerRuntime.resume`, menjëherë pas aktivizimit të komandave dhe rifillimit të simulimit. Të dy versionet dhanë `ready=true`, `input.active=true` dhe `paused=false`. Ky çast i paraprin vizatimit të qytetit.

| Prova | Rendi | Para (s) | Pas (s) |
|---|---|---:|---:|
| Me punë paralele, ngarkesë e ndryshme | Para → Pas | 137,40 | 157,13 |
| Pas build-it | Para → Pas | 106,28 | 90,53 |
| Pas build-it, me kapje të skenës | Pas → Para | 81,40 | 83,98 |
| Mediana e tri provave | | 106,28 | 90,53 |

Ngarkesa e hostit luhatet. Rezultati i parë u përkeqësua gjatë punës paralele. Dy provat pas build-it u kryen njëra pas tjetrës. Madhësia e të dhënave të raportuara nga Resource Timing te aktivizimi i komandave ishte 70 723 161 dhe 70 727 764 bajte të dekoduara.

Për provën e fundit regjistruam edhe kthimin e parë nga `StreetRenderer.render` para leximit të pikselëve. Kjo pikë nuk mat çastin e saktë të shfaqjes fizike të kuadrit.

| Versioni | Nga nisja (s) | Thirrje vizatimi | Trekëndësha |
|---|---:|---:|---:|
| Para | 224,81 | 771 | 2097577 |
| Pas | 267,32 | 771 | 2097577 |

Skedarët PNG të dy pamjeve u përputhën bajt për bajt. Të dy regjistrimet përdorën 555 gjeometri dhe 134 tekstura. Me kapje aktive, aktivizimi i komandave dhe vizatimi i skenës përfunduan më vonë në versionin e ri. Vetëm një çift përfshin renderimin. Mediana më e ulët për komandat nuk vërteton një përshpejtim të qëndrueshëm të hapjes së plotë. Matja në pajisje fizike mbetet e hapur.

Kaluan 167 teste të përzgjedhura pas riprovave, kontrolli TypeScript i Career dhe paketimi Vite me `write:false`. Korrigjimi i tipit të përmasave të portretit u verifikua veçmas me JavaScript identik pas përpilimit. Nuk u ekzekutua zinxhiri i gjenerimit të aseteve të publikimit. Testet e rig-ut të fytyrës përdorën skedarin origjinal nga Git në një kopje lokale të izoluar. Asnjë matje nuk provon FPS ose kohën e nisjes në telefon fizik, Telegram ose iOS.

## Provat e regresionit

Testet e Plaza-s dhe Toptanit përdorin modulin e plotë LandmarkDetails sepse nxjerrja e pjesshme e funksionit linte jashtë `tegDoors`. Numërimet e kontrollit për stilin TEG u verifikuan me kodin e pandryshuar të fasadave në `f2ef89e503`. Konturet e Plaza-s dhe Toptanit nuk përmbajnë nyjet e dyerve të TEG-ut. Nuk ndryshoi asnjë hyrje e hartës.

Ekzekuto nga rrënja me Node 24, varësitë e webapp dhe asetet e checkout-it të plotë.

```bash
N=webapp/src/games/tiranastreets-november/shared
node --test --test-isolation=none test/tirana{DecodeSource,RoadDetailIndex,StreetDetail,StreetDetail.integration,PaintJoins,TaggedCrossings}.test.mjs
node --test --test-isolation=none "$N"/{trafficRoadGraph,trafficDiversions,spatialKeys}.test.mjs test/tirana27-traffic-cache.test.mjs test/tirana{CareerThroughTraffic,SoloCivilianAmber,MappedBusDwell,VerifiedSignals}.test.mjs
node --test --test-isolation=none test/tirana{BusinessExpansion,CityBusinessExpansion,NeighbourhoodRealism,AgedHousing,PlazaUpperFacets,ToptaniGroundGlazing}.test.mjs
node --test test/tirana{CareerAppearanceGate,CareerPlayerWarmup,CareerWarmup,SoloCityWarmup}.test.mjs
npm --prefix webapp run test:navigation -- FacadeBatch CentralArchitecture CommercialExteriorGlass QemalStafaCorner PoliceLettering BoulevardFronts FinanceFacadeFinish OperaPorticoFinish turiFacialRig portraitTextureBudget
webapp/node_modules/.bin/tsc --noEmit -p webapp/tsconfig.street-career.json
```
