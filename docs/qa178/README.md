# Tirana Racing Streets · Kontakti me pellgjet mes dy kuadrove

Krahasimi përdor `main` në `1c93013d`. Në garë lokale me shi, në 108 km/h dhe 30 Hz, çdo gomë përshkon një metër për kuadër. Nëse të dy skajet ishin të thata, loja mund të linte gjurmë frenimi përmes pellgut pa spërkatje dhe pa sinjal audio.

Tani `KartGround` kontrollon edhe rrugën mes dy pikave të thata të së njëjtës gomë në boshtin që lë spërkatjen. Pika e lagur me thellësinë më të madhe ushqen efektin, zërin stereo dhe ndërprerjen e gjurmës. Pozicioni aktual i gomës mbetet fillimi i hapit tjetër. Kontrolli përdor maskën e asfaltit të pistës dhe nuk ndryshon fizikën.

## Matja në Gjollesha–Lana

Përdorëm 544 pikat e `makeTrack('tirana-gjollesha-lana')`. Në secilën pikë nisëm një provë të pavarur me drejtimin e atij segmenti dhe një hap përpara prej `30 / Hz` metrash. Për Apex, pozicionet lokale të gomave të pasme ishin X = ±0.5926406 m dhe Z = −0.6038337 m. Për secilën gomë me të dy skajet e thata krahasuam rezultatin me 119 mostra të brendshme në 120 ndarje të barabarta, duke përdorur `racingContactDepth(sampleWater(x,z))`.

| Hz të simuluara | Kalime me skaje të thata | Kalime ku u gjet ujë brenda | Kapur më parë | Kapur tani | Kontakte të rreme |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 30 | 990 | 16 | 0 | 16 | 0 |
| 60 | 1006 | 1 | 0 | 1 | 0 |
| 120 | 1020 | 0 | 0 | 0 | 0 |

Këto janë mostra të kontaktit. Nuk matin FPS ose kohën e xhiros. Për kuadrin e dytë të 544 provave, numri i leximeve të maskës për të katër gomat shkoi nga 2 176 në 7 090 në 30 Hz, 4 188 në 60 Hz dhe 2 176 në 120 Hz. Në asfalt të thatë nuk ka kërkime uji. Nuk shtohen tekstura, modele ose sisteme grimcash.

Për të kufizuar koston, secila nga dy gomat aktive bën deri në pesë lexime shtesë. Lëvizjet deri në 36 cm, korrigjimet mbi 2.5 m dhe ndryshimet vertikale prej të paktën 70 cm nuk kontrollohen mes skajeve. Një prekje shumë e shkurtër mund të bjerë mes mostrave. Prova e parë humbi një kontakt rreth 14 cm te pika 203 në 30 dhe 60 Hz. Pas rikalibrimit, e njëjta provë e kapi në të dyja frekuencat.

## Ura mbi Lanë

Në provën e parë, renderuesi regjistroi kontaktin, por shtresat e qytetit mbulonin asfaltin e lagur të garës. Në segmentin nga (−111,68 / 433,91) te (−105,33 / 466,35), pllaka e betonit përfundonte në 14 cm dhe asfalti i qytetit në 16 cm. Sipërfaqja e garës është në 11,5 cm.

Në garat e mbyllura tani kontrollojmë dy skajet dhe mesin e boshtit të secilit segment ure mbi trekëndëshat e pistës. Kur të tria pikat janë në pistë, betoni përfundon në 6 cm dhe asfalti i qytetit në 8 cm gjatë ngarkimit dhe 9 cm kur përfundon. Pjesa e poshtme e urës, lartësia e bordurave dhe parmakët mbeten në vend. Kontrolli bëhet kur ndërtohet sektori. Nuk përdoret për urat këmbësore, tunelet, shëtitjen e lirë ose Tirana 27.

## Prova në WebGL

