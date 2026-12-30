# Tirana 27 · Lokalet dhe kostoja e vizatimit

Pika e krahasimit është `f19536f0`. Hyrja është `/games/tiranastreets?mode=ai&activity=street-career`. Për provën, afrohu te dera nga trotuari, hyr, ec drejt banakut, kthehu drejt derës dhe dil. Provoje përsëri me ekranin horizontal dhe me lëvizje të reduktuar. Kontrollet dhe distancat e hyrjes janë të njëjta.

## Referencat e lokaleve

| Lokali në hartë | Referenca dhe kufiri i saktësisë | Çfarë ndryshon |
|---|---|---|
| Harli, Barrikada, `node/10101347122` | [STUDIOARCH4, 2022](https://studioarch4.com/portfolio_page/harli-coffee-3/). Studioja e identifikon rrugën. | Sedilje me ndarje vertikale ngjyrë mustardë, tavolina të rrumbullakëta të çelëta dhe rafte të ndriçuara në formë rrjete. |
| Sophie, Papa Gjon Pali II, `node/3878110461` | [Adresa e RTSH](https://www.sophiecaffe.com/kontakt/), [mobiliet](https://www.sophiecaffe.com/wp-content/uploads/2019/11/Untitled-design-65.jpg) dhe [banaku](https://www.sophiecaffe.com/wp-content/uploads/2019/12/Untitled-2-1.jpg). Fotot e rrjetit janë në dosjet e nëntorit dhe dhjetorit 2019. Dega në foto nuk identifikohet. | Banak me bazë të gjelbër në blu, kolltukë portokalli dhe karamel, tavolina të errëta dhe llamba të zeza. |
| Mon Chéri, `node/2609894078` | [Visit Tirana, 2 korrik 2025](https://www.visit-tirana.com/sq/locations/mon-cheri-kafeja-popullore-ne-tirane/). Edhe këtu dega e fotografuar është e pasigurt. | Tonet e terrakotës dhe llambat e errëta vazhdojnë nga banaku te zona e uljes. |
| Mulliri, Rruga e Kavajës, `node/4437922190` | [Produktet e kafesë](https://wolt.com/en/alb/tirana/restaurant/mulliri-vjeter) dhe [shenjat e vëzhguara në rrjet](tirana-city-shopfronts.md). Mobiliet janë interpretim i lojës. | Kolltukë të gjelbër, rafte druri, kuti kafeje dhe ndriçim i ngrohtë. |

Për pozicionet përdoret arkivi i projektit i datës 10 shtator 2026, [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Në listën kryesore të vitrinave bashkë me `nineFrontages`, 56 identifikues të veçantë prodhuan një derë kafeneje nga `businessDoor` dhe plani i xhamave. Ky numër nuk përfshin një kontroll fizik të çdo hyrjeje. Në lokalet pa referencë ruhet ngjyra individuale pa u vendosur markë tjetër. Nuk u paketuan fotografitë, logo të marra nga interneti apo tekstura të reja. Përmasat mbështeten te dhoma e lojës. Pamja e jashtme pas xhamit të hyrjes është ende e thjeshtuar.

## Çfarë u mat

Chromium 156, Linux x86-64, WebGL me SwiftShader. Në provën e izoluar të `BusinessInterior.draw` u ngarkuan modelet e qytetarëve dhe materialet e lojës. U përdorën e njëjta kamerë, ekspozimi ACES 1.05 dhe pozicione të përsëritshme. Krahasimi përfshin tetë pamje për secilin lokal. Në secilën pamje të mëposhtme totali përmbledh katër lokalet.

| Pamja | Trekëndësha para | Trekëndësha pas | Thirrje vizatimi para dhe pas |
|---|---:|---:|---:|
| Hyrja, 390 × 844 | 123 588 | 84 084 | 77 |
| Hyrja, 360 × 800 | 123 588 | 83 548 | 77 |
| Hyrja, 844 × 390 | 123 588 | 104 514 | 77 |
| Të 32 krahasimet | 988 704 | 724 580 | 616 |

Në pesë prova shtesë me të njëjtin dekor të ri u ndez dhe u fik filtrimi sipas kamerës. Diferenca ishte zero pikselë RGBA për pamjen e Mullirit nga hyrja dhe drejt daljes, Mon Chéri horizontalisht, vendet e uljes te Sophie dhe afrimin te banaku i Harli. Vizita në të katër lokalet aktivizoi dhe çaktivizoi afërsinë me banakun. Numri i teksturave dhe gjeometrive të dhomës të liruara pas daljes mbeti i njëjtë. `ShopVisibility` ruan në CPU një kopje fikse të transformimeve, ngjyrave, kufijve dhe rendit për grupet me të paktën tetë pjesë. Kur kamera nuk lëviz, nuk ripaketon pjesët. Lëvizja e kamerës nuk ndryshon pengesat.

Për fasadat u përdorën 309 pozicione të hartës dhe gjeometria e `city.glb` pa tekstura në Node 24. Kamera 390 × 844 ndoqi të njëjtën rrugë në 30 kalime të alternuara. Matja e CPU-së është mediana për **160 rifreskime të fasadave**, jo koha e një kuadri të qytetit. Në 640 hapa përputheshin pozicionet, rendi dhe sferat kufizuese. Të njëjtat pragje LOD mbetën në fuqi.

| Profili | CPU para → pas | Shkrime matricash para → pas | Atribute të shënuara për ngarkim para → pas |
|---|---:|---:|---:|
| High | 51,30 → 31,55 ms | 22 269 → 1 627 | 4 160 → 271 |
| Battery | 37,14 → 20,97 ms | 15 899 → 955 | 4 160 → 227 |

Për grupet në Sheshin Skënderbej, tre kalime prej 600 kuadrosh me gjeometrinë reale të tokës, 13 grupe dhe trafik të simuluar dhanë 16 224 → 14 224 kontrolle hapësire për kalim. Kontrolli i pozicionit, fazës së hapit dhe drejtimit dha të njëjtin rezultat. Kjo provë nuk ngarkoi GLB-të. Skeletet jashtë përdorimit qëndrojnë deri në pesë sekonda në memorien ekzistuese të Career pa përditësime të matricave të kockave. Pas rikthimit përdoret po ai skelet.

Në Career mbeten titrat dhe mimika e personazheve të luajtshme. Nuk ngarkohet banka e zërave të tyre. Prova e zërit është hequr nga Avatar Studio. Turma në sfond, megafoni, zhurmat e sintetizuara të rrugës dhe komunikimi njerëzor ruhen.

## Riprodhimi dhe kufijtë

```sh
node --test test/tiranaSquareCivicCast.test.mjs test/tiranaCivicFormationMotion.test.mjs
npm --prefix webapp run test:navigation -- CafeFittings BusinessInterior BusinessDoorRuntime BusinessAttendant ShopCustomer InactiveActorPool cityVisuals StaticCityCulling SquareCivicCast CivilianPoseBudget CivicDialogueRuntime CivicChorus avatarStudioFlow captureReview
node webapp/node_modules/typescript/bin/tsc -p webapp/tsconfig.street-career.json
```

Për matjen në pajisje zgjidh `Graphics & performance`, 90 FPS dhe `Show performance`. Krahaso tri kalime nga 60 sekonda pas ngrohjes, me të njëjtën pajisje, cilësi, orë dhe mot. Kontrollo FPS, p95, GPU kur mbështetet dhe numrin e trekëndëshave. Mato nisjen e ftohtë veç. Kufiri ekzistues 30 FPS për vizitën e brendshme mbetet i pandryshuar. Testet e animacionit në 30, 60, 90 dhe 120 Hz matin fazën e lëvizjes. Objektivi i jashtëm prej 11,11 ms për kuadër nuk është verifikuar në telefon.

Ky ndryshim fokusohet në filtrimin sipas kamerës, grupimin dhe ripërdorimin e burimeve, LOD, mobilimin procedural, shikimin dhe gjestin e përshëndetjes. Nuk shton pengim sipas thellësisë së qytetit, zëvendësime 2D të modeleve të largëta, parallogaritje të re të ndriçimit, kuantizim të modeleve, atlase të reja, motor fizik ose modele ML. Nuk ndryshon fizikën, cilësinë e materialeve apo kufijtë e pamjes.
