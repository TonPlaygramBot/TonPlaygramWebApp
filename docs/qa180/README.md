# Air Hockey 1v1 · Disku në lëvizje

Në `main` (`1c93013d`), unaza ishte një shtresë e dytë mbi disk me distancë sa 0,4% e rrezes. Tani ajo zë vendin e asaj pjese të kapakut. Unaza dhe trupi kanë të njëjtat 24 ndarje rrethore dhe takohen buzë më buzë. Grafiti dallohet mbi akullin e bardhë dhe brezi i çelët mbi stemën e errët. Ngjyra që zgjedh lojtari mbetet në qendër dhe në buzën e rrumbullakosur.

| 390 × 844 | Para | Pas |
| --- | --- | --- |
| Frost në gjysmën e lojtarit | ![Frost para](frost-para.png) | ![Frost pas](frost-pas.png) |
| Carbon në qendër | ![Carbon para](carbon-para.png) | ![Carbon pas](carbon-pas.png) |

## Si u kontrollua

Në Chromium me SwiftShader, një provë lokale me esbuild ngarkoi faqen React `pages/Games/AirHockey.jsx` në `/games/airhockey?mode=ai&type=regular&target=11&aiFlag=🇦🇱`. Për krahasimin u fiksuan kamera, pozicionet dhe materialet e lojës në kuadrin e parë, me profilin HD50 dhe DPR 1. Pamjet e tabelës vijnë drejtpërdrejt nga WebGL. Pas marrjes së pamjeve u rikthye gjendja e ndeshjes. Lidhjet e jashtme dhe WebSocket ishin të bllokuara.

Testi me rreze kalon nga kamera e lojës në 14%, 50%, 63% dhe 83% të rrezes së diskut. Përdor qendrën dhe dy anët e fushës, tri lartësi të kamerës dhe pamjen nga lart në 360 × 800, 390 × 844 dhe 844 × 390. Në bazë, 72 nga 144 rreze prekën dy sipërfaqe. Në 53 raste thellësitë e projektuara rrumbullakoseshin në të njëjtën vlerë 24-bit. Kjo tregon rrezikun e mbivendosjes. Dridhja në telefon nuk është konfirmuar. Pas ndryshimit secila nga 144 rrezet preku saktësisht një sipërfaqe. Në kontrollin e lidhjes së rrjetës, të 648 brinjët e trekëndëshave me sipërfaqe pozitive ndaheshin nga dy faqe me orientim të përputhshëm.

## Matje të kuadrit

Për secilën pamje mora 24 drejtime rreth qendrës së projektuar të diskut. Për çdo drejtim llogarita diferencën mes nivelit më të çelët dhe më të errët të Y′ në 13 pika me interpolim bilinear. Tabela jep medianën në shkallën 0–255. U përdor i njëjti plan reference në lartësinë 0,27 R të kapakut fillestar dhe të njëjtat rreze, ku R është rrezja e diskut.

| Ngjyra dhe pozicioni | Brezi i jashtëm me sfondin, 0,70–1,24 R | Brenda diskut, 0,25–0,79 R |
| --- | --- | --- |
| Frost · qendër | 116,9 → 158,3 | 63,1 → 175,2 |
| Frost · gjysma e lojtarit | 73,4 → 153,1 | 51,3 → 181,3 |
| Frost · anësore | 102,6 → 135,0 | 53,7 → 178,6 |
| Carbon · qendër | 133,6 → 152,0 | 164,0 → 164,6 |
| Carbon · gjysma e lojtarit | 142,3 → 158,3 | 169,1 → 166,7 |
| Carbon · anësore | 102,5 → 125,5 | 169,7 → 168,7 |

Brezi i jashtëm ka më shumë kontrast në gjashtë pamjet e provës. Carbon humbet pak kontrast brenda diskut në dy pozicione. Po të krahasohen vetëm dy pika në 0,84 R dhe 1,24 R, diferenca për Frost në qendër zbret nga 103,5 në 91 dhe në anësore nga 86,2 në 84,5. Në të gjashtë çiftet e kuadrove, pikselët e ndryshuar zënë vetëm zonën e diskut, maksimumi 18 × 18 px.

| Në pamjen e fiksuar | Para | Pas |
| --- | ---: | ---: |
| Trekëndësha të diskut | 1 376 | 480 |
| Trekëndësha të skenës | 32 670 | 31 774 |
| Thirrje vizatimi | 83 | 83 |
| Tekstura / gjeometri | 5 / 42 | 5 / 42 |
| JS i minifikuar i provës me instrumentim, bajte | 1 215 628 | 1 215 825 |

Nuk shtohen tekstura, modele për shkarkim ose përpunim për kuadër. Matjet e skenës janë nga `renderer.info`. Në pamjet e matura, `gl.getError()` ktheu 0.

## Përsëritja e testeve

Nga rrënja e projektit me Node 24.22.3 dhe varësitë e instaluara të webapp-it, testet e Node kaluan 36/36. Vitest kaloi 2/2. Kur tri prova WebGL po ekzekutoheshin njëkohësisht, kontrolli i 20 000 përplasjeve kaloi kufirin prej 5 sekondash. Prova e veçuar me të njëjtin kufi përfundoi në 2,29 sekonda.

```sh
node --test --test-concurrency=2 test/airHockey*.node.mjs test/turiAirHockey.node.mjs webapp/src/components/airHockey/*.test.mjs
cd webapp
qa_dir=$(mktemp -d)
echo 'export default { test: { environment: "node" } };' > "$qa_dir/vitest.config.mjs"
node node_modules/vitest/vitest.mjs run --config "$qa_dir/vitest.config.mjs" src/components/airHockey/collisions.test.ts
```

Në 360 × 800 dhe 390 × 844 u kontrolluan ndërrimi i kamerës dhe tërheqja me tregues. Në 360 × 800 u ruajtën edhe [pamja gjatë lojës](loja.jpg) dhe [pamja nga lart pas lëvizjes](nga-lart.jpg). Këto janë prova lokale në shfletues të emuluar. Mbeten të paverifikuara pajisjet fizike, Telegram WebView, loja online, FPS, koha e hapjes dhe ndërtimi i plotë i aplikacionit.
