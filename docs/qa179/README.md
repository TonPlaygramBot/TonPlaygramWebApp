# Pool Royal dhe Snooker Royal · Dora mbështetëse gjatë shënjestrimit

Në `main` në `1c93013d`, një korrigjim i vogël pranë një topi kalonte menjëherë nga një pozë e dorës së majtë te tjetra. Tani, te tavolinat me lojtarë 3D, gishtat hapen gradualisht kur topi afrohet. Loja mat largësinë nga pika e mbështetjes deri te sipërfaqja e topit më të afërt. Ajo ruan të dyja pozat ekzistuese në 12 cm dhe 16 cm dhe interpolon rrotullimet e nyjave mes tyre. Në çastin e goditjes pozicioni mbetet i fiksuar.

Përshtatja e kyçit përdor sipërfaqen e animuar të dorës. Loja ripërdor të njëjtët trekëndësha gjatë gjithë jetës së modelit dhe përditëson pozicionet sipas pozës. Kontrolli i topave dhe i tavolinës përfshin edhe brezin e parë të kyçit. Për stekën kontrollohen vetëm faqet e dorës që mund të prekin boshtin. Nuk ndryshojnë modelet, kamera, fizika ose komandat.

## Korrigjimet e vogla

Matje në Node me skeletin GLB të Turit dhe përmasat e të dyja tavolinave. Në kufirin 12 cm, drejtimi alternoi gjatë katër kuadrove midis −0,001 dhe +0,001 radianëve me hap simulimi 1/60 s. Kolonat tregojnë zhvendosjen më të madhe të majës së gishtit të mesit ndërmjet dy pozave të njëpasnjëshme.

| Loja | Para | Pas |
| --- | ---: | ---: |
| Pool | 38,22 mm | 1,69 mm |
| Snooker | 37,29 mm | 0,33 mm |

Testi `fine aim` dështoi në versionin fillestar në 12 cm. Me ndryshimin, për të dyja tavolinat, ai verifikon kalimet në 12 dhe 16 cm në 30, 60 dhe 120 Hz të simuluara, pozën e ndërmjetme, hapësirën nën 1 mm te steka dhe gatishmërinë për goditje. Testi i kyçit ndërron disa herë koordinatat e stekës dhe të tavolinës për të kapur gabime nga ripërdorimi i pikave.

## Kostoja e kontrollit të kontaktit

Në një provë më vete me të njëjtin konfigurim, numëruam thirrjet e `THREE.Triangle.closestPointToPoint` gjatë 20 përditësimeve të lojtarëve me hap 1/60 s. Shënjestra ishte e palëvizshme. Nga pozicioni anësor në kufirin 12 cm, topi u largua fillimisht 4 mm dhe pastaj 1,5 mm për hap.

| Loja | Para | Interpolimi fillestar | Pas filtrimit të faqeve |
| --- | ---: | ---: | ---: |
| Pool | 136 675 | 2 733 500 | 1 072 |
| Snooker | 140 580 | 2 811 600 | 1 683 |

Te versioni i parë me interpolim, çdo ndryshim i vogël i pozës përsëriste kërkimin mbi të gjitha faqet. Tani kontrolli i saktë përjashton që në fillim faqet jashtë lartësisë së stekës dhe në çdo hap kapërcen ato jashtë gjerësisë së saj, duke përfshirë tolerancën 0,8 mm. Këto shifra matin vetëm një operacion gjeometrik. FPS dhe koha e nisjes në telefon mbeten të pamatura.

## Krahasimi në Pool

Pamjet vijnë nga komponenti i lojës në Chromium me pamje vertikale 390 × 844. Në këtë provë të kontrolluar u shtua përkohësisht një kopje e një topi në anën e djathtë të stekës, jashtë kuadrit. Skripti ndryshoi pozicionin e tij pas afrimit të lojtarit. Në të dyja provat u përdorën e njëjta kamerë, i njëjti pozicion i stekës, e njëjta shënjestër dhe të njëjtat katër pozicione të topit. Numri i kuadrove gjatë afrimit ndryshoi. Krahasimi mat ndryshimin brenda secilës sekuencë.

| Largësia prej sipërfaqes së topit | Para | Pas |
| --- | --- | --- |
| 119,70 mm | ![Para, brenda kufirit](para-inside.jpg) | ![Pas, brenda kufirit](pas-inside.jpg) |
| 120,30 mm | ![Para, jashtë kufirit](para-outside.jpg) | ![Pas, jashtë kufirit](pas-outside.jpg) |
| 139,76 mm | ![Para, pozë e ndërmjetme](para-far20.jpg) | ![Pas, pozë e ndërmjetme](pas-far20.jpg) |
| 169,48 mm | ![Para, larg](para-far50.jpg) | ![Pas, larg](pas-far50.jpg) |