Përdorëm Chromium me SwiftShader, 390 × 844 në portret, profilin `performance`, kartin Apex dhe shiun lokal. Hapëm drejtpërdrejt `KartRenderer` të lojës me asetet lokale dhe `startLocal('tirana-gjollesha-lana','normal',false,true)`. Fiksuam katër pozicione me frenim, nga −1 m deri në +2 m, me hap 1 m në drejtimin 0,193301842 rad pranë pikës 117. Origjina e provës ishte X = −108,424162 dhe Z = 441,693430. Kamera e pasme u vendos në fillim me `snapCamera()`.

Kjo provë izolon renderimin. Nuk përfshin hyrjen përmes menusë React, një xhiro të plotë, dëgjimin me kufje ose matje në pajisje fizike. Në ekzekutimin bazë një kërkesë lokale për `street-kit.glb` u ndërpre. Ngarkimi në sfond i peizazhit të largët nuk ishte përfunduar. Krahasimi vlen për kontaktin në urë.

| Para | Pas |
| --- | --- |
| ![Ura me shtresën që mbulonte pistën](para.png) | ![Pellgu në të djathtë dhe gjurma e pandërprerë majtas](pas.png) |

Në pozicionin +1 m të dy versionet vizatuan 397 thirrje dhe 1 155 908 trekëndësha. Tani vetëm goma e djathtë jep sinjal për ujë, me dy pikla aktive dhe pozicion stereo +0,64. Më parë të dyja vlerat ishin zero. Në pozicionin +2 m sinjali i kontaktit kthehet në zero, dy piklat e nisura vazhdojnë dhe loja ka tre segmente gome në vend të katër. Asnjë efekt i ri nuk i mbivendoset sistemit ekzistues.

[Matjet për të katër kuadrot](frames.json) përmbajnë të njëjtat koordinata kamere para dhe pas. Fusha `elapsed` shënon zhvendosjen në metra, `point` jep pikat për efektet djathtas dhe majtas, `wet` jep dy thellësitë dhe pozicionin stereo. Këto pamje nuk matin performancën e telefonit. Pas ruajtjes së pamjeve fillestare skripti i provës përdori gabimisht `dispose()`. Ekzekutimi përfundimtar përdori `destroy()` dhe u mbyll pa gabim.

## Riprodhimi i testeve

Nga rrënja e projektit, me Node 24 dhe varësitë ekzistuese, ekzekutoni

```bash
npm --prefix webapp run test:navigation -- RendererActionModes RaceBridgeSurface RaceWheelContactFx DrivingPresentation KartDriveAudio tyreWetSplash KartBrakeLamps RaceHeadlights --maxWorkers=1 --minWorkers=1 --testTimeout=30000
node --test --test-concurrency=1 test/racingWetContact.test.mjs test/racingRoadFeel.test.mjs test/racingRampContact.test.mjs test/racingRoadsidePresentation.test.mjs
node --test webapp/src/games/tirana-environment/reviewedBridgePaving.test.mjs
(cd webapp && node_modules/.bin/vitest run src/games/tirana-environment/LanaBridgeDecks.test.ts src/games/tirana-environment/reviewedBridgePaving.navigation.test.ts --environment node --maxWorkers=1 --minWorkers=1 --testTimeout=30000)
(cd webapp && node --max-old-space-size=3000 node_modules/typescript/bin/tsc -p tsconfig.kart.json --noEmit --pretty false)
```

Kaluan 69 teste të Racing në Vitest, 17 të Racing në Node dhe 7 të urave e trotuareve. Në provën e parë me dy renderime paralele, sprinti urban tejkaloi kufirin 60 s. Në përsëritjen pa renderimet paralele, i njëjti test kaloi në 7,4 s pa ndryshuar kufirin. Kaloi edhe kontrolli i tipave me `tsconfig.kart.json`. Për provën WebGL u ndërtua moduli i renderuesit me esbuild. Nuk u krye ndërtimi i plotë i aplikacionit për shkak të hapësirës së mbetur në disk.
