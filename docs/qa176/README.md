# Tirana 27, Pool Royal dhe Snooker Royal

Krahasimi nis nga `30a3cbdd`. [#27064](https://github.com/TonPlaygramBot/TonPlaygramWebApp/pull/27064) u bashkua në main gjatë provave. Korrigjimet pas tij janë mbi `e8b144f7`. Ndryshimet e qytetit prekin paraqitjen në Career, rrugën e përbashkët të materialeve të fasadave dhe maskimin e kokës në vetën e parë. Kamera e lojërave të bilardos dhe kontrolli lokal i goditjes dokumentohen veçmas.

## Hapja dhe stabiliteti

* Me esbuild 0.18.20, në dy paketime të njëjta të `BlackwaterNovember.jsx`, ndoqëm importet statike të `StreetCareerGame.tsx`. Ndryshimi i paketës së modeleve të Ludo-s, i matur veçmas, uli JavaScript-in e minifikuar të 65 pjesëve nga 23 167 942 në 20 754 394 bajte. Shuma e gzip-it për secilën pjesë ra nga 10 875 178 në 10 578 111 bajte. Kjo provë përjashton paketat npm dhe CSS-në. Transferimi në prodhim dhe sekondat e kursyera mbeten për matje.
* Të 23 rrjetat Blender dhe 10 përshkrimet e materialeve u krahasuan me burimin fillestar. Vetëm pjesa e përbashkët ngarkohet me efektet e Tiranës. 20 grupe efektesh krijohen në përdorim të parë. Kostoja e kontaktit të parë mbetet për t’u matur në pajisje.
* Me hartën dhe `city.glb` të projektit, prova e materialeve në Node me dekodim të simuluar të figurave dha 40 → 12 materiale dhe 120 → 0 kopje të objekteve Texture për fasadat. Ky numër nuk mat teksturat fizike të GPU-së.
* Me orë të simuluar në 390 × 844 DPR 1, në intervale të përsëritura 50 ms/kuadër Auto nisi uljen e rezolucionit pas 2 s nga 4 s. Në kalimin High → Balanced, shkalla 0,72 qëndroi 0,72 në vend që të hidhej në 1. Në 600 ms/kuadër, ulja e parë erdhi pas 3,6 s. Versioni bazë nuk reagoi gjatë 60 s të provës. Kufiri i FPS i zgjedhur nga lojtari ruhet.
* Në Career → Settings → Show performance, vlera GPU në ms shfaqet vetëm kur WebGL2 ofron `EXT_disjoint_timer_query_webgl2` dhe një lexim të vlefshëm. Matja përfshin vizatimin e botës, jo përgatitjen e simulimit ose kompozimin e ndërfaqes. Leximi nuk e bllokon kuadrin dhe nuk drejton cilësinë automatike.

## Prova WebGL

Chromium me SwiftShader në server Linux, emulim 360 × 800, DPR 1, Battery, kanavacë 324 × 720. Hapëm lokalisht faqen e lojës `BlackwaterNovember.jsx` në React dhe BrowserRouter në `/games/tiranastreets?mode=ai&activity=street-career`, të paketuar për provë me esbuild, me skedarët publikë lokalë dhe vonesa të zgjatura për asetet. Pa hyrje nga Home ose Telegram. Pozicioni i lojtarit dhe i kamerës kontrollohet në provë. Nuk u përdor skenë zëvendësuese.

Kamera (-14, 1,68, -228) sheh drejt (-18, 3, -237) në metra, FOV 74°, ora e skenës 45 dhe 950, fara 123. Pamjet janë nga kanavaca e lojës. `renderer.info.render` jep thirrjet dhe trekëndëshat e dorëzuar, përfshirë instancat. Matjet janë kuadro individuale. Përkthimi i shader-ave në CPU, ngarkesa e njëkohshme dhe leximi i imazhit nga kanavaca përjashtojnë një krahasim të vlefshëm të FPS, p95 ose kohës së nisjes në këtë provë.

### Pamjet nga loja dhe ngarkesa e vizatimit

| Koha | Baza | Kandidati |
| --- | --- | --- |
| Ditë | ![Hyrja ditën më parë](hotel-before.jpg) | ![Xhami i ri ditën](hotel-after.jpg) |
| Natë | ![Hyrja natën më parë](night-before.jpg) | ![Xhami i ri natën](night-after.jpg) |

| Pamja | Thirrje vizatimi | Trekëndësha | Tekstura të raportuara nga Three.js |
| --- | ---: | ---: | ---: |
| Para modelit të hyrjes | 291 → 288 | 1 778 190 → 1 211 584 | 66 → 71 |
| Me hyrjen, ditë | 313 → 310 | 1 769 796 → 1 203 190 | 109 → 114 |
| Me hyrjen, natë | 313 → 310 | 1 769 796 → 1 203 190 | 109 → 114 |

Para ngarkimit të hyrjes, dy skedarët JPEG dolën identikë bajt për bajt. Në kuadrin e ditës me hyrjen, numri i trekëndëshave ra me 32,0%. Nga 566 606 trekëndësha të kursyer, 227 424 vinin nga kopja për hijen e personazhit në kalimin e ngjyrës. Katër sipërfaqet e kanalit ranë së bashku nga 238 692 në 14 208. Modeli Audi A8 dhe rrotat ende zënë 787 750 trekëndësha në këndin e provës. Ky është kandidati kryesor për një nivel më të lehtë detaji në largësi.

Në ekzekutimin e ndërmjetëm, numri i trekëndëshave të dritareve nuk kishte ndryshuar. Zëvendësimi i modeleve të Muzeut Historik dhe Eyes of Tirana e hiqte indeksin e filtruar. Pasi e përgatitëm indeksin mbi gjeometrinë përfundimtare, dritaret ranë nga 120 074 në 5 376 trekëndësha. Pamjet e ditës dhe natës pas këtij korrigjimi janë identike bajt për bajt me ato të ekzekutimit të ndërmjetëm. Numri i teksturave në kuadrin me hyrjen u rrit nga 109 në 114 në ekzekutimin e fundit. Nuk është izoluar shkaku i diferencës prej pesë teksturash dhe nuk u matën bajtet e memories fizike të GPU-së.

Kohët deri te thirrja e parë e kapjes ishin 348 s në bazë, 1 035 s në ekzekutimin e ndërmjetëm dhe 640 s pas korrigjimit. Dy ekzekutimet e ndryshuara dolën më të ngadalta në server, me ngarkesë të ndryshme. Vetëm leximi i imazhit të parë në CPU zgjati përkatësisht 34,7 s, 53,4 s dhe 43,9 s. Duhet ende krahasim i përsëritur në të njëjtën pajisje me GPU, me cache të ftohtë e të ngrohtë dhe pa procese të tjera ndërtimi. Nuk kemi konfirmuar hapje më të shpejtë, 30/60 FPS, p95 ose mungesë ngecjesh. Prova e fundit e Career përdori `aeab3236` përpara kalimit të dy korrigjimeve në degën mbi `e8b144f7`. Dallimet shtesë në main ishin dy studime veshjesh me dokumentimin e tyre dhe ndryshimi i vizorit të Iris.

### Çfarë ruhet

- Për kanalin e Lanës dhe xhamat e qytetit kontrollohen grupe prej 96 trekëndëshash kundrejt kamerës, me relievin e njëjtë që përdor CityRelief. Vetëm indekset e dukshme kalojnë në vizatim. Rendi i faqeve, kufijtë e materialeve dhe numri i grupeve ruhen. Pas vizatimit rikthehen menjëherë të gjitha faqet për ndërveprimin me botën.
- Personazhi në vetën e parë përdor një skelet dhe një indeks privat. Në provën me GLB-në e Turit dhe dekodim të simuluar të WebP, indekset e dukshme përputhen me bazën. Kalimi i hijes merr të gjithë modelin. Maska nuk ndryshon trupin, fytyrën ose animacionet.
- Xhami në hyrjen e 15-katëshit përdor modelin e projektit të dokumentuar [këtu](../qa173/README.md), me burim [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) dhe referencë të 06.12.2015. Kornizat e modeluara përcaktojnë hijen e kontaktit. Thellësia dhe ndriçimi i brendshëm janë interpretime optike. Reflektimi përdor qiellin e mjeteve dhe hartën ekzistuese PMREM. Nuk u shtuan burime drite, fotografi të reja ose reflektime planare.

## Pool Royal dhe Snooker Royal

Në ndeshjet lokale të rregullta me njerëzit 3D, pamja e goditjes rreshtohet me të bardhin kur kthehet radha. Kur ndalen këmbët, kamera përshtat lartësinë dhe largësinë me pozën e syve gjatë uljes së stekës. Në testin 30/60/120 Hz topi qëndron në qendër horizontalisht dhe në 64% të lartësisë së ekranit. Pamja nga lart, kontrolli manual, rivendosja me dorë, kamera e AI-së dhe përsëritja mbajnë përparësinë e tyre. Nëse mungon modeli opsional, tavolina vazhdon të funksionojë.

Një lëshim i hershëm nuk mbetet në pritje. Kur dy personazhet janë ngarkuar, verifikohen lojtari i radhës, pozicioni i topit, synimi, qëndrimi, këmbët dhe dora për goditjen aktuale. Për AI-në lejohet pritja. Kur pozicionimi ngec, AI riplanifikon. Nuk ndryshuan fizika, xhepat, rregullat apo rezultatet.

### Prova e ecjes

Rrugëtim i simuluar nga njëra anë e shkurtër te tjetra rreth një tavoline 8 × 16. Koha deri në pozicion përfshin ngadalësimin. Ritmi bazë i lëvizjes së lojtarëve të ndeshjes është 1,95 nga 1,60.

| Frekuenca e simulimit | Më parë | Tani |
| --- | ---: | ---: |
| 20 Hz | 5,10 s | 4,30 s |
| 30 Hz | 5,07 s | 4,20 s |
| 60 Hz | 5,02 s | 4,13 s |
| 120 Hz | 4,98 s | 4,13 s |

Në matjen e parë të mbështetjes së sheshtë me modelin e Turit, maja e gishtit të madh afrohet nga 43 mm në 19 mm nga boshti i stekës dhe ngrihet nga 37 mm në 50 mm mbi cohë. Largësia minimale e sipërfaqes së dorës nga steka në këtë provë mbeti 0,80 mm. Njësitë vijnë nga shkalla e modelit. Normale më të sakta përdoren vetëm në rrjetën ekzistuese të duarve. Për 5 546 normale shpenzohen 16 638 bajte shtesë për atributin e modelit aktiv. UV-të dhe peshat e skeletit ruhen.

### Pamjet në portret dhe çasti i goditjes

| Pool, gjatë afrimit | Pool, në pozicion | Snooker, në pozicion |
| --- | --- | --- |
| ![Afrimi](poolroyale-approach.jpg) | ![Mbështetja në Pool](poolroyale-ready.jpg) | ![Mbështetja në Snooker](snookerroyale-ready.jpg) |

Në [provën e parë të kapjes](poolroyale-grip-first.jpg) gishti i madh mbivendosej pjesërisht me treguesin nga këndi i lojtarit. Në kalimin përfundimtar hapëm katër gishtat mbështetës në pozën e sheshtë. Gishti i madh mbetet afër treguesit dhe mund të mbulohet pjesërisht nga disa kënde. Dora duket e ndriçuar fort në këto pamje.

Përdorëm faqet React të Pool dhe Snooker të paketuara lokalisht me esbuild në Chromium me renderim në CPU. Prova lokale kundër AI-së caktoi A për hapjen, imitoi prekjen e topit të bardhë dhe lexoi kanavacën 3D pa ndërfaqen HTML. U përdorën 390 × 844 për Pool dhe 360 × 800 për Snooker me përmasa të kanavacave përkatësisht 419 × 907 dhe 397 × 883. Prova kapërceu vizatimin e disa kuadrove ndërmjet pozave. Nuk vlerëson rrjedhshmërinë e animacionit në telefon.

Në Pool thirrja e funksionit të lëshimit me fuqi 0,31 u refuzua gjatë afrimit dhe u pranua kur lojtari zuri pozicion. Në Snooker vendosja e topit kërkoi prekje. Në një provë prekja gjatë ngarkimit u desh të përsëritej. Në provën përfundimtare prekëm pasi u ngarkuan të dy modelet. Në kuadrin e parë të vlefshëm pas vendosjes lojtari ishte gati dhe goditja u pranua. Refuzimi i hershëm në Snooker u testua në kod.

### Testimi dhe kufizimet

Në provën përfundimtare kaluan të 97 rastet Node të përzgjedhura për Pool dhe Snooker, përfshirë provën e 15 kundërshtarëve në të dyja tavolinat.

* Kaluan provat për kapjen, ecjen, kamerën, ndërrimin e radhës, bllokimin e goditjes së hershme, përsëritjen, pozat me modelet GLB dhe 24 rastet Jest të goditjes së Snooker. Provat e modeleve në Node mbulojnë kockat dhe kontaktet. Kontrolli vizual në telefon, pamja e gishtave në çdo pozë dhe një ndeshje e plotë online mbeten pa u provuar.
* Kontrolli TypeScript i Career kaloi pas korrigjimit të importit dhe tipit të gjeometrisë. Për Career kaluan provat e cilësisë automatike dhe kohëmatësit të GPU-së me WebGL të simuluar, dy provat e maskës së kokës, pesë provat e filtrimit të gjeometrisë, shtatë për hyrjen e hotelit dhe dy për relievin. Një provë relievi e kaloi afatin standard prej 5 s dhe kaloi në riprovë me afat 120 s. Provat më të gjera të ndërprera gjatë ngarkesës së serverit nuk llogariten si të kaluara.
* Vite ndërtoi 4 376 module duke përdorur `publicDir:false` dhe `copyPublicDir:false` në një dosje të përkohshme. Mbetën paralajmërime për madhësitë e pjesëve dhe për rrugët publike që zgjidhen në ekzekutim. Ky paketim nisi përpara ndryshimeve të fundit te Pool dhe filtrimi i xhamave. Nuk u ekzekutua i gjithë procesi `npm --prefix webapp run build` me asetet publike. Disku i projektit kishte nën 60 MB të lira. Nuk u bë provë me pajisje fizike, WebView ose Telegram.

### Riprodhimi i provave kryesore nga rrënja

```sh
node --test test/tiranaCareerFrameBudget.test.cjs test/tiranaGameplayFrameStats.test.mjs test/tiranaAutoNeutralHostPolicy.test.mjs test/tiranaAutoNeutralLifecycle.test.mjs test/tiranaRenderBudget.test.cjs test/tiranaMobileQuality.test.cjs
node --test webapp/src/games/tiranastreets-november/street-career/firstPersonShadow.test.mjs
(cd webapp && node node_modules/typescript/bin/tsc --noEmit -p tsconfig.street-career.json)
npm --prefix webapp run test:navigation -- CityEffectBudget ludoSharedMeshes CombatEffects RaceVisualMotion RocketContact
npm --prefix webapp run test:navigation -- StaticCityView CityRelief CareerEntrance cityShellTextures CityStartup --testTimeout=120000 --maxWorkers 1 --minWorkers 1
node --test test/poolRoyalShotPreparation.node.mjs test/poolRoyalPlayerView.node.mjs test/billiardReplayVisit.node.mjs test/billiardReplayStroke.node.mjs test/liveBilliardPlayers.node.mjs
node --test test/poolRoyalHumanMovement.node.mjs test/poolRoyalHumanPlayers.node.mjs test/billiardHandFinish.node.mjs test/billiardGrip.node.mjs
node --test test/snookerAddress.node.mjs test/snookerCharacterCamera.node.mjs test/snookerPlayerShotCamera.node.mjs test/snookerShotAnchor.node.mjs
node node_modules/jest/bin/jest.js --runInBand --runTestsByPath test/snookerLiveStrike.test.js test/snookerShotRelease.test.js
```