Shiko gishtat poshtë majtas mes dy rreshtave të parë. Kur topi lëvizi 0,6 mm anash, maja e gishtit të mesit u zhvendos 38,095 mm në versionin fillestar dhe 0,046 mm me ndryshimin. Në kanavacën 419 × 907 kjo përkon me 57,42 dhe 0,06 pikselë. Rrotullimi i nyjës ra nga 29,56° në 0,005°. [Matjet dhe kamera](pool.json) përfshijnë koordinatat në njësitë e tavolinës, faktorin e shkallës për metër dhe pozicionet e projektuara në ekran.

Në këtë sekuencë me hapa manualë dora mbeti e lirë në të katër pozat. Në të dyja versionet këmbët u stabilizuan vetëm te mostra e katërt, prandaj gatishmërinë për goditje gjatë lojës e kontrolluam veçmas.

## Koha e përpunimit

Matëm kohën e CPU-së me `process.threadCpuUsage` për përditësimin e lojtarëve dhe të matricave të skenës në dy procese Node paralele, një për secilin version, pa Chromium. Në largësinë rreth 14 cm shënjestra alternoi mes −0,001 dhe +0,001 radianëve. Për secilën seri llogaritëm medianën dhe p95 pas dhjetë hapave për ngrohje. Tabela jep medianën e pesë serive me nga 100 hapa, në milisekonda.

| Loja dhe krahasimi | main, medianë / p95 | Dega, medianë / p95 |
| --- | ---: | ---: |
| Pool me interpolim dhe filtrim | 15,24 / 28,00 | 15,93 / 27,93 |
| Snooker me interpolim dhe filtrim | 12,68 / 21,17 | 13,95 / 24,02 |
| Pool pas ripërdorimit të pozicionit të dorës | 20,07 / 43,02 | 20,00 / 42,20 |
| Snooker pas ripërdorimit të pozicionit të dorës | 12,56 / 21,15 | 12,07 / 20,64 |

Në provën e parë p95 në Snooker u rrit rreth 13%. Hoqëm një përpunim të dyfishtë të pikave të dorës. Nëse kyçi zhvendoset gjatë përshtatjes mbi tavolinë, pozicionet llogariten përsëri. Në përsëritjen e fundit p95 në të dyja lojërat ishte pranë vlerës bazë. Krahasimi bëhet brenda të njëjtit rresht sepse ngarkesa e mjedisit ndryshon mes provave. Kjo matje nuk përfshin renderimin ose gjithë kuadrin.
## Nisje të veçanta dhe kontrolli i goditjes

Në Chromium me WebGL SwiftShader u hapën lokalisht komponentët e lojës `PoolRoyale.jsx` dhe `SnookerRoyal.jsx`, të paketuar me esbuild dhe të montuar me BrowserRouter. Në të dyja versionet, me lojtarët 3D të aktivizuar, u vendos topi i bardhë me ngjarje prekjesh të simuluara. Prova thirri funksionin e lojës për goditjen me forcë 0,31.

| Loja | Pamja e emuluar | Gjatë afrimit | Kur lojtari zuri pozicionin |
| --- | --- | --- | --- |
| `/games/poolroyale?mode=ai&type=regular&humans=1&starter=A` | 390 × 844 | [U refuzua](afrimi.jpg) | [U pranua](pool.jpg) |
| `/games/snookerroyale?mode=ai&type=regular&humans=1&starter=A` | 360 × 800 | Pa provë të veçantë | [U pranua](snooker.jpg) |

Pamjet janë nga kanavaca 3D e versionit të ri. Rezolucionet e brendshme ishin 419 × 907 dhe 397 × 883. Këto prova mbulojnë hapjen e komponentëve lokalë dhe pranimin e goditjes. Nuk u provuan rruga nga menuja, ndeshja e plotë, multiplayer, Telegram WebView ose pajisje fizike. Build-i i plotë i aplikacionit nuk u ekzekutua për shkak të hapësirës së lirë në disk.

## Riprodhimi i testeve

Nga rrënja e projektit, me Node 24.22.3 dhe Bash.

```bash
node --test --test-name-pattern='fine aim|cue projection and wrist' test/{billiardGrip,poolRoyalHandsEyes}.node.mjs
node --test --test-concurrency=2 test/{billiardGrip,billiardHandFinish,poolRoyalHandsEyes,poolRoyalHumanMovement,poolRoyalHumanPlayers,poolRoyalBridgeReach,poolRoyalShotPreparation,poolRoyalPlayerView,billiardReplayVisit,billiardReplayStroke,snookerAddress,snookerCharacterCamera,snookerPlayerShotCamera,snookerShotAnchor,liveBilliardPlayers}.node.mjs
```

Rezultati përfundimtar në degën e punës ishte 117 teste të kaluara, asnjë dështim dhe asnjë test i anashkaluar. Kaloi edhe kontrolli TypeScript i kufizuar te modulet e lojtarëve të bilardos dhe importet e tyre.
